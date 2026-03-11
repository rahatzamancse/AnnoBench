"""
Ollama model adapter.

Supports text-only and vision models running on a local or remote Ollama
instance.  Implements the batch interface by running requests sequentially
in a background thread (Ollama has no native batch API).
"""

import base64
import threading
import uuid
from pathlib import Path
from typing import Any, override

import requests as http_requests

from .base import (
    BatchRequest,
    BatchResultItem,
    BatchStatus,
    LLMModel,
    ModelResponse,
    TokenUsage,
)

VISION_KEYWORDS = ["vision", "llava", "bakllava", "multimodal"]

_active_batches: dict[str, dict[str, Any]] = {}
_batch_lock = threading.Lock()


class OllamaModel(LLMModel):
    """Ollama provider adapter (local or remote)."""

    def __init__(self, config: dict[str, Any], /) -> None:
        self._name: str = config.get("model_name", "unknown")

        base_url: str = config.get("base_url", "http://localhost:11434")
        self._base_url = base_url
        self._api_endpoint = f"{base_url}/api/generate"
        self._chat_endpoint = f"{base_url}/api/chat"

        self._supports_vision: bool = config.get("supports_vision", False) or any(
            kw in self._name.lower() for kw in VISION_KEYWORDS
        )

        self._timeout: int = config.get("timeout", 600)

    # -- properties ----------------------------------------------------------

    @property
    @override
    def name(self) -> str:
        return self._name

    @property
    @override
    def supports_vision(self) -> bool:
        return self._supports_vision

    # -- public API ----------------------------------------------------------

    @override
    def is_available(self) -> bool:
        try:
            resp = http_requests.get(f"{self._base_url}/api/tags", timeout=5)
            return resp.status_code == 200
        except Exception as e:
            print(f"Ollama not available: {e}")
            return False

    @override
    def submit_batch(self, requests: list[BatchRequest]) -> str:
        batch_id = str(uuid.uuid4())

        state: dict[str, Any] = {
            "status": "processing",
            "total": len(requests),
            "completed": 0,
            "failed": 0,
            "results": [],
            "requests": requests,
        }

        with _batch_lock:
            _active_batches[batch_id] = state

        thread = threading.Thread(
            target=self._process_batch,
            args=(batch_id, requests),
            daemon=True,
        )
        thread.start()
        return batch_id

    @override
    def get_batch_status(self, batch_id: str) -> BatchStatus:
        with _batch_lock:
            state = _active_batches.get(batch_id)
        if not state:
            return BatchStatus(batch_id=batch_id, status="failed")
        return BatchStatus(
            batch_id=batch_id,
            status=state["status"],
            total=state["total"],
            completed=state["completed"],
            failed=state["failed"],
        )

    @override
    def get_batch_results(self, batch_id: str) -> list[BatchResultItem]:
        with _batch_lock:
            state = _active_batches.get(batch_id)
        if not state:
            return []
        return list(state["results"])

    @override
    def cancel_batch(self, batch_id: str) -> None:
        with _batch_lock:
            state = _active_batches.get(batch_id)
            if state:
                state["status"] = "failed"

    # -- private helpers -----------------------------------------------------

    def _process_batch(self, batch_id: str, requests: list[BatchRequest]) -> None:
        for req in requests:
            with _batch_lock:
                state = _active_batches.get(batch_id)
                if not state or state["status"] == "failed":
                    return

            try:
                model_resp = self._generate(req)
                result = BatchResultItem(
                    custom_id=req.custom_id,
                    response=model_resp,
                )
            except Exception as e:
                result = BatchResultItem(
                    custom_id=req.custom_id,
                    error=str(e),
                )

            with _batch_lock:
                state = _active_batches.get(batch_id)
                if not state:
                    return
                state["results"].append(result)
                if result.error:
                    state["failed"] += 1
                else:
                    state["completed"] += 1

        with _batch_lock:
            state = _active_batches.get(batch_id)
            if state and state["status"] != "failed":
                state["status"] = "completed"

    def _generate(self, req: BatchRequest) -> ModelResponse:
        if req.images and self._supports_vision:
            return self._generate_with_images(
                req.prompt, req.images,
                system_prompt=req.system_prompt,
                temperature=req.temperature,
                max_tokens=req.max_tokens,
            )
        return self._generate_text_only(
            req.prompt,
            system_prompt=req.system_prompt,
            temperature=req.temperature,
            max_tokens=req.max_tokens,
        )

    def _generate_text_only(
        self,
        prompt: str,
        *,
        system_prompt: str | None = None,
        temperature: float = 0.1,
        max_tokens: int = 1024,
    ) -> ModelResponse:
        payload: dict[str, Any] = {
            "model": self._name,
            "prompt": prompt,
            "stream": False,
            "options": {
                "temperature": temperature,
                "num_predict": max_tokens,
            },
        }
        if system_prompt:
            payload["system"] = system_prompt

        resp = http_requests.post(
            self._api_endpoint, json=payload, timeout=self._timeout,
        )
        resp.raise_for_status()
        data = resp.json()

        return ModelResponse(
            text=data.get("response", ""),
            raw=data,
            usage=TokenUsage(
                input_tokens=data.get("prompt_eval_count", 0),
                output_tokens=data.get("eval_count", 0),
                total_tokens=data.get("prompt_eval_count", 0) + data.get("eval_count", 0),
            ),
        )

    def _generate_with_images(
        self,
        prompt: str,
        image_paths: list[str],
        *,
        system_prompt: str | None = None,
        temperature: float = 0.1,
        max_tokens: int = 1024,
    ) -> ModelResponse:
        encoded: list[str] = []
        for ip in image_paths:
            path = Path(ip)
            if not path.exists():
                raise ValueError(f"Could not load image {ip}")
            encoded.append(base64.b64encode(path.read_bytes()).decode("utf-8"))

        messages: list[dict[str, Any]] = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({
            "role": "user",
            "content": prompt,
            "images": encoded,
        })

        payload: dict[str, Any] = {
            "model": self._name,
            "messages": messages,
            "stream": False,
            "options": {
                "temperature": temperature,
                "num_predict": max_tokens,
            },
        }

        resp = http_requests.post(
            self._chat_endpoint, json=payload,
            timeout=self._timeout, stream=False,
        )
        resp.raise_for_status()
        data = resp.json()

        text = ""
        if "message" in data and "content" in data["message"]:
            text = data["message"]["content"]
        else:
            text = data.get("response", "")

        return ModelResponse(
            text=text,
            raw=data,
            usage=TokenUsage(
                input_tokens=data.get("prompt_eval_count", 0),
                output_tokens=data.get("eval_count", 0),
                total_tokens=data.get("prompt_eval_count", 0) + data.get("eval_count", 0),
            ),
        )


# Auto-register with the factory when imported.
from . import ModelFactory  # noqa: E402

ModelFactory.register("ollama", OllamaModel)

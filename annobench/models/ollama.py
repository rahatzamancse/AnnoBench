"""
Ollama model adapter.

Supports text-only and vision models running on a local or remote Ollama
instance.  Contains only provider-specific API logic -- no domain knowledge
about prompts, tasks, or evaluation.
"""

import base64
import logging
from pathlib import Path
from typing import Any, override

import requests

from .base import LLMModel, ModelResponse, TokenUsage

logger = logging.getLogger(__name__)

VISION_KEYWORDS = ["vision", "llava", "bakllava", "multimodal", "gemma3", "mllama"]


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

        self._timeout: int = config.get("timeout", 1800)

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
            resp = requests.get(f"{self._base_url}/api/tags", timeout=5)
            return resp.status_code == 200
        except Exception as e:
            logger.warning("Ollama not available: %s", e)
            return False

    @override
    def generate_text(
        self,
        prompt: str,
        /,
        *,
        raster_paths: list[str] | None = None,
        system_prompt: str | None = None,
        temperature: float = 0.1,
        max_tokens: int = 1024,
    ) -> ModelResponse:
        if raster_paths and self._supports_vision:
            return self._generate_with_rasters(
                prompt, raster_paths,
                system_prompt=system_prompt,
                temperature=temperature,
                max_tokens=max_tokens,
            )
        return self._generate_text_only(
            prompt,
            system_prompt=system_prompt,
            temperature=temperature,
            max_tokens=max_tokens,
        )

    # -- private helpers -----------------------------------------------------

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

        try:
            resp = requests.post(
                self._api_endpoint, json=payload, timeout=self._timeout,
            )
            resp.raise_for_status()
            data = resp.json()
        except requests.exceptions.RequestException as e:
            logger.error("Error calling Ollama API: %s", e)
            return ModelResponse(text=f"Error: {e}")

        return ModelResponse(
            text=data.get("response", ""),
            raw=data,
            usage=TokenUsage(
                input_tokens=data.get("prompt_eval_count", 0),
                output_tokens=data.get("eval_count", 0),
                total_tokens=data.get("prompt_eval_count", 0) + data.get("eval_count", 0),
            ),
        )

    def _generate_with_rasters(
        self,
        prompt: str,
        raster_paths: list[str],
        *,
        system_prompt: str | None = None,
        temperature: float = 0.1,
        max_tokens: int = 1024,
    ) -> ModelResponse:
        encoded: list[str] = []
        for rp in raster_paths:
            path = Path(rp)
            if not path.exists():
                return ModelResponse(text=f"Error: Could not load raster {rp}")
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

        try:
            resp = requests.post(
                self._chat_endpoint, json=payload,
                timeout=self._timeout, stream=False,
            )
            resp.raise_for_status()
            data = resp.json()
        except requests.exceptions.RequestException as e:
            logger.error("Error calling Ollama API with rasters: %s", e)
            return ModelResponse(text=f"Error: {e}")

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


# Auto-register with the factory and provider registry when imported.
from . import ModelFactory, ProviderRegistry  # noqa: E402

ModelFactory.register("ollama", OllamaModel)
ProviderRegistry.register(
    "ollama",
    {
        "label": "Ollama",
        "default_model": "llama3.2-vision:11b",
        "api_key_env": None,
        "api_key_placeholder": None,
        "base_url_placeholder": "http://localhost:11434",
        "api_key_docs_url": None,
        "models": [
            {"value": "llama3.2-vision:11b", "label": "Llama 3.2 Vision 11B", "vision": True},
            {"value": "llava:13b", "label": "LLaVA 13B", "vision": True},
            {"value": "gemma3:27b", "label": "Gemma 3 27B", "vision": True},
            {"value": "qwen3:30b", "label": "Qwen 3 30B", "vision": False},
            {"value": "gpt-oss:20b", "label": "GPT-OSS 20B", "vision": False},
            {"value": "deepseek-r1:14b", "label": "DeepSeek R1 14B", "vision": False},
            {"value": "deepseek-coder:6.7b", "label": "DeepSeek Coder 6.7B", "vision": False},
        ],
        "raster_generation_models": None,
        "default_raster_generation_model": None,
    },
)

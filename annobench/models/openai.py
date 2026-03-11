"""
OpenAI model adapter.

Uses the Batch API with /v1/responses endpoint for asynchronous processing.
Contains only provider-specific API logic -- no domain knowledge about
prompts, tasks, or evaluation.
"""

import base64
import io
import json
import os
import tempfile
from pathlib import Path
from typing import Any, override

from openai import OpenAI
from PIL import Image
from PIL.Image import Resampling

from .base import (
    BatchRequest,
    BatchResultItem,
    BatchStatus,
    ImageResponse,
    LLMModel,
    ModelResponse,
    TokenUsage,
)

SUPPORTED_OUTPUT_SIZES: dict[str, tuple[int, int]] = {
    "1024x1024": (1024, 1024),
    "1536x1024": (1536, 1024),
    "1024x1536": (1024, 1536),
}

VISION_MODELS = [
    "gpt-5.2", "gpt-5.1", "gpt-5", "gpt-5-mini", "gpt-5-nano",
    "gpt-4.1", "gpt-4.1-mini", "gpt-4.1-nano",
    "gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "gpt-4-vision",
    "o3", "o4-mini", "o3-mini",
]


class OpenAIModel(LLMModel):
    """OpenAI provider adapter using the Batch API."""

    def __init__(self, config: dict[str, Any], /) -> None:
        api_key = config.get("api_key", os.environ.get("OPENAI_API_KEY"))
        if not api_key:
            raise ValueError(
                "OpenAI API key must be provided in config or "
                "OPENAI_API_KEY environment variable"
            )

        client_kwargs: dict[str, Any] = {"api_key": api_key}
        if config.get("base_url"):
            client_kwargs["base_url"] = config["base_url"]
        if config.get("organization"):
            client_kwargs["organization"] = config["organization"]

        self.client = OpenAI(**client_kwargs)

        self._name: str = config.get("model_name", "unknown")
        self._supports_vision: bool = config.get("supports_vision", False) or any(
            vm in self._name.lower() for vm in VISION_MODELS
        )
        self._supports_image_generation: bool = config.get(
            "supports_image_generation", True
        )

        self._image_generation_model: str = config.get(
            "image_generation_model", "gpt-image-1.5"
        )
        self._image_generation_quality: str = config.get(
            "image_generation_quality", "high"
        )
        self._timeout: int = config.get("timeout", 300)

    # -- properties ----------------------------------------------------------

    @property
    @override
    def name(self) -> str:
        return self._name

    @property
    @override
    def supports_vision(self) -> bool:
        return self._supports_vision

    @property
    @override
    def supports_image_generation(self) -> bool:
        return self._supports_image_generation

    # -- public API ----------------------------------------------------------

    @override
    def is_available(self) -> bool:
        try:
            self.client.models.list()
            return True
        except Exception as e:
            print(f"OpenAI API not available: {e}")
            return False

    @override
    def submit_batch(self, requests: list[BatchRequest]) -> str:
        lines: list[str] = []
        for req in requests:
            body = self._build_request_body(req)
            line = {
                "custom_id": req.custom_id,
                "method": "POST",
                "url": "/v1/responses",
                "body": body,
            }
            lines.append(json.dumps(line, separators=(",", ":")))

        jsonl_content = "\n".join(lines)

        file_obj = self.client.files.create(
            file=io.BytesIO(jsonl_content.encode("utf-8")),
            purpose="batch",
        )

        batch = self.client.batches.create(
            input_file_id=file_obj.id,
            endpoint="/v1/responses",
            completion_window="24h",
            metadata={"model": self._name},
        )
        return batch.id

    @override
    def get_batch_status(self, batch_id: str) -> BatchStatus:
        batch = self.client.batches.retrieve(batch_id)

        status_map = {
            "validating": "submitted",
            "in_progress": "processing",
            "finalizing": "processing",
            "completed": "completed",
            "failed": "failed",
            "expired": "expired",
            "cancelling": "processing",
            "cancelled": "failed",
        }
        mapped = status_map.get(batch.status, "processing")

        counts = batch.request_counts
        return BatchStatus(
            batch_id=batch_id,
            status=mapped,
            total=counts.total if counts else 0,
            completed=counts.completed if counts else 0,
            failed=counts.failed if counts else 0,
        )

    @override
    def get_batch_results(self, batch_id: str) -> list[BatchResultItem]:
        batch = self.client.batches.retrieve(batch_id)
        if not batch.output_file_id:
            return []

        content = self.client.files.content(batch.output_file_id)
        text = content.text

        results: list[BatchResultItem] = []
        for line in text.strip().split("\n"):
            if not line.strip():
                continue
            entry = json.loads(line)
            custom_id = entry["custom_id"]
            error_obj = entry.get("error")

            if error_obj:
                results.append(BatchResultItem(
                    custom_id=custom_id,
                    error=error_obj.get("message", str(error_obj)),
                ))
                continue

            resp_body = entry.get("response", {}).get("body", {})
            results.append(self._parse_response_body(custom_id, resp_body))

        return results

    @override
    def cancel_batch(self, batch_id: str) -> None:
        self.client.batches.cancel(batch_id)

    # -- private helpers -----------------------------------------------------

    def _build_request_body(self, req: BatchRequest) -> dict[str, Any]:
        input_content = self._build_input(req.prompt, req.images)

        body: dict[str, Any] = {
            "model": self._name,
            "input": input_content,
            "temperature": req.temperature,
            "max_output_tokens": req.max_tokens,
            "store": False,
        }
        if req.system_prompt:
            body["instructions"] = req.system_prompt
        if req.tools:
            body["tools"] = req.tools

        return body

    def _build_input(
        self, prompt: str, images: list[str] | None,
    ) -> str | list[dict[str, Any]]:
        if not images or not self._supports_vision:
            return prompt

        content: list[dict[str, Any]] = [
            {"type": "input_text", "text": prompt},
        ]
        for img_path in images:
            image_base64 = _encode_image_base64(img_path)
            image_format = _get_image_format(img_path)
            content.append({
                "type": "input_image",
                "image_url": f"data:image/{image_format};base64,{image_base64}",
            })

        return [{"role": "user", "content": content}]

    def _parse_response_body(
        self, custom_id: str, resp_body: dict[str, Any],
    ) -> BatchResultItem:
        output = resp_body.get("output", [])
        usage = resp_body.get("usage", {})
        token_usage = TokenUsage(
            input_tokens=usage.get("input_tokens", 0),
            output_tokens=usage.get("output_tokens", 0),
            total_tokens=usage.get("total_tokens", 0),
        )

        text_parts: list[str] = []
        image_data: bytes | None = None

        for item in output:
            if item.get("type") == "message":
                for content_item in item.get("content", []):
                    if content_item.get("type") == "output_text":
                        text_parts.append(content_item.get("text", ""))
            elif item.get("type") == "image_generation_call":
                result_b64 = item.get("result")
                if result_b64:
                    image_data = base64.b64decode(result_b64)

        text = resp_body.get("output_text", "") or "\n".join(text_parts)

        model_resp = ModelResponse(text=text, raw=resp_body, usage=token_usage)
        img_resp = ImageResponse(image_data=image_data, usage=token_usage) if image_data else None

        return BatchResultItem(
            custom_id=custom_id,
            response=model_resp,
            image_response=img_resp,
        )

    @staticmethod
    def get_closest_output_size(image_path: str) -> str:
        with Image.open(image_path) as img:
            w, h = img.size
        input_ratio = w / h

        best_size = "1024x1024"
        best_diff = float("inf")
        for size_str, (sw, sh) in SUPPORTED_OUTPUT_SIZES.items():
            diff = abs(input_ratio - sw / sh)
            if diff < best_diff:
                best_diff = diff
                best_size = size_str
        return best_size

    @staticmethod
    def resize_to_output_aspect(image_path: str, output_size: str) -> str:
        tw, th = SUPPORTED_OUTPUT_SIZES[output_size]
        target_ratio = tw / th

        with Image.open(image_path) as img:
            w, h = img.size
            if abs(w / h - target_ratio) < 0.01:
                return image_path

            scale = min(tw / w, th / h)
            new_w, new_h = int(w * scale), int(h * scale)

            resized = img.convert("RGB").resize((new_w, new_h), Resampling.LANCZOS)
            canvas = Image.new("RGB", (tw, th), (255, 255, 255))
            canvas.paste(resized, ((tw - new_w) // 2, (th - new_h) // 2))

        tmp = tempfile.NamedTemporaryFile(suffix=".png", delete=False)
        canvas.save(tmp, format="PNG")
        tmp.close()
        return tmp.name


# -- module-level helpers ----------------------------------------------------

def _encode_image_base64(image_path: str) -> str:
    with open(image_path, "rb") as f:
        return base64.b64encode(f.read()).decode("utf-8")


def _get_image_format(image_path: str) -> str:
    ext = image_path.lower().rsplit(".", 1)[-1] if "." in image_path else "png"
    return {"jpg": "jpeg", "jpeg": "jpeg", "webp": "webp", "gif": "gif"}.get(ext, "png")


# Auto-register with the factory when imported.
from . import ModelFactory  # noqa: E402

ModelFactory.register("openai", OpenAIModel)

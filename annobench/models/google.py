"""
Google Gemini model adapter.

Uses the Google Gen AI SDK Batch API for asynchronous processing.
Contains only provider-specific API logic -- no domain knowledge
about prompts, tasks, or evaluation.
"""

import os
from pathlib import Path
from typing import Any, override

from google import genai
from google.genai import types

from .base import (
    BatchRequest,
    BatchResultItem,
    BatchStatus,
    ImageResponse,
    LLMModel,
    ModelResponse,
    TokenUsage,
)

VISION_MODELS = [
    "gemini-3",
    "gemini-2.5-pro",
    "gemini-2.5-flash",
    "gemini-2.0-flash",
    "gemini-2.0-pro",
    "gemini-1.5-pro",
    "gemini-1.5-flash",
]

IMAGE_GENERATION_MODELS = [
    "gemini-2.5-flash-image",
    "gemini-3.1-flash-image",
    "gemini-3-pro-image",
]


class GoogleModel(LLMModel):
    """Google Gemini provider adapter using the Gen AI SDK Batch API."""

    def __init__(self, config: dict[str, Any], /) -> None:
        api_key = config.get(
            "api_key",
            os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY"),
        )
        if not api_key:
            raise ValueError(
                "Google API key must be provided in config or "
                "GEMINI_API_KEY / GOOGLE_API_KEY environment variable"
            )

        self.client = genai.Client(api_key=api_key)

        self._name: str = config.get("model_name", "gemini-2.5-flash")
        self._supports_vision: bool = config.get("supports_vision", False) or any(
            vm in self._name.lower() for vm in VISION_MODELS
        )
        self._supports_image_generation: bool = config.get(
            "supports_image_generation", False
        ) or any(im in self._name.lower() for im in IMAGE_GENERATION_MODELS)
        self._image_generation_model: str = config.get(
            "image_generation_model", "gemini-2.5-flash-image"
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
            self.client.models.get(model=self._name)
            return True
        except Exception as e:
            print(f"Google API not available: {e}")
            return False

    @override
    def submit_batch(self, requests: list[BatchRequest]) -> str:
        inline_requests: list[dict[str, Any]] = []
        for req in requests:
            contents = _build_contents(
                req.prompt,
                req.images if self._supports_vision else None,
            )

            config: dict[str, Any] = {
                "response_modalities": ["TEXT"],
            }
            if req.temperature is not None:
                config["temperature"] = req.temperature
            if req.max_tokens is not None:
                config["max_output_tokens"] = req.max_tokens
            if req.system_prompt:
                config["system_instruction"] = req.system_prompt

            if isinstance(contents, str):
                parts = [{"text": contents}]
                inline_requests.append({
                    "key": req.custom_id,
                    "contents": [{"parts": parts, "role": "user"}],
                    "config": config,
                })
            else:
                parts_list = []
                for item in contents:
                    if isinstance(item, str):
                        parts_list.append({"text": item})
                    elif hasattr(item, "inline_data"):
                        parts_list.append(item)
                    else:
                        parts_list.append(item)
                inline_requests.append({
                    "key": req.custom_id,
                    "contents": [{"parts": parts_list, "role": "user"}],
                    "config": config,
                })

        job = self.client.batches.create(
            model=self._name,
            src=inline_requests,
            config={"display_name": f"annobench-{self._name}"},
        )
        return job.name

    @override
    def get_batch_status(self, batch_id: str) -> BatchStatus:
        job = self.client.batches.get(name=batch_id)

        status_map = {
            "JOB_STATE_QUEUED": "submitted",
            "JOB_STATE_PENDING": "submitted",
            "JOB_STATE_RUNNING": "processing",
            "JOB_STATE_SUCCEEDED": "completed",
            "JOB_STATE_FAILED": "failed",
            "JOB_STATE_CANCELLED": "failed",
            "JOB_STATE_CANCELLING": "processing",
            "JOB_STATE_PAUSED": "processing",
        }
        state_str = str(job.state) if job.state else "JOB_STATE_PENDING"
        mapped = status_map.get(state_str, "processing")

        return BatchStatus(
            batch_id=batch_id,
            status=mapped,
        )

    @override
    def get_batch_results(self, batch_id: str) -> list[BatchResultItem]:
        job = self.client.batches.get(name=batch_id)

        results: list[BatchResultItem] = []
        dest = job.dest
        if not dest or not hasattr(dest, "inlined_responses"):
            return results

        inlined = dest.inlined_responses or []
        for i, response in enumerate(inlined):
            custom_id = str(i)
            if hasattr(response, "key") and response.key:
                custom_id = response.key

            try:
                resp_obj = response.response if hasattr(response, "response") else response

                text = ""
                image_data: bytes | None = None

                if hasattr(resp_obj, "candidates") and resp_obj.candidates:
                    for part in resp_obj.candidates[0].content.parts:
                        if hasattr(part, "text") and part.text:
                            text += part.text
                        elif hasattr(part, "inline_data") and part.inline_data:
                            image_data = part.inline_data.data
                elif hasattr(resp_obj, "text"):
                    text = resp_obj.text or ""

                usage = getattr(resp_obj, "usage_metadata", None)
                token_usage = TokenUsage(
                    input_tokens=usage.prompt_token_count if usage else 0,
                    output_tokens=usage.candidates_token_count if usage else 0,
                    total_tokens=usage.total_token_count if usage else 0,
                )

                model_resp = ModelResponse(text=text, raw=None, usage=token_usage)
                img_resp = ImageResponse(image_data=image_data, usage=token_usage) if image_data else None

                results.append(BatchResultItem(
                    custom_id=custom_id,
                    response=model_resp,
                    image_response=img_resp,
                ))
            except Exception as e:
                results.append(BatchResultItem(
                    custom_id=custom_id,
                    error=str(e),
                ))

        return results

    @override
    def cancel_batch(self, batch_id: str) -> None:
        self.client.batches.cancel(name=batch_id)

    def submit_image_batch(self, requests: list[BatchRequest]) -> str:
        """Submit a separate batch for image generation tasks using the image model."""
        inline_requests: list[dict[str, Any]] = []
        for req in requests:
            contents = _build_contents(
                req.prompt,
                req.images if self._supports_vision else None,
            )

            config: dict[str, Any] = {
                "response_modalities": ["TEXT", "IMAGE"],
            }

            if isinstance(contents, str):
                parts = [{"text": contents}]
                inline_requests.append({
                    "key": req.custom_id,
                    "contents": [{"parts": parts, "role": "user"}],
                    "config": config,
                })
            else:
                parts_list = []
                for item in contents:
                    if isinstance(item, str):
                        parts_list.append({"text": item})
                    else:
                        parts_list.append(item)
                inline_requests.append({
                    "key": req.custom_id,
                    "contents": [{"parts": parts_list, "role": "user"}],
                    "config": config,
                })

        job = self.client.batches.create(
            model=self._image_generation_model,
            src=inline_requests,
            config={"display_name": f"annobench-image-{self._image_generation_model}"},
        )
        return job.name


# -- module-level helpers ----------------------------------------------------


def _build_contents(
    prompt: str, images: list[str] | None,
) -> str | list[Any]:
    if not images:
        return prompt

    parts: list[Any] = []
    for img_path in images:
        path = Path(img_path)
        if not path.exists():
            continue
        mime_type = _get_mime_type(img_path)
        parts.append(
            types.Part.from_bytes(data=path.read_bytes(), mime_type=mime_type)
        )
    parts.append(prompt)
    return parts


def _get_mime_type(image_path: str) -> str:
    ext = image_path.lower().rsplit(".", 1)[-1] if "." in image_path else "png"
    return {
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "webp": "image/webp",
        "gif": "image/gif",
    }.get(ext, "image/png")


# Auto-register with the factory when imported.
from . import ModelFactory  # noqa: E402

ModelFactory.register("google", GoogleModel)

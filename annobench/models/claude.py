"""
Anthropic Claude model adapter.

Uses the Message Batches API for asynchronous processing.
Contains only provider-specific API logic -- no domain knowledge about
prompts, tasks, or evaluation.
"""

import base64
import os
from pathlib import Path
from typing import Any, override

from anthropic import Anthropic
from anthropic.types.message_create_params import MessageCreateParamsNonStreaming
from anthropic.types.messages.batch_create_params import Request

from .base import (
    BatchRequest,
    BatchResultItem,
    BatchStatus,
    LLMModel,
    ModelResponse,
    TokenUsage,
)

VISION_MODELS = [
    "claude-sonnet-4",
    "claude-opus-4",
    "claude-4",
    "claude-3.7-sonnet",
    "claude-3.5-sonnet",
    "claude-3-opus",
    "claude-3-sonnet",
    "claude-3-haiku",
]


class ClaudeModel(LLMModel):
    """Anthropic Claude provider adapter using the Message Batches API."""

    def __init__(self, config: dict[str, Any], /) -> None:
        api_key = config.get("api_key", os.environ.get("ANTHROPIC_API_KEY"))
        if not api_key:
            raise ValueError(
                "Anthropic API key must be provided in config or "
                "ANTHROPIC_API_KEY environment variable"
            )

        client_kwargs: dict[str, Any] = {"api_key": api_key}
        if config.get("base_url"):
            client_kwargs["base_url"] = config["base_url"]

        self.client = Anthropic(**client_kwargs)

        self._name: str = config.get("model_name", "claude-sonnet-4-20250514")
        self._supports_vision: bool = config.get("supports_vision", False) or any(
            vm in self._name.lower() for vm in VISION_MODELS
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

    # -- public API ----------------------------------------------------------

    @override
    def is_available(self) -> bool:
        try:
            self.client.messages.create(
                model=self._name,
                max_tokens=1,
                messages=[{"role": "user", "content": "ping"}],
            )
            return True
        except Exception as e:
            print(f"Anthropic API not available: {e}")
            return False

    @override
    def submit_batch(self, requests: list[BatchRequest]) -> str:
        batch_requests: list[Request] = []
        for req in requests:
            content = _build_content(
                req.prompt,
                req.images if self._supports_vision else None,
            )
            params = MessageCreateParamsNonStreaming(
                model=self._name,
                max_tokens=req.max_tokens,
                messages=[{"role": "user", "content": content}],
                temperature=req.temperature,
            )
            if req.system_prompt:
                params["system"] = req.system_prompt

            batch_requests.append(Request(
                custom_id=req.custom_id,
                params=params,
            ))

        batch = self.client.messages.batches.create(requests=batch_requests)
        return batch.id

    @override
    def get_batch_status(self, batch_id: str) -> BatchStatus:
        batch = self.client.messages.batches.retrieve(batch_id)

        status_map = {
            "in_progress": "processing",
            "ended": "completed",
            "canceling": "processing",
            "canceled": "failed",
            "expired": "expired",
        }
        mapped = status_map.get(batch.processing_status, "processing")

        counts = batch.request_counts
        total = (
            counts.processing + counts.succeeded + counts.errored
            + counts.canceled + counts.expired
        )

        if mapped == "completed" and counts.errored > 0 and counts.succeeded == 0:
            mapped = "failed"

        return BatchStatus(
            batch_id=batch_id,
            status=mapped,
            total=total,
            completed=counts.succeeded,
            failed=counts.errored + counts.canceled + counts.expired,
        )

    @override
    def get_batch_results(self, batch_id: str) -> list[BatchResultItem]:
        results: list[BatchResultItem] = []

        for entry in self.client.messages.batches.results(batch_id):
            custom_id = entry.custom_id
            result = entry.result

            if result.type == "succeeded":
                message = result.message
                text = message.content[0].text if message.content else ""
                usage = message.usage
                token_usage = TokenUsage(
                    input_tokens=usage.input_tokens if usage else 0,
                    output_tokens=usage.output_tokens if usage else 0,
                    total_tokens=(
                        (usage.input_tokens + usage.output_tokens) if usage else 0
                    ),
                )
                results.append(BatchResultItem(
                    custom_id=custom_id,
                    response=ModelResponse(
                        text=text,
                        raw=message.model_dump() if hasattr(message, "model_dump") else None,
                        usage=token_usage,
                    ),
                ))
            elif result.type == "errored":
                error = result.error
                results.append(BatchResultItem(
                    custom_id=custom_id,
                    error=error.message if hasattr(error, "message") else str(error),
                ))
            else:
                results.append(BatchResultItem(
                    custom_id=custom_id,
                    error=f"Request {result.type}",
                ))

        return results

    @override
    def cancel_batch(self, batch_id: str) -> None:
        self.client.messages.batches.cancel(batch_id)


# -- module-level helpers ----------------------------------------------------


def _build_content(
    prompt: str, images: list[str] | None,
) -> str | list[dict[str, Any]]:
    if not images:
        return prompt

    content: list[dict[str, Any]] = []
    for img_path in images:
        image_data = base64.standard_b64encode(
            Path(img_path).read_bytes()
        ).decode("utf-8")
        media_type = _get_media_type(img_path)
        content.append({
            "type": "image",
            "source": {
                "type": "base64",
                "media_type": media_type,
                "data": image_data,
            },
        })
    content.append({"type": "text", "text": prompt})
    return content


def _get_media_type(image_path: str) -> str:
    ext = image_path.lower().rsplit(".", 1)[-1] if "." in image_path else "png"
    return {
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "webp": "image/webp",
        "gif": "image/gif",
    }.get(ext, "image/png")


# Auto-register with the factory when imported.
from . import ModelFactory  # noqa: E402

ModelFactory.register("claude", ClaudeModel)

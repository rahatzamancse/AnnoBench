"""
Anthropic Claude model adapter.

Uses the Messages API for text/vision.  Contains only provider-specific API
logic -- no domain knowledge about prompts, tasks, or evaluation.
"""

import base64
import logging
import os
from pathlib import Path
from typing import Any, override

from anthropic import Anthropic

from .base import LLMModel, ModelResponse, TokenUsage

logger = logging.getLogger(__name__)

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
    """Anthropic Claude provider adapter using the Messages API."""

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
            self.client.messages.create(
                model=self._name,
                max_tokens=1,
                messages=[{"role": "user", "content": "ping"}],
            )
            return True
        except Exception as e:
            logger.warning("Anthropic API not available: %s", e)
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
        content = _build_content(
            prompt, raster_paths if self._supports_vision else None
        )

        kwargs: dict[str, Any] = {
            "model": self._name,
            "max_tokens": max_tokens,
            "messages": [{"role": "user", "content": content}],
            "temperature": temperature,
        }
        if system_prompt:
            kwargs["system"] = system_prompt

        response = self.client.messages.create(**kwargs, timeout=self._timeout)

        text = response.content[0].text if response.content else ""
        usage = response.usage
        token_usage = TokenUsage(
            input_tokens=usage.input_tokens if usage else 0,
            output_tokens=usage.output_tokens if usage else 0,
            total_tokens=(
                (usage.input_tokens + usage.output_tokens) if usage else 0
            ),
        )
        raw = response.model_dump() if hasattr(response, "model_dump") else None
        truncated = getattr(response, "stop_reason", None) == "max_tokens"
        return ModelResponse(text=text, raw=raw, usage=token_usage, truncated=truncated)


# -- module-level helpers ----------------------------------------------------


def _build_content(
    prompt: str, raster_paths: list[str] | None,
) -> str | list[dict[str, Any]]:
    if not raster_paths:
        return prompt

    content: list[dict[str, Any]] = []
    for img_path in raster_paths:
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


# Auto-register with the factory and provider registry when imported.
from . import ModelFactory, ProviderRegistry  # noqa: E402

ModelFactory.register("claude", ClaudeModel)
ProviderRegistry.register(
    "claude",
    {
        "label": "Anthropic Claude",
        "default_model": "claude-sonnet-4-20250514",
        "api_key_env": "ANTHROPIC_API_KEY",
        "api_key_placeholder": "sk-ant-...",
        "base_url_placeholder": "https://api.anthropic.com",
        "api_key_docs_url": "https://console.anthropic.com/settings/keys",
        "models": [
            {"value": "claude-sonnet-4-20250514", "label": "Claude Sonnet 4", "vision": True, "pricing": {"input_per_1m": 3, "output_per_1m": 15, "raster_input_tokens": 1000}},
            {"value": "claude-opus-4-20250514", "label": "Claude Opus 4", "vision": True, "pricing": {"input_per_1m": 15, "output_per_1m": 75, "raster_input_tokens": 1000}},
            {"value": "claude-3.7-sonnet-20250219", "label": "Claude 3.7 Sonnet", "vision": True, "pricing": {"input_per_1m": 3, "output_per_1m": 15, "raster_input_tokens": 1000}},
            {"value": "claude-3.5-sonnet-20241022", "label": "Claude 3.5 Sonnet", "vision": True, "pricing": {"input_per_1m": 3, "output_per_1m": 15, "raster_input_tokens": 1000}},
            {"value": "claude-3-opus-20240229", "label": "Claude 3 Opus", "vision": True, "pricing": {"input_per_1m": 15, "output_per_1m": 75, "raster_input_tokens": 1000}},
            {"value": "claude-3-haiku-20240307", "label": "Claude 3 Haiku", "vision": True, "pricing": {"input_per_1m": 0.25, "output_per_1m": 1.25, "raster_input_tokens": 1000}},
        ],
        "raster_generation_models": None,
        "default_raster_generation_model": None,
    },
)

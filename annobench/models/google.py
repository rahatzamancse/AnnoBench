"""
Google Gemini model adapter.

Uses the Google Gen AI SDK for text/vision and raster generation.
Contains only provider-specific API logic -- no domain knowledge
about prompts, tasks, or evaluation.
"""

import logging
import os
from pathlib import Path
from typing import Any, override

from google import genai
from google.genai import types

from .base import LLMModel, ModelResponse, RasterResponse, TokenUsage

logger = logging.getLogger(__name__)

VISION_MODELS = [
    "gemini-3",
    "gemini-2.5-pro",
    "gemini-2.5-flash",
    "gemini-2.0-flash",
    "gemini-2.0-pro",
    "gemini-1.5-pro",
    "gemini-1.5-flash",
]

THINKING_MODELS = [
    "gemini-3",
    "gemini-2.5-pro",
    "gemini-2.5-flash",
]

RASTER_GENERATION_MODEL_IDS = [
    "gemini-2.5-flash-image",
    "gemini-3.1-flash-image-preview",
    "gemini-3-pro-image-preview",
]


class GoogleModel(LLMModel):
    """Google Gemini provider adapter using the Gen AI SDK."""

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
        self._supports_raster_generation: bool = config.get(
            "supports_raster_generation", False
        ) or any(im in self._name.lower() for im in RASTER_GENERATION_MODEL_IDS)
        self._raster_generation_model: str = config.get(
            "raster_generation_model", "gemini-2.5-flash-image"
        )
        self._is_thinking_model: bool = any(
            tm in self._name.lower() for tm in THINKING_MODELS
        )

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
    def supports_raster_generation(self) -> bool:
        return self._supports_raster_generation

    # -- public API ----------------------------------------------------------

    @override
    def is_available(self) -> bool:
        try:
            self.client.models.get(model=self._name)
            return True
        except Exception as e:
            logger.warning("Google API not available: %s", e)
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
        contents = _build_contents(
            prompt, raster_paths if self._supports_vision else None
        )

        gen_config = types.GenerateContentConfig(
            temperature=temperature,
            max_output_tokens=max_tokens,
        )
        if self._is_thinking_model:
            gen_config.thinking_config = types.ThinkingConfig(thinking_budget=0)
        if system_prompt:
            gen_config.system_instruction = system_prompt

        response = self.client.models.generate_content(
            model=self._name,
            contents=contents,
            config=gen_config,
        )

        finish_reason = None
        if response.candidates:
            finish_reason = response.candidates[0].finish_reason
        if finish_reason and str(finish_reason) == "MAX_TOKENS":
            logger.warning(
                "Gemini response truncated (finish_reason=MAX_TOKENS) for model %s. "
                "Consider increasing max_tokens (currently %d).",
                self._name,
                max_tokens,
            )

        text = response.text or ""
        usage = response.usage_metadata
        thoughts_tokens = getattr(usage, "thoughts_token_count", 0) or 0
        if thoughts_tokens:
            logger.info(
                "Gemini %s used %d thinking tokens, %d output tokens",
                self._name,
                thoughts_tokens,
                usage.candidates_token_count if usage else 0,
            )
        token_usage = TokenUsage(
            input_tokens=usage.prompt_token_count if usage else 0,
            output_tokens=usage.candidates_token_count if usage else 0,
            total_tokens=usage.total_token_count if usage else 0,
        )
        raw = response.model_dump() if hasattr(response, "model_dump") else None
        return ModelResponse(text=text, raw=raw, usage=token_usage)

    @override
    def generate_raster(
        self,
        prompt: str,
        /,
        *,
        source_raster_path: str | None = None,
        size: str = "1024x1024",
        quality: str = "high",
    ) -> RasterResponse:
        contents: list[Any] = []
        if source_raster_path:
            img_path = Path(source_raster_path)
            if not img_path.exists():
                raise ValueError(f"Could not find source raster: {source_raster_path}")
            mime_type = _get_mime_type(source_raster_path)
            contents.append(
                types.Part.from_bytes(data=img_path.read_bytes(), mime_type=mime_type)
            )
        contents.append(prompt)

        gen_config = types.GenerateContentConfig(
            response_modalities=["TEXT", "IMAGE"],
        )

        response = self.client.models.generate_content(
            model=self._raster_generation_model,
            contents=contents,
            config=gen_config,
        )

        if not response.candidates or not response.candidates[0].content:
            raise ValueError(
                "No candidates in response (possibly blocked by safety filters)"
            )

        for part in response.candidates[0].content.parts:
            if part.inline_data:
                img_bytes = part.inline_data.data
                usage = response.usage_metadata
                token_usage = TokenUsage(
                    input_tokens=usage.prompt_token_count if usage else 0,
                    output_tokens=usage.candidates_token_count if usage else 0,
                    total_tokens=usage.total_token_count if usage else 0,
                )
                return RasterResponse(raster_data=img_bytes, usage=token_usage)

        raise ValueError("No raster data in response")


# -- module-level helpers ----------------------------------------------------


def _build_contents(
    prompt: str, raster_paths: list[str] | None,
) -> str | list[Any]:
    if not raster_paths:
        return prompt

    parts: list[Any] = []
    for img_path in raster_paths:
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


# Auto-register with the factory and provider registry when imported.
from . import ModelFactory, ProviderRegistry  # noqa: E402

ModelFactory.register("google", GoogleModel)
ProviderRegistry.register(
    "google",
    {
        "label": "Google Gemini",
        "default_model": "gemini-2.5-flash",
        "api_key_env": "GEMINI_API_KEY",
        "api_key_placeholder": "AIza...",
        "base_url_placeholder": "https://generativelanguage.googleapis.com",
        "api_key_docs_url": "https://aistudio.google.com/apikey",
        "models": [
            {"value": "gemini-2.5-flash", "label": "Gemini 2.5 Flash", "vision": True, "pricing": {"input_per_1m": 0.30, "output_per_1m": 2.50, "raster_input_tokens": 258}},
            {"value": "gemini-2.5-pro", "label": "Gemini 2.5 Pro", "vision": True, "pricing": {"input_per_1m": 1.25, "output_per_1m": 10, "raster_input_tokens": 258}},
            {"value": "gemini-2.0-flash", "label": "Gemini 2.0 Flash", "vision": True, "pricing": {"input_per_1m": 0.10, "output_per_1m": 0.40, "raster_input_tokens": 258}},
            {"value": "gemini-1.5-pro", "label": "Gemini 1.5 Pro", "vision": True, "pricing": {"input_per_1m": 1.25, "output_per_1m": 5, "raster_input_tokens": 258}},
            {"value": "gemini-1.5-flash", "label": "Gemini 1.5 Flash", "vision": True, "pricing": {"input_per_1m": 0.075, "output_per_1m": 0.30, "raster_input_tokens": 258}},
        ],
        "raster_generation_models": [
            {"value": "gemini-2.5-flash-image", "label": "Gemini 2.5 Flash Image (Recommended)"},
            {"value": "gemini-3.1-flash-image-preview", "label": "Gemini 3.1 Flash Image"},
            {"value": "gemini-3-pro-image-preview", "label": "Gemini 3 Pro Image"},
        ],
        "default_raster_generation_model": "gemini-2.5-flash-image",
    },
)

"""
OpenAI model adapter.

Uses the Responses API for text/vision and the image_generation tool for
raster (PNG) output.  Contains only provider-specific API logic -- no domain
knowledge about prompts, tasks, or evaluation.
"""

import base64
import logging
import os
import tempfile
from pathlib import Path
from typing import Any, override

from openai import OpenAI
from PIL import Image
from PIL.Image import Resampling

from .base import LLMModel, ModelResponse, RasterResponse, TokenUsage

logger = logging.getLogger(__name__)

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
    """OpenAI provider adapter using the Responses API."""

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
        self._supports_raster_generation: bool = config.get(
            "supports_raster_generation", True
        )

        self._raster_generation_model: str = config.get(
            "raster_generation_model", "gpt-image-1.5"
        )
        self._raster_generation_quality: str = config.get(
            "raster_generation_quality", "high"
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

    @property
    @override
    def supports_raster_generation(self) -> bool:
        return self._supports_raster_generation

    # -- public API ----------------------------------------------------------

    @override
    def is_available(self) -> bool:
        try:
            self.client.models.list()
            return True
        except Exception as e:
            logger.warning("OpenAI API not available: %s", e)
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
        input_content = self._build_input(prompt, raster_paths)

        kwargs: dict[str, Any] = {
            "model": self._name,
            "input": input_content,
            "temperature": temperature,
            "max_output_tokens": max_tokens,
            "store": False,
        }
        if system_prompt:
            kwargs["instructions"] = system_prompt

        response = self.client.responses.create(**kwargs, timeout=self._timeout)

        text = response.output_text if hasattr(response, "output_text") else ""
        usage = response.usage
        token_usage = TokenUsage(
            input_tokens=usage.input_tokens if usage else 0,
            output_tokens=usage.output_tokens if usage else 0,
            total_tokens=usage.total_tokens if usage else 0,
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
        resized_path: str | None = None
        try:
            input_content: Any
            output_size = size

            if source_raster_path:
                img_path = Path(source_raster_path)
                if not img_path.exists():
                    raise ValueError(f"Could not find source raster: {source_raster_path}")

                output_size = self._get_closest_output_size(source_raster_path)
                resized_path = self._resize_to_output_aspect(source_raster_path, output_size)

                image_base64 = _encode_image_base64(resized_path)
                image_format = _get_image_format(resized_path)

                input_content = [{
                    "role": "user",
                    "content": [
                        {
                            "type": "input_image",
                            "image_url": f"data:image/{image_format};base64,{image_base64}",
                        },
                        {
                            "type": "input_text",
                            "text": prompt,
                        },
                    ],
                }]
            else:
                input_content = [{
                    "role": "user",
                    "content": [
                        {
                            "type": "input_text",
                            "text": (
                                "Generate a NEW raster from scratch based on "
                                "the following instructions. Do NOT attempt "
                                "to edit an existing raster.\n\n" + prompt
                            ),
                        },
                    ],
                }]

            response = self.client.responses.create(
                model=self._name,
                input=input_content,
                tools=[{
                    "type": "image_generation",
                    "model": self._raster_generation_model,
                    "size": output_size,
                    "quality": quality,
                }],
                store=False,
                timeout=self._timeout,
            )

            raster_gen_outputs = [
                output.result
                for output in response.output
                if output.type == "image_generation_call"
            ]
            if not raster_gen_outputs:
                raise ValueError("No raster data in response")

            img_bytes = base64.b64decode(raster_gen_outputs[0])

            usage = response.usage
            token_usage = TokenUsage(
                input_tokens=usage.input_tokens if usage else 0,
                output_tokens=usage.output_tokens if usage else 0,
                total_tokens=usage.total_tokens if usage else 0,
            )
            return RasterResponse(raster_data=img_bytes, usage=token_usage)

        finally:
            if resized_path and resized_path != source_raster_path:
                try:
                    os.unlink(resized_path)
                except OSError:
                    pass

    # -- private helpers -----------------------------------------------------

    def _build_input(
        self, prompt: str, raster_paths: list[str] | None,
    ) -> str | list[dict[str, Any]]:
        if not raster_paths or not self._supports_vision:
            return prompt

        content: list[dict[str, Any]] = [
            {"type": "input_text", "text": prompt},
        ]
        for img_path in raster_paths:
            image_base64 = _encode_image_base64(img_path)
            image_format = _get_image_format(img_path)
            content.append({
                "type": "input_image",
                "image_url": f"data:image/{image_format};base64,{image_base64}",
            })

        return [{"role": "user", "content": content}]

    @staticmethod
    def _get_closest_output_size(image_path: str) -> str:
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
    def _resize_to_output_aspect(image_path: str, output_size: str) -> str:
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


# Auto-register with the factory and provider registry when imported.
from . import ModelFactory, ProviderRegistry  # noqa: E402

ModelFactory.register("openai", OpenAIModel)
ProviderRegistry.register(
    "openai",
    {
        "label": "OpenAI",
        "default_model": "gpt-5.2",
        "api_key_env": "OPENAI_API_KEY",
        "api_key_placeholder": "sk-...",
        "base_url_placeholder": "https://api.openai.com/v1",
        "api_key_docs_url": "https://platform.openai.com/api-keys",
        "models": [
            {"value": "gpt-5.2", "label": "GPT-5.2", "vision": True, "pricing": {"input_per_1m": 1.75, "output_per_1m": 14.0, "raster_input_tokens": 765}},
            {"value": "gpt-5", "label": "GPT-5", "vision": True, "pricing": {"input_per_1m": 1.25, "output_per_1m": 10.0, "raster_input_tokens": 765}},
            {"value": "gpt-5-mini", "label": "GPT-5 Mini", "vision": True, "pricing": {"input_per_1m": 0.25, "output_per_1m": 2.0, "raster_input_tokens": 765}},
            {"value": "gpt-5-nano", "label": "GPT-5 Nano", "vision": True, "pricing": {"input_per_1m": 0.05, "output_per_1m": 0.4, "raster_input_tokens": 765}},
            {"value": "o3", "label": "o3", "vision": True, "pricing": {"input_per_1m": 2.0, "output_per_1m": 8.0, "raster_input_tokens": 765}},
            {"value": "o4-mini", "label": "o4-mini", "vision": True, "pricing": {"input_per_1m": 1.1, "output_per_1m": 4.4, "raster_input_tokens": 765}},
            {"value": "gpt-4.1", "label": "GPT-4.1", "vision": True, "pricing": {"input_per_1m": 2.0, "output_per_1m": 8.0, "raster_input_tokens": 765}},
            {"value": "gpt-4.1-mini", "label": "GPT-4.1 Mini", "vision": True, "pricing": {"input_per_1m": 0.4, "output_per_1m": 1.6, "raster_input_tokens": 1659}},
            {"value": "gpt-4.1-nano", "label": "GPT-4.1 Nano", "vision": True, "pricing": {"input_per_1m": 0.1, "output_per_1m": 0.4, "raster_input_tokens": 2519}},
            {"value": "gpt-4o", "label": "GPT-4o", "vision": True, "pricing": {"input_per_1m": 2.5, "output_per_1m": 10.0, "raster_input_tokens": 765}},
            {"value": "gpt-4o-mini", "label": "GPT-4o Mini", "vision": True, "pricing": {"input_per_1m": 0.15, "output_per_1m": 0.6, "raster_input_tokens": 25501}},
        ],
        "raster_generation_models": [
            {"value": "gpt-image-1.5", "label": "GPT Image 1.5 (Recommended)", "pricing": {
                "low": {"1024x1024": 0.009, "1024x1536": 0.013, "1536x1024": 0.013},
                "medium": {"1024x1024": 0.034, "1024x1536": 0.05, "1536x1024": 0.05},
                "high": {"1024x1024": 0.133, "1024x1536": 0.2, "1536x1024": 0.2},
            }},
            {"value": "gpt-image-1", "label": "GPT Image 1", "pricing": {
                "low": {"1024x1024": 0.011, "1024x1536": 0.016, "1536x1024": 0.016},
                "medium": {"1024x1024": 0.042, "1024x1536": 0.063, "1536x1024": 0.063},
                "high": {"1024x1024": 0.167, "1024x1536": 0.25, "1536x1024": 0.25},
            }},
            {"value": "gpt-image-1-mini", "label": "GPT Image 1 Mini", "pricing": {
                "low": {"1024x1024": 0.005, "1024x1536": 0.006, "1536x1024": 0.006},
                "medium": {"1024x1024": 0.011, "1024x1536": 0.015, "1536x1024": 0.015},
                "high": {"1024x1024": 0.036, "1024x1536": 0.052, "1536x1024": 0.052},
            }},
            {"value": "dall-e-3", "label": "DALL-E 3"},
            {"value": "dall-e-2", "label": "DALL-E 2"},
        ],
        "default_raster_generation_model": "gpt-image-1.5",
    },
)

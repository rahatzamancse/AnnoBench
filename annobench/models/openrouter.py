"""
OpenRouter model adapter.

Chat Completions for text and vision. Raster output uses OpenRouter's
Image API. Catalog and prices come from OpenRouter's public model endpoints.
"""

import base64
from typing import Any, ClassVar, override

from PIL import Image

from .base import RasterResponse, TokenUsage
from .openai_compatible import (
    OpenAICompatibleChatModel,
    call_with_retries,
    closest_aspect_ratio,
    gateway_get,
    image_data_url,
    to_png,
)

_RASTER_SIZES = ("1024x1024", "1024x1536", "1536x1024")
_QUALITIES = ("low", "medium", "high")
_INPUT_BILLABLES = {"input_reference", "input_image"}


class OpenRouterModel(OpenAICompatibleChatModel):
    """OpenRouter gateway adapter."""

    DEFAULT_BASE_URL: ClassVar[str] = "https://openrouter.ai/api/v1"
    API_KEY_ENV: ClassVar[str] = "OPENROUTER_API_KEY"
    REQUIRES_API_KEY: ClassVar[bool] = True
    EXTRA_HEADERS: ClassVar[dict[str, str]] = {"X-OpenRouter-Title": "AnnoBench"}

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
        if not self._raster_generation_model:
            raise ValueError("No OpenRouter image model is configured")

        if source_raster_path:
            with Image.open(source_raster_path) as img:
                width, height = img.size
        else:
            width, height = 1024, 1024

        body: dict[str, Any] = {
            "model": self._raster_generation_model,
            "prompt": prompt,
            "quality": self._chosen_quality(quality),
            "aspect_ratio": closest_aspect_ratio(width, height),
        }
        if source_raster_path:
            body["input_references"] = [{
                "type": "image_url",
                "image_url": {"url": image_data_url(source_raster_path)},
            }]

        raw = call_with_retries(
            lambda: self.client.post(
                "/images",
                body=body,
                cast_to=object,
                options={"timeout": self._timeout},
            ),
            label=self._raster_generation_model,
        )
        if not isinstance(raw, dict):
            raise ValueError("OpenRouter image response was not a JSON object")

        images = raw.get("data") or []
        if not images or not images[0].get("b64_json"):
            raise ValueError("No raster data in OpenRouter image response")

        img_bytes = to_png(base64.b64decode(images[0]["b64_json"]))
        usage = raw.get("usage") or {}
        token_usage = TokenUsage(
            input_tokens=int(usage.get("prompt_tokens") or 0),
            output_tokens=int(usage.get("completion_tokens") or 0),
            total_tokens=int(usage.get("total_tokens") or 0),
        )
        return RasterResponse(raster_data=img_bytes, raw=raw, usage=token_usage)

    @classmethod
    @override
    def list_models(
        cls, api_key: str | None, base_url: str | None,
    ) -> list[dict[str, Any]]:
        payload = gateway_get(f"{cls.resolve_base_url(base_url)}/models", api_key)
        entries = payload.get("data") if isinstance(payload, dict) else None
        if not isinstance(entries, list):
            raise ValueError("OpenRouter model list was missing data")

        models: list[dict[str, Any]] = []
        for item in entries:
            model_id = item.get("id")
            if not model_id:
                continue
            modalities = (item.get("architecture") or {}).get("input_modalities") or []
            entry: dict[str, Any] = {
                "value": model_id,
                "label": item.get("name") or model_id,
                "vision": "image" in modalities,
            }
            pricing = _text_pricing(item.get("pricing") or {})
            if pricing:
                entry["pricing"] = pricing
            models.append(entry)
        models.sort(key=lambda m: str(m["label"]).casefold())
        return models

    @classmethod
    @override
    def list_raster_models(
        cls, api_key: str | None, base_url: str | None,
    ) -> list[dict[str, Any]]:
        payload = gateway_get(
            f"{cls.resolve_base_url(base_url)}/images/models", api_key,
        )
        entries = payload.get("data") if isinstance(payload, dict) else None
        if not isinstance(entries, list):
            raise ValueError("OpenRouter image model list was missing data")

        models: list[dict[str, Any]] = []
        for item in entries:
            model_id = item.get("id")
            if not model_id:
                continue
            modalities = (item.get("architecture") or {}).get("input_modalities") or []
            models.append({
                "value": model_id,
                "label": item.get("name") or model_id,
                "edits": "image" in modalities,
            })
        models.sort(key=lambda m: str(m["label"]).casefold())
        return models

    @classmethod
    @override
    def raster_model_pricing(
        cls, model: str, api_key: str | None, base_url: str | None,
    ) -> dict[str, Any] | None:
        payload = gateway_get(
            f"{cls.resolve_base_url(base_url)}/images/models/{model}/endpoints",
            api_key,
        )
        endpoints = payload.get("endpoints") if isinstance(payload, dict) else None
        if not isinstance(endpoints, list):
            return None

        priced = [prices for ep in endpoints if (prices := _endpoint_prices(ep))]
        if not priced:
            return None
        cheapest = min(priced, key=lambda prices: prices["1024x1024"])
        return {quality: dict(cheapest) for quality in _QUALITIES}


def _text_pricing(pricing: dict[str, Any]) -> dict[str, Any] | None:
    prompt = _per_million(pricing.get("prompt"))
    completion = _per_million(pricing.get("completion"))
    if prompt is None or completion is None:
        return None
    return {
        "input_per_1m": prompt,
        "output_per_1m": completion,
        "raster_input_tokens": 1000,
    }


def _per_million(value: Any) -> float | None:
    try:
        amount = float(value)
    except (TypeError, ValueError):
        return None
    if amount < 0:
        return None
    return amount * 1_000_000


def _variant_rank(line: dict[str, Any]) -> int:
    variant = str(line.get("variant") or "").lower()
    if variant in {"1k", "1024"}:
        return 0
    if not variant:
        return 1
    return 2


def _select_line(
    lines: list[dict[str, Any]], billables: set[str],
) -> dict[str, Any] | None:
    candidates = [line for line in lines if line.get("billable") in billables]
    if not candidates:
        return None
    best = min(_variant_rank(line) for line in candidates)
    if best == 2:
        return None
    chosen = [line for line in candidates if _variant_rank(line) == best]
    return min(chosen, key=lambda line: float(line.get("cost_usd") or 0))


def _line_cost(line: dict[str, Any], pixels: int) -> float | None:
    unit = line.get("unit")
    try:
        cost = float(line["cost_usd"])
    except (KeyError, TypeError, ValueError):
        return None
    if unit == "image":
        return cost
    if unit == "megapixel":
        return cost * pixels / 1_000_000
    return None


def _endpoint_prices(endpoint: dict[str, Any]) -> dict[str, float] | None:
    lines = endpoint.get("pricing") or []
    if not isinstance(lines, list):
        return None
    output = _select_line(lines, {"output_image"})
    if output is None or output.get("unit") == "token":
        return None
    extra = _select_line(lines, _INPUT_BILLABLES)
    if extra is not None and extra.get("unit") == "token":
        return None

    prices: dict[str, float] = {}
    for size in _RASTER_SIZES:
        width, height = (int(part) for part in size.split("x"))
        pixels = width * height
        amount = _line_cost(output, pixels)
        if amount is None:
            return None
        if extra is not None:
            added = _line_cost(extra, pixels)
            if added is None:
                return None
            amount += added
        prices[size] = amount
    return prices


from . import ModelFactory, ProviderRegistry  # noqa: E402

ModelFactory.register("openrouter", OpenRouterModel)
ProviderRegistry.register(
    "openrouter",
    {
        "label": "OpenRouter",
        "default_model": "openai/gpt-4o",
        "api_key_env": "OPENROUTER_API_KEY",
        "api_key_placeholder": "sk-or-...",
        "base_url_placeholder": "https://openrouter.ai/api/v1",
        "api_key_docs_url": "https://openrouter.ai/keys",
        "dynamic_models": True,
        "models": [],
        "raster_generation_models": [],
        "default_raster_generation_model": "google/gemini-2.5-flash-image",
    },
)

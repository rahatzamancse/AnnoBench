"""
LiteLLM Proxy model adapter.

Talks to a self-hosted LiteLLM proxy over the OpenAI-compatible API.
Image generation uses /v1/images/edits when a source raster is present and
/v1/images/generations otherwise. Image prices are not fetched; the cost
dialog collects them by hand.
"""

import base64
import logging
import os
from typing import Any, ClassVar, override

import requests

from .base import RasterResponse, TokenUsage
from .openai_compatible import (
    OpenAICompatibleChatModel,
    closest_output_size,
    gateway_get,
    resize_to_output_aspect,
    to_png,
)

logger = logging.getLogger(__name__)

_IMAGE_MODES = {"image_generation", "image_edit"}


class LiteLLMModel(OpenAICompatibleChatModel):
    """LiteLLM Proxy adapter."""

    DEFAULT_BASE_URL: ClassVar[str] = "http://localhost:4000"
    API_KEY_ENV: ClassVar[str] = "LITELLM_API_KEY"
    REQUIRES_API_KEY: ClassVar[bool] = False

    @classmethod
    @override
    def resolve_base_url(cls, base_url: str | None) -> str:
        chosen = base_url or os.environ.get("LITELLM_BASE_URL") or cls.DEFAULT_BASE_URL
        return chosen.rstrip("/")

    @classmethod
    def proxy_root(cls, base_url: str | None) -> str:
        root = cls.resolve_base_url(base_url)
        if root.endswith("/v1"):
            root = root[:-3]
        return root.rstrip("/")

    @classmethod
    @override
    def openai_base_url(cls, gateway_base: str) -> str:
        return f"{cls.proxy_root(gateway_base)}/v1"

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
            raise ValueError("No LiteLLM image model is configured")

        chosen_quality = self._chosen_quality(quality)
        resized_path: str | None = None
        try:
            if source_raster_path:
                output_size = closest_output_size(source_raster_path)
                resized_path = resize_to_output_aspect(source_raster_path, output_size)
                with open(resized_path, "rb") as image_file:
                    response = self.client.images.edit(
                        model=self._raster_generation_model,
                        image=image_file,
                        prompt=prompt,
                        size=output_size,
                        quality=chosen_quality,
                        response_format="b64_json",
                        timeout=self._timeout,
                    )
            else:
                response = self.client.images.generate(
                    model=self._raster_generation_model,
                    prompt=prompt,
                    size=size,
                    quality=chosen_quality,
                    response_format="b64_json",
                    timeout=self._timeout,
                )
        finally:
            if resized_path and resized_path != source_raster_path:
                try:
                    os.unlink(resized_path)
                except OSError:
                    pass

        return _raster_from_images_response(response, self._timeout)

    @classmethod
    @override
    def list_models(
        cls, api_key: str | None, base_url: str | None,
    ) -> list[dict[str, Any]]:
        root = cls.proxy_root(base_url)
        try:
            payload = gateway_get(f"{root}/model/info", api_key)
        except requests.RequestException as exc:
            logger.warning("LiteLLM /model/info failed (%s); falling back to /v1/models", exc)
            return _models_from_openai_list(
                gateway_get(f"{root}/v1/models", api_key),
            )

        entries = _info_entries(payload)
        if entries is None:
            return _models_from_openai_list(gateway_get(f"{root}/v1/models", api_key))

        models: list[dict[str, Any]] = []
        seen: set[str] = set()
        for item in entries:
            model_name = item.get("model_name")
            if not model_name or model_name in seen:
                continue
            info = item.get("model_info") or {}
            if info.get("mode") in _IMAGE_MODES:
                continue
            seen.add(model_name)
            entry: dict[str, Any] = {
                "value": model_name,
                "label": model_name,
                "vision": bool(info.get("supports_vision")),
            }
            pricing = _token_pricing(info)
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
        payload = gateway_get(f"{cls.proxy_root(base_url)}/model/info", api_key)
        entries = _info_entries(payload) or []
        models: list[dict[str, Any]] = []
        seen: set[str] = set()
        for item in entries:
            model_name = item.get("model_name")
            info = item.get("model_info") or {}
            if not model_name or model_name in seen or info.get("mode") not in _IMAGE_MODES:
                continue
            seen.add(model_name)
            models.append({
                "value": model_name,
                "label": model_name,
                "edits": info.get("mode") == "image_edit" or bool(info.get("supports_image_edit")),
            })
        models.sort(key=lambda m: str(m["label"]).casefold())
        return models


def _info_entries(payload: Any) -> list[dict[str, Any]] | None:
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict):
        data = payload.get("data")
        if isinstance(data, list):
            return data
    return None


def _token_pricing(info: dict[str, Any]) -> dict[str, Any] | None:
    try:
        input_cost = float(info["input_cost_per_token"])
        output_cost = float(info["output_cost_per_token"])
    except (KeyError, TypeError, ValueError):
        return None
    if input_cost < 0 or output_cost < 0:
        return None
    return {
        "input_per_1m": input_cost * 1_000_000,
        "output_per_1m": output_cost * 1_000_000,
        "raster_input_tokens": 1000,
    }


def _models_from_openai_list(payload: Any) -> list[dict[str, Any]]:
    entries = payload.get("data") if isinstance(payload, dict) else None
    if not isinstance(entries, list):
        raise ValueError("LiteLLM model list was missing data")
    models = [
        {"value": item["id"], "label": item["id"], "vision": False}
        for item in entries
        if item.get("id")
    ]
    models.sort(key=lambda m: str(m["label"]).casefold())
    return models


def _raster_from_images_response(response: Any, timeout: float) -> RasterResponse:
    data = getattr(response, "data", None) or []
    if not data:
        raise ValueError("No raster data in LiteLLM image response")
    item = data[0]
    encoded = getattr(item, "b64_json", None)
    url = getattr(item, "url", None)
    if encoded:
        raw = base64.b64decode(encoded)
    elif url:
        fetched = requests.get(url, timeout=timeout)
        fetched.raise_for_status()
        raw = fetched.content
    else:
        raise ValueError("LiteLLM image response had neither b64_json nor url")

    usage = getattr(response, "usage", None)
    token_usage = TokenUsage(
        input_tokens=int(getattr(usage, "input_tokens", 0) or getattr(usage, "prompt_tokens", 0) or 0),
        output_tokens=int(getattr(usage, "output_tokens", 0) or getattr(usage, "completion_tokens", 0) or 0),
        total_tokens=int(getattr(usage, "total_tokens", 0) or 0),
    )
    raw_dump = response.model_dump() if hasattr(response, "model_dump") else None
    return RasterResponse(raster_data=to_png(raw), raw=raw_dump, usage=token_usage)


from . import ModelFactory, ProviderRegistry  # noqa: E402

ModelFactory.register("litellm", LiteLLMModel)
ProviderRegistry.register(
    "litellm",
    {
        "label": "LiteLLM",
        "default_model": "",
        "api_key_env": "LITELLM_API_KEY",
        "api_key_placeholder": "sk-...",
        "base_url_placeholder": "http://localhost:4000",
        "api_key_docs_url": "https://docs.litellm.ai/docs/proxy/virtual_keys",
        "dynamic_models": True,
        "models": [],
        "raster_generation_models": [],
        "default_raster_generation_model": "",
    },
)

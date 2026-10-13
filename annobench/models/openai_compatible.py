"""
OpenAI-compatible Chat Completions adapter.

Shared by gateways that speak the OpenAI chat and image APIs (OpenRouter,
LiteLLM Proxy). Provider modules subclass this and supply catalog lookups.
"""

import base64
import io
import logging
import os
import tempfile
import time
from abc import abstractmethod
from collections.abc import Callable
from typing import Any, ClassVar, override

import requests
from openai import APIStatusError, OpenAI
from PIL import Image
from PIL.Image import Resampling

from .base import LLMModel, ModelResponse, ProviderAccountError, RasterResponse, TokenUsage

logger = logging.getLogger(__name__)

SUPPORTED_OUTPUT_SIZES: dict[str, tuple[int, int]] = {
    "1024x1024": (1024, 1024),
    "1536x1024": (1536, 1024),
    "1024x1536": (1024, 1536),
}

ASPECT_RATIOS: dict[str, float] = {
    "1:1": 1.0,
    "4:3": 4 / 3,
    "3:4": 3 / 4,
    "3:2": 3 / 2,
    "2:3": 2 / 3,
    "16:9": 16 / 9,
    "9:16": 9 / 16,
}


class OpenAICompatibleChatModel(LLMModel):
    """Chat Completions client with optional raster generation hooks."""

    DEFAULT_BASE_URL: ClassVar[str] = ""
    API_KEY_ENV: ClassVar[str] = ""
    REQUIRES_API_KEY: ClassVar[bool] = True
    PLACEHOLDER_API_KEY: ClassVar[str] = "sk-none"
    EXTRA_HEADERS: ClassVar[dict[str, str]] = {}

    def __init__(self, config: dict[str, Any], /) -> None:
        api_key = config.get("api_key") or os.environ.get(self.API_KEY_ENV) or ""
        if not api_key:
            if self.REQUIRES_API_KEY:
                env = self.API_KEY_ENV or "the provider API key"
                raise ValueError(
                    f"API key must be provided in config or the {env} environment variable"
                )
            api_key = self.PLACEHOLDER_API_KEY

        self._gateway_base = self.resolve_base_url(config.get("base_url") or None)
        self._api_key = api_key
        self._name = config.get("model_name", "unknown")
        self._supports_vision = bool(config.get("supports_vision", False))
        self._timeout = int(config.get("timeout", 1800))
        raster_model = config.get("raster_generation_model") or ""
        self._raster_generation_model = raster_model
        self._raster_generation_quality = config.get("raster_generation_quality", "high")
        self._supports_raster_generation = bool(
            config.get("supports_raster_generation", False)
        ) and bool(raster_model)

        client_kwargs: dict[str, Any] = {
            "api_key": api_key,
            "base_url": self.openai_base_url(self._gateway_base),
        }
        if self.EXTRA_HEADERS:
            client_kwargs["default_headers"] = dict(self.EXTRA_HEADERS)
        self.client = OpenAI(**client_kwargs)

    @classmethod
    def resolve_base_url(cls, base_url: str | None) -> str:
        return (base_url or cls.DEFAULT_BASE_URL).rstrip("/")

    @classmethod
    def openai_base_url(cls, gateway_base: str) -> str:
        return gateway_base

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

    @override
    def is_available(self) -> bool:
        try:
            self.client.models.list()
            return True
        except Exception as e:
            logger.warning("%s API not available: %s", type(self).__name__, e)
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
        messages: list[dict[str, Any]] = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({
            "role": "user",
            "content": self._user_content(prompt, raster_paths),
        })

        response = call_with_retries(
            lambda: self.client.chat.completions.create(
                model=self._name,
                messages=messages,
                temperature=temperature,
                max_tokens=max_tokens,
                timeout=self._timeout,
            ),
            label=self._name,
        )
        first = response.choices[0] if response.choices else None
        choice = first.message if first else None
        text = (choice.content if choice and choice.content else "") or ""
        usage = response.usage
        token_usage = TokenUsage(
            input_tokens=usage.prompt_tokens if usage and usage.prompt_tokens else 0,
            output_tokens=usage.completion_tokens if usage and usage.completion_tokens else 0,
            total_tokens=usage.total_tokens if usage and usage.total_tokens else 0,
        )
        raw = response.model_dump() if hasattr(response, "model_dump") else None
        truncated = bool(first) and getattr(first, "finish_reason", None) == "length"
        return ModelResponse(text=text, raw=raw, usage=token_usage, truncated=truncated)

    def _user_content(
        self, prompt: str, raster_paths: list[str] | None,
    ) -> str | list[dict[str, Any]]:
        if not raster_paths or not self._supports_vision:
            return prompt
        content: list[dict[str, Any]] = [{"type": "text", "text": prompt}]
        for img_path in raster_paths:
            content.append({
                "type": "image_url",
                "image_url": {"url": image_data_url(img_path)},
            })
        return content

    def _chosen_quality(self, quality: str) -> str:
        return self._raster_generation_quality or quality

    @classmethod
    @abstractmethod
    def list_models(
        cls, api_key: str | None, base_url: str | None,
    ) -> list[dict[str, Any]]:
        """Return catalog entries: value, label, vision, optional pricing."""

    @classmethod
    @abstractmethod
    def list_raster_models(
        cls, api_key: str | None, base_url: str | None,
    ) -> list[dict[str, Any]]:
        """Return image-model entries: value, label, edits."""

    @classmethod
    def raster_model_pricing(
        cls, model: str, api_key: str | None, base_url: str | None,
    ) -> dict[str, Any] | None:
        """Per-quality, per-size USD prices, or None when unknown."""
        return None


_RETRYABLE_STATUSES = frozenset({408, 409, 429, 500, 502, 503, 504})
MAX_RETRY_WAIT_SECONDS = 1800.0


def _error_payload(err: APIStatusError) -> dict[str, Any]:
    body = err.body if isinstance(err.body, dict) else {}
    inner = body.get("error")
    return inner if isinstance(inner, dict) else body


def _is_in_flight_limit(err: APIStatusError) -> bool:
    payload = _error_payload(err)
    reason = (payload.get("metadata") or {}).get("reason", "")
    return err.status_code == 402 and (
        reason == "in_flight_budget_exhausted" or "in-flight" in str(payload.get("message", ""))
    )


def _is_account_error(err: APIStatusError) -> bool:
    if err.status_code == 401:
        return True
    if err.status_code == 402:
        return not _is_in_flight_limit(err)
    if err.status_code == 403:
        metadata = _error_payload(err).get("metadata") or {}
        return bool(metadata.get("missing_attestation_types")) or metadata.get("provider_error_code") == "user_blocked"
    return False


def _retry_after_seconds(err: APIStatusError) -> float | None:
    header = err.response.headers.get("retry-after") if err.response is not None else None
    if header is None:
        header = ((_error_payload(err).get("metadata") or {}).get("headers") or {}).get("Retry-After")
    try:
        return float(header) if header is not None else None
    except (TypeError, ValueError):
        return None


def call_with_retries[T](fn: Callable[[], T], *, label: str) -> T:
    """Call *fn*, retrying rate limits, transient gateway errors and OpenRouter's
    in-flight credit reservation limit until MAX_RETRY_WAIT_SECONDS have been spent
    waiting. Account-level rejections raise :class:`ProviderAccountError`."""
    waited = 0.0
    attempt = 0
    while True:
        try:
            return fn()
        except APIStatusError as err:
            if _is_account_error(err):
                raise ProviderAccountError(str(err)) from err
            if err.status_code not in _RETRYABLE_STATUSES and not _is_in_flight_limit(err):
                raise
            delay = _retry_after_seconds(err) or min(120.0, 5.0 * 2 ** attempt)
            if waited + delay > MAX_RETRY_WAIT_SECONDS:
                raise
            logger.warning("%s: HTTP %s, retrying in %.0fs", label, err.status_code, delay)
            time.sleep(delay)
            waited += delay
            attempt += 1


def gateway_get(url: str, api_key: str | None, *, timeout: float = 30) -> Any:
    headers: dict[str, str] = {}
    if api_key and api_key != OpenAICompatibleChatModel.PLACEHOLDER_API_KEY:
        headers["Authorization"] = f"Bearer {api_key}"
    response = requests.get(url, headers=headers, timeout=timeout)
    response.raise_for_status()
    return response.json()


def encode_image_base64(image_path: str) -> str:
    with open(image_path, "rb") as f:
        return base64.b64encode(f.read()).decode("utf-8")


def image_format(image_path: str) -> str:
    ext = image_path.lower().rsplit(".", 1)[-1] if "." in image_path else "png"
    return {"jpg": "jpeg", "jpeg": "jpeg", "webp": "webp", "gif": "gif"}.get(ext, "png")


def image_data_url(image_path: str) -> str:
    return f"data:image/{image_format(image_path)};base64,{encode_image_base64(image_path)}"


def closest_output_size(image_path: str) -> str:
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


def closest_aspect_ratio(width: int, height: int) -> str:
    ratio = width / height if height else 1.0
    return min(ASPECT_RATIOS, key=lambda name: abs(ASPECT_RATIOS[name] - ratio))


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


def to_png(data: bytes) -> bytes:
    with Image.open(io.BytesIO(data)) as img:
        if img.format == "PNG":
            return data
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        return buf.getvalue()

"""
AnnoBench Model Adapters

Generic LLM model interface and provider implementations.
"""

from typing import Any, ClassVar

from .base import LLMModel, ModelResponse, ProviderAccountError, RasterResponse, TokenUsage


class ModelFactory:
    """Registry and factory for :class:`LLMModel` implementations."""

    _registry: ClassVar[dict[str, type[LLMModel]]] = {}

    @classmethod
    def register(cls, name: str, model_class: type[LLMModel], /) -> None:
        cls._registry[name] = model_class

    @classmethod
    def get(cls, name: str, /) -> type[LLMModel]:
        model_class = cls._registry.get(name)
        if model_class is None:
            raise ValueError(
                f"Unknown model provider: {name!r}. "
                f"Available: {', '.join(cls._registry)}"
            )
        return model_class

    @classmethod
    def create(cls, config: dict[str, Any], /) -> LLMModel:
        provider = config.get("type", "unknown")
        return cls.get(provider)(config)

    @classmethod
    def list_available(cls) -> list[str]:
        return list(cls._registry)


class ProviderRegistry:
    """Registry of provider metadata for the frontend (labels, models, defaults)."""

    _registry: ClassVar[dict[str, dict[str, Any]]] = {}

    @classmethod
    def register(cls, provider_id: str, metadata: dict[str, Any], /) -> None:
        cls._registry[provider_id] = metadata

    @classmethod
    def list_providers(cls) -> list[dict[str, Any]]:
        """Return list of provider metadata dicts, one per registered provider."""
        return [
            {"id": pid, **meta}
            for pid, meta in sorted(cls._registry.items())
        ]


# Import provider modules so they auto-register with the factory and registry.
from . import claude as _claude  # noqa: E402, F401
from . import google as _google  # noqa: E402, F401
from . import litellm as _litellm  # noqa: E402, F401
from . import ollama as _ollama  # noqa: E402, F401
from . import openai as _openai  # noqa: E402, F401
from . import openrouter as _openrouter  # noqa: E402, F401

__all__ = [
    "RasterResponse",
    "LLMModel",
    "ModelFactory",
    "ProviderRegistry",
    "ModelResponse",
    "ProviderAccountError",
    "TokenUsage",
]

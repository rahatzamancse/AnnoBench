"""
AnnoBench Model Adapters

Generic LLM model interface and provider implementations.
"""

from typing import Any, ClassVar

from .base import (
    BatchRequest,
    BatchResultItem,
    BatchStatus,
    ImageResponse,
    LLMModel,
    ModelResponse,
    TokenUsage,
)


class ModelFactory:
    """Registry and factory for :class:`LLMModel` implementations."""

    _registry: ClassVar[dict[str, type[LLMModel]]] = {}

    @classmethod
    def register(cls, name: str, model_class: type[LLMModel], /) -> None:
        cls._registry[name] = model_class

    @classmethod
    def create(cls, config: dict[str, Any], /) -> LLMModel:
        provider = config.get("type", "unknown")
        model_class = cls._registry.get(provider)
        if model_class is None:
            raise ValueError(
                f"Unknown model provider: {provider!r}. "
                f"Available: {', '.join(cls._registry)}"
            )
        return model_class(config)

    @classmethod
    def list_available(cls) -> list[str]:
        return list(cls._registry)


# Import provider modules so they auto-register with the factory.
from . import claude as _claude  # noqa: E402, F401
from . import google as _google  # noqa: E402, F401
from . import ollama as _ollama  # noqa: E402, F401
from . import openai as _openai  # noqa: E402, F401

__all__ = [
    "BatchRequest",
    "BatchResultItem",
    "BatchStatus",
    "ImageResponse",
    "LLMModel",
    "ModelFactory",
    "ModelResponse",
    "TokenUsage",
]

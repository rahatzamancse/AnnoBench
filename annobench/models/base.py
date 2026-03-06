"""
Generic LLM model interface.

Provides the abstract base class that all model adapters implement.
Adapters are pure API wrappers with no domain-specific logic.
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True, slots=True)
class TokenUsage:
    input_tokens: int = 0
    output_tokens: int = 0
    total_tokens: int = 0


@dataclass(frozen=True, slots=True)
class ModelResponse:
    text: str
    raw: Any = None
    usage: TokenUsage | None = None


@dataclass(frozen=True, slots=True)
class ImageResponse:
    image_data: bytes
    raw: Any = None
    usage: TokenUsage | None = None


class LLMModel(ABC):
    """Abstract base class for LLM model adapters.

    Implementations are pure API wrappers: they know how to talk to a
    specific provider (OpenAI, Ollama, Anthropic, ...) but carry no
    knowledge of prompts, tasks, or evaluation.
    """

    @property
    @abstractmethod
    def name(self) -> str:
        """Model identifier (e.g. ``"gpt-4o"``, ``"llama3"``)."""
        ...

    @property
    def supports_vision(self) -> bool:
        """Whether the model accepts image inputs."""
        return False

    @property
    def supports_image_generation(self) -> bool:
        """Whether the model can produce images."""
        return False

    @abstractmethod
    def generate_text(
        self,
        prompt: str,
        /,
        *,
        images: list[str] | None = None,
        system_prompt: str | None = None,
        temperature: float = 0.1,
        max_tokens: int = 1024,
    ) -> ModelResponse:
        """Generate a text completion.

        Args:
            prompt: The user prompt.
            images: Optional list of image file paths (for vision models).
            system_prompt: Optional system-level instruction.
            temperature: Sampling temperature.
            max_tokens: Maximum tokens to generate.
        """
        ...

    def generate_image(
        self,
        prompt: str,
        /,
        *,
        source_image: str | None = None,
        size: str = "1024x1024",
        quality: str = "high",
    ) -> ImageResponse:
        """Generate or edit an image.

        The default implementation raises :class:`NotImplementedError`.
        Override in models that support image generation.

        Args:
            prompt: The generation/editing instruction.
            source_image: Optional path to a source image for editing.
            size: Desired output size (e.g. ``"1024x1024"``).
            quality: Quality level (e.g. ``"high"``).
        """
        raise NotImplementedError(
            f"{type(self).__name__} does not support image generation"
        )

    @abstractmethod
    def is_available(self) -> bool:
        """Return ``True`` if the backing service is reachable."""
        ...

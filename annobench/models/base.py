"""
Generic LLM model interface.

Provides the abstract base class that all model adapters implement.
Adapters are pure API wrappers with no domain-specific logic.
"""

import io
from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from PIL import Image


def opaque_image_bytes(image_path: str | Path) -> bytes:
    """Contents of an image file with transparency flattened onto white.

    Charts are viewed on white, but vision models disagree on how to show
    transparent pixels (Gemini shows them black, hiding dark marks)."""
    data = Path(image_path).read_bytes()
    with Image.open(io.BytesIO(data)) as img:
        if img.mode not in ("RGBA", "LA", "PA") and "transparency" not in img.info:
            return data
        fmt = img.format or "PNG"
        rgba = img.convert("RGBA")
    alpha = rgba.getchannel("A")
    if alpha.getextrema()[0] == 255:
        return data
    flat = Image.new("RGB", rgba.size, "white")
    flat.paste(rgba, mask=alpha)
    buf = io.BytesIO()
    flat.save(buf, format=fmt)
    return buf.getvalue()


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
    truncated: bool = False


class ProviderAccountError(RuntimeError):
    """The provider rejected the request for account reasons (auth, attestation,
    credits). Every further request with the same key fails the same way."""


@dataclass(frozen=True, slots=True)
class RasterResponse:
    raster_data: bytes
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
        """Whether the model accepts raster inputs (vision)."""
        return False

    @property
    def supports_raster_generation(self) -> bool:
        """Whether the model can produce rasters (e.g. PNG)."""
        return False

    @abstractmethod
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
        """Generate a text completion.

        Args:
            prompt: The user prompt.
            raster_paths: Optional paths to raster files (for vision models).
            system_prompt: Optional system-level instruction.
            temperature: Sampling temperature.
            max_tokens: Maximum tokens to generate.
        """
        ...

    def generate_raster(
        self,
        prompt: str,
        /,
        *,
        source_raster_path: str | None = None,
        size: str = "1024x1024",
        quality: str = "high",
    ) -> RasterResponse:
        """Generate or edit a raster (e.g. PNG).

        The default implementation raises :class:`NotImplementedError`.
        Override in models that support raster generation.

        Args:
            prompt: The generation/editing instruction.
            source_raster_path: Optional path to a source raster for editing.
            size: Desired output size (e.g. ``"1024x1024"``).
            quality: Quality level (e.g. ``"high"``).
        """
        raise NotImplementedError(
            f"{type(self).__name__} does not support raster generation"
        )

    @abstractmethod
    def is_available(self) -> bool:
        """Return ``True`` if the backing service is reachable."""
        ...

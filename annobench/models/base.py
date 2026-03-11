"""
Generic LLM model interface.

Provides the abstract base class that all model adapters implement.
Adapters are pure API wrappers with no domain-specific logic.
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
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


@dataclass
class BatchRequest:
    """A single request to include in a provider batch."""
    custom_id: str
    prompt: str
    images: list[str] | None = None
    system_prompt: str | None = None
    temperature: float = 0.1
    max_tokens: int = 1024
    tools: list[dict[str, Any]] | None = None


@dataclass
class BatchStatus:
    """Current status of a submitted batch."""
    batch_id: str
    status: str  # "submitted", "processing", "completed", "failed", "expired"
    total: int = 0
    completed: int = 0
    failed: int = 0


@dataclass
class BatchResultItem:
    """Result for a single request within a completed batch."""
    custom_id: str
    response: ModelResponse | None = None
    image_response: ImageResponse | None = None
    error: str | None = None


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
    def is_available(self) -> bool:
        """Return ``True`` if the backing service is reachable."""
        ...

    @abstractmethod
    def submit_batch(self, requests: list[BatchRequest]) -> str:
        """Submit a batch of requests for asynchronous processing.

        Returns a provider-specific batch identifier.
        """
        ...

    @abstractmethod
    def get_batch_status(self, batch_id: str) -> BatchStatus:
        """Poll the provider for the current status of a batch."""
        ...

    @abstractmethod
    def get_batch_results(self, batch_id: str) -> list[BatchResultItem]:
        """Retrieve results for completed requests in a batch.

        May be called before the batch is fully complete; returns only
        the results available so far.
        """
        ...

    @abstractmethod
    def cancel_batch(self, batch_id: str) -> None:
        """Cancel an in-progress batch."""
        ...

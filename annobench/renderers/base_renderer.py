"""
Base Renderer Module

Defines the abstract interface that all chart renderers must implement.
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import List, Optional
import base64


class RendererError(Exception):
    """Exception raised when rendering fails."""
    pass


@dataclass
class RendererResult:
    """Result of a rendering operation."""
    success: bool
    raster_data: Optional[bytes] = None  # PNG bytes
    raster_base64: Optional[str] = None  # Base64 encoded PNG
    error: Optional[str] = None
    logs: Optional[str] = None  # Stdout/stderr from the rendering process

    @classmethod
    def from_png_bytes(cls, png_bytes: bytes, logs: str = "") -> "RendererResult":
        """Create a successful result from PNG bytes."""
        return cls(
            success=True,
            raster_data=png_bytes,
            raster_base64=base64.b64encode(png_bytes).decode("utf-8"),
            logs=logs,
        )

    @classmethod
    def from_error(cls, error: str, logs: str = "") -> "RendererResult":
        """Create a failed result from an error message."""
        return cls(
            success=False,
            error=error,
            logs=logs,
        )


class BaseRenderer(ABC):
    """
    Abstract base class for chart renderers.

    To create a new renderer:
    1. Subclass this class
    2. Implement all abstract methods and properties
    3. Register with @RendererFactory.register("format_name")

    Example implementation:
        @RendererFactory.register("matplotlib")
        class MatplotlibRenderer(BaseRenderer):
            @property
            def name(self) -> str:
                return "Matplotlib Renderer"

            @property
            def description(self) -> str:
                return "Renders Python matplotlib code to PNG"

            @property
            def file_extensions(self) -> List[str]:
                return [".py"]

            def is_available(self) -> bool:
                try:
                    import matplotlib
                    return True
                except ImportError:
                    return False

            async def render(self, code: str, **kwargs) -> RendererResult:
                # Implementation here
                ...
    """

    @property
    @abstractmethod
    def name(self) -> str:
        """Human-readable name of the renderer."""
        pass

    @property
    @abstractmethod
    def description(self) -> str:
        """Description of what this renderer does."""
        pass

    @property
    def file_extensions(self) -> List[str]:
        """File extensions this renderer handles (e.g., ['.R', '.r'])."""
        return []

    @property
    def timeout_seconds(self) -> int:
        """Maximum time allowed for rendering (in seconds)."""
        return 30

    @abstractmethod
    def is_available(self) -> bool:
        """
        Check if this renderer can be used.

        This should verify that all required dependencies are installed
        (e.g., R is installed for ggplot2 renderer).

        Returns:
            True if the renderer is ready to use, False otherwise.
        """
        pass

    @abstractmethod
    async def render(self, code: str, **kwargs) -> RendererResult:
        """
        Render code to a PNG raster.

        Args:
            code: The source code to render.
            **kwargs: Additional renderer-specific options.

        Returns:
            RendererResult containing the PNG raster or error information.
        """
        pass

    def validate_code(self, code: str) -> Optional[str]:
        """
        Validate code before rendering.

        Override this method to add format-specific validation.

        Args:
            code: The source code to validate.

        Returns:
            None if valid, error message string if invalid.
        """
        if not code or not code.strip():
            return "Code cannot be empty"
        return None

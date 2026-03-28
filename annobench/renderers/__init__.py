"""
Chart Renderers Module

A plugin-based system for rendering chart code into rasters (PNG).
Each renderer handles a specific format (ggplot2, matplotlib, etc.)
and converts code into PNG files.

To add a new renderer:
1. Create a new file in this directory (e.g., matplotlib_renderer.py)
2. Subclass BaseRenderer and implement the required methods
3. Use the @RendererFactory.register("format_name") decorator

Example:
    from annobench.renderers import RendererFactory, BaseRenderer

    @RendererFactory.register("matplotlib")
    class MatplotlibRenderer(BaseRenderer):
        @property
        def name(self) -> str:
            return "matplotlib"

        @property
        def description(self) -> str:
            return "Renders Python matplotlib code"

        def is_available(self) -> bool:
            # Check if matplotlib is installed
            ...

        async def render(self, code: str) -> bytes:
            # Execute code and return PNG bytes
            ...
"""

import threading
from typing import Dict, List, Optional, Type
from .base_renderer import BaseRenderer, RendererResult, RendererError


class RendererFactory:
    """Factory for creating and managing chart renderers."""

    _renderers: Dict[str, Type[BaseRenderer]] = {}
    _instances: Dict[str, BaseRenderer] = {}
    _lock = threading.Lock()

    @classmethod
    def register(cls, format_name: str):
        """
        Decorator to register a renderer class.

        Usage:
            @RendererFactory.register("ggplot2")
            class GGPlot2Renderer(BaseRenderer):
                ...
        """
        def decorator(renderer_class: Type[BaseRenderer]):
            cls._renderers[format_name] = renderer_class
            return renderer_class
        return decorator

    @classmethod
    def get_renderer(cls, format_name: str) -> BaseRenderer:
        """Get or create a renderer instance for the given format."""
        with cls._lock:
            if format_name not in cls._instances:
                if format_name not in cls._renderers:
                    raise RendererError(f"Unknown renderer format: {format_name}")
                cls._instances[format_name] = cls._renderers[format_name]()
            return cls._instances[format_name]

    @classmethod
    def list_available(cls) -> List[Dict[str, any]]:
        """List all registered renderers with their availability status."""
        result = []
        for format_name, renderer_class in cls._renderers.items():
            try:
                renderer = cls.get_renderer(format_name)
                result.append({
                    "format": format_name,
                    "name": renderer.name,
                    "description": renderer.description,
                    "available": renderer.is_available(),
                    "file_extensions": renderer.file_extensions,
                })
            except Exception as e:
                result.append({
                    "format": format_name,
                    "name": format_name,
                    "description": "Failed to initialize",
                    "available": False,
                    "error": str(e),
                })
        return result

    @classmethod
    def is_available(cls, format_name: str) -> bool:
        """Check if a renderer is available."""
        try:
            renderer = cls.get_renderer(format_name)
            return renderer.is_available()
        except RendererError:
            return False


# Export public API
__all__ = [
    "BaseRenderer",
    "RendererFactory",
    "RendererResult",
    "RendererError",
]

# Auto-import all renderer modules to trigger registration
# Add new renderers here as they are created
from . import ggplot2_renderer  # noqa: F401, E402
from . import svg_renderer  # noqa: F401, E402
from . import vegalite_renderer  # noqa: F401, E402
from . import vega_renderer  # noqa: F401, E402
from . import d3_renderer  # noqa: F401, E402

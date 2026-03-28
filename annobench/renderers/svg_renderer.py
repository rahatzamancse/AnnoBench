"""
SVG Renderer

Renders SVG content to PNG rasters using cairosvg.

Requirements:
- cairosvg must be installed (pip install cairosvg)
- cairo library must be available on the system
"""

import tempfile
from typing import List, Optional

from . import RendererFactory
from .base_renderer import BaseRenderer, RendererResult


@RendererFactory.register("svg")
class SVGRenderer(BaseRenderer):
    """Renderer for SVG content."""

    def __init__(self):
        self._cairosvg_available: Optional[bool] = None

    def _check_cairosvg(self) -> bool:
        """Check if cairosvg is available."""
        if self._cairosvg_available is None:
            try:
                import cairosvg  # noqa: F401
                self._cairosvg_available = True
            except ImportError:
                self._cairosvg_available = False
        return self._cairosvg_available

    @property
    def name(self) -> str:
        return "SVG Renderer"

    @property
    def description(self) -> str:
        return "Renders SVG content to PNG using cairosvg"

    @property
    def file_extensions(self) -> List[str]:
        return [".svg"]

    @property
    def timeout_seconds(self) -> int:
        return 30

    def is_available(self) -> bool:
        """Check if cairosvg is available."""
        return self._check_cairosvg()

    async def render(
        self,
        code: str,
        width: Optional[int] = None,
        height: Optional[int] = None,
        **kwargs
    ) -> RendererResult:
        """
        Render SVG content to PNG.

        Args:
            code: SVG content as string.
            width: Optional output width in pixels.
            height: Optional output height in pixels.

        Returns:
            RendererResult with PNG data or error.
        """
        # Validate
        validation_error = self.validate_code(code)
        if validation_error:
            return RendererResult.from_error(validation_error)

        if not self.is_available():
            return RendererResult.from_error(
                "cairosvg is not installed. Install with: pip install cairosvg"
            )

        try:
            import cairosvg

            # Convert SVG to PNG bytes
            png_bytes = cairosvg.svg2png(
                bytestring=code.encode("utf-8"),
                output_width=width,
                output_height=height,
            )

            if not png_bytes:
                return RendererResult.from_error("SVG rendering produced empty output")

            return RendererResult.from_png_bytes(png_bytes, logs="SVG rendered successfully")

        except Exception as e:
            return RendererResult.from_error(f"SVG rendering failed: {str(e)}")

    def validate_code(self, code: str) -> Optional[str]:
        """Validate SVG content."""
        base_error = super().validate_code(code)
        if base_error:
            return base_error

        # Check for basic SVG structure
        if "<svg" not in code.lower():
            return "Content does not appear to be valid SVG (missing <svg> tag)"

        return None

"""
SVG Renderer

Renders SVG content to PNG rasters using cairosvg.

Requirements:
- cairosvg must be installed (pip install cairosvg)
- cairo library must be available on the system
"""

import re
import tempfile
from typing import List, Optional

from . import RendererFactory
from .base_renderer import BaseRenderer, RendererResult


_ROOT_SVG_STYLE_RE = re.compile(r"(<svg\b[^>]*?\bstyle\s*=\s*)([\"'])(.*?)\2", re.IGNORECASE | re.DOTALL)
_RELATIVE_SIZE_RE = re.compile(r"(?:^|;)\s*(?:max-|min-)?(?:width|height)\s*:\s*(?:auto|intrinsic|(?:min-|max-|fit-)content|[\d.]+%)\s*(?=;|$)", re.IGNORECASE)


def _strip_relative_root_size(code: str) -> str:
    """Drop ``auto``/keyword/percentage sizes from the root ``<svg>`` inline style.

    cairosvg lets them override the width/height attributes and then draws
    nothing (``height: auto`` resolves to 0), while browsers fall back to the
    attributes. Observable/D3 output always sets ``max-width: 100%; height: auto``.
    """
    match = _ROOT_SVG_STYLE_RE.search(code)
    if not match:
        return code
    style = _RELATIVE_SIZE_RE.sub("", match.group(3)).strip("; ")
    return code[: match.start(3)] + style + code[match.end(3) :]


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

            png_bytes = cairosvg.svg2png(
                bytestring=_strip_relative_root_size(code).encode("utf-8"),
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

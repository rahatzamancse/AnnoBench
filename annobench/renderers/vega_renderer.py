"""
Vega Renderer

Renders Vega specifications to PNG rasters using vl-convert-python.

Requirements:
- vl-convert-python must be installed (pip install vl-convert-python)
"""

import json
from typing import List, Optional

from . import RendererFactory
from .base_renderer import BaseRenderer, RendererResult


@RendererFactory.register("vega")
class VegaRenderer(BaseRenderer):
    """Renderer for Vega specifications."""

    def __init__(self):
        self._vlc_available: Optional[bool] = None

    def _check_vlc(self) -> bool:
        """Check if vl-convert-python is available."""
        if self._vlc_available is None:
            try:
                import vl_convert as vlc  # noqa: F401
                self._vlc_available = True
            except ImportError:
                self._vlc_available = False
        return self._vlc_available

    @property
    def name(self) -> str:
        return "Vega Renderer"

    @property
    def description(self) -> str:
        return "Renders Vega specifications to PNG using vl-convert-python"

    @property
    def file_extensions(self) -> List[str]:
        return [".vg.json", ".vega.json"]

    @property
    def timeout_seconds(self) -> int:
        return 60  # Some complex charts may take time

    def is_available(self) -> bool:
        """Check if vl-convert-python is available."""
        return self._check_vlc()

    async def render(
        self,
        code: str,
        width: Optional[int] = None,
        height: Optional[int] = None,
        scale: float = 2.0,
        **kwargs
    ) -> RendererResult:
        """
        Render Vega specification to PNG.

        Args:
            code: Vega specification as JSON string.
            width: Optional output width (overrides spec width).
            height: Optional output height (overrides spec height).
            scale: Scale factor for output resolution (default 2.0 for retina).

        Returns:
            RendererResult with PNG data or error.
        """
        # Validate
        validation_error = self.validate_code(code)
        if validation_error:
            return RendererResult.from_error(validation_error)

        if not self.is_available():
            return RendererResult.from_error(
                "vl-convert-python is not installed. Install with: pip install vl-convert-python"
            )

        try:
            import vl_convert as vlc

            # Parse the spec to potentially modify dimensions
            try:
                spec = json.loads(code)
            except json.JSONDecodeError as e:
                return RendererResult.from_error(f"Invalid JSON in Vega spec: {e}")

            # Override dimensions if provided
            if width is not None:
                spec["width"] = width
            if height is not None:
                spec["height"] = height

            # Convert back to JSON string
            spec_str = json.dumps(spec)

            # Render to PNG using vega_to_png
            png_bytes = vlc.vega_to_png(
                vg_spec=spec_str,
                scale=scale,
            )

            if not png_bytes:
                return RendererResult.from_error("Vega rendering produced empty output")

            return RendererResult.from_png_bytes(
                png_bytes, 
                logs="Vega spec rendered successfully"
            )

        except Exception as e:
            return RendererResult.from_error(f"Vega rendering failed: {str(e)}")

    def validate_code(self, code: str) -> Optional[str]:
        """Validate Vega specification."""
        base_error = super().validate_code(code)
        if base_error:
            return base_error

        # Check for basic JSON structure
        try:
            spec = json.loads(code)
            if not isinstance(spec, dict):
                return "Vega spec must be a JSON object"
            
            # Check for common Vega markers
            # A valid Vega spec should have at least some of these
            vega_markers = ["$schema", "marks", "signals", "scales", "axes", "data"]
            has_marker = any(marker in spec for marker in vega_markers)
            
            if not has_marker:
                return "Content does not appear to be a valid Vega specification"
                
        except json.JSONDecodeError:
            return "Invalid JSON in Vega specification"

        return None

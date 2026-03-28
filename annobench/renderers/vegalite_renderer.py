"""
Vega-Lite Renderer

Renders Vega-Lite specifications to PNG rasters using vl-convert-python.

Requirements:
- vl-convert-python must be installed (pip install vl-convert-python)
"""

import json
from typing import List, Optional

from . import RendererFactory
from .base_renderer import BaseRenderer, RendererResult


@RendererFactory.register("vegalite")
class VegaLiteRenderer(BaseRenderer):
    """Renderer for Vega-Lite specifications."""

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
        return "Vega-Lite Renderer"

    @property
    def description(self) -> str:
        return "Renders Vega-Lite specifications to PNG using vl-convert-python"

    @property
    def file_extensions(self) -> List[str]:
        return [".vl.json", ".vegalite.json"]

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
        Render Vega-Lite specification to PNG.

        Args:
            code: Vega-Lite specification as JSON string.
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
                return RendererResult.from_error(f"Invalid JSON in Vega-Lite spec: {e}")

            # Override dimensions if provided
            if width is not None:
                spec["width"] = width
            if height is not None:
                spec["height"] = height

            # Convert back to JSON string
            spec_str = json.dumps(spec)

            # Render to PNG
            png_bytes = vlc.vegalite_to_png(
                vl_spec=spec_str,
                scale=scale,
            )

            if not png_bytes:
                return RendererResult.from_error("Vega-Lite rendering produced empty output")

            return RendererResult.from_png_bytes(
                png_bytes, 
                logs="Vega-Lite spec rendered successfully"
            )

        except Exception as e:
            return RendererResult.from_error(f"Vega-Lite rendering failed: {str(e)}")

    def validate_code(self, code: str) -> Optional[str]:
        """Validate Vega-Lite specification."""
        base_error = super().validate_code(code)
        if base_error:
            return base_error

        # Check for basic JSON structure
        try:
            spec = json.loads(code)
            if not isinstance(spec, dict):
                return "Vega-Lite spec must be a JSON object"
            
            # Check for common Vega-Lite markers
            # A valid spec should have at least some of these
            vl_markers = ["$schema", "mark", "encoding", "layer", "hconcat", "vconcat", "concat", "spec", "repeat"]
            has_marker = any(marker in spec for marker in vl_markers)
            
            if not has_marker and "data" not in spec:
                return "Content does not appear to be a valid Vega-Lite specification"
                
        except json.JSONDecodeError:
            return "Invalid JSON in Vega-Lite specification"

        return None

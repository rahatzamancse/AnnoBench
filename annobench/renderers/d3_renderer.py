"""
D3 Renderer

Renders D3.js code to PNG images using Playwright headless browser.

Requirements:
- playwright must be installed (pip install playwright)
- Chromium browser must be installed (playwright install chromium)
"""

import asyncio
import os
import tempfile
import threading
from typing import List, Optional

import requests

from . import RendererFactory
from .base_renderer import BaseRenderer, RendererResult

D3_V7_URL = "https://d3js.org/d3.v7.min.js"
_d3_library_cache: Optional[str] = None
_d3_library_lock = threading.Lock()


def _fetch_d3_library() -> str:
    """Fetch D3 v7 library (cached per process). Inlining avoids file:// CDN load failures."""
    global _d3_library_cache
    with _d3_library_lock:
        if _d3_library_cache is not None:
            return _d3_library_cache
        resp = requests.get(D3_V7_URL, timeout=30)
        resp.raise_for_status()
        _d3_library_cache = resp.text
        return _d3_library_cache


@RendererFactory.register("d3")
class D3Renderer(BaseRenderer):
    """Renderer for D3.js code."""

    def __init__(self):
        self._playwright_available: Optional[bool] = None

    def _check_playwright(self) -> bool:
        """Check if playwright is available."""
        if self._playwright_available is None:
            try:
                from playwright.async_api import async_playwright  # noqa: F401
                self._playwright_available = True
            except ImportError:
                self._playwright_available = False
        return self._playwright_available

    @property
    def name(self) -> str:
        return "D3.js Renderer"

    @property
    def description(self) -> str:
        return "Renders D3.js code to PNG using Playwright headless browser"

    @property
    def file_extensions(self) -> List[str]:
        return [".d3.js", ".js"]

    @property
    def timeout_seconds(self) -> int:
        return 60  # Browser rendering can be slow

    def is_available(self) -> bool:
        """Check if playwright is available."""
        return self._check_playwright()

    async def render(
        self,
        code: str,
        width: int = 800,
        height: int = 600,
        **kwargs
    ) -> RendererResult:
        """
        Render D3.js code to PNG.

        Args:
            code: D3.js JavaScript code.
            width: Output width in pixels.
            height: Output height in pixels.

        Returns:
            RendererResult with PNG data or error.
        """
        # Validate
        validation_error = self.validate_code(code)
        if validation_error:
            return RendererResult.from_error(validation_error)

        if not self.is_available():
            return RendererResult.from_error(
                "playwright is not installed. Install with: pip install playwright && playwright install chromium"
            )

        try:
            from playwright.async_api import async_playwright

            # Inline D3 so it works when loading from file:// (CDN is often blocked)
            d3_source = await asyncio.to_thread(_fetch_d3_library)
            html_content = self._create_html_page(code, width, height, d3_source=d3_source)

            # Create temp file for HTML
            with tempfile.NamedTemporaryFile(
                mode='w', 
                suffix='.html', 
                delete=False,
                encoding='utf-8'
            ) as f:
                f.write(html_content)
                html_path = f.name

            try:
                async with async_playwright() as p:
                    # Launch browser
                    browser = await p.chromium.launch(headless=True)
                    
                    # Use a large viewport so D3 charts are never clipped.
                    # D3 code defines its own SVG dimensions which can be
                    # much larger than the requested width/height.
                    large_viewport = max(width, 4000)
                    context = await browser.new_context(
                        viewport={"width": large_viewport, "height": large_viewport},
                        device_scale_factor=2,  # For retina quality
                    )
                    
                    page = await context.new_page()
                    
                    # Load the HTML page
                    await page.goto(f"file://{html_path}", wait_until="networkidle")
                    
                    # Wait for D3 to finish rendering
                    # Give it some time for animations/transitions
                    await page.wait_for_timeout(1000)
                    
                    # Try to find the SVG - D3 code typically appends directly to body
                    chart_element = await page.query_selector("body > svg")
                    if not chart_element:
                        chart_element = await page.query_selector("svg")
                    
                    if chart_element:
                        # Screenshot just the chart element at its full rendered size
                        png_bytes = await chart_element.screenshot(type="png")
                    else:
                        # Fallback: screenshot the full body content
                        body = await page.query_selector("body")
                        if body:
                            png_bytes = await body.screenshot(type="png")
                        else:
                            png_bytes = await page.screenshot(
                                type="png",
                                full_page=True,
                            )
                    
                    await browser.close()

                if not png_bytes:
                    return RendererResult.from_error("D3 rendering produced empty output")

                return RendererResult.from_png_bytes(
                    png_bytes,
                    logs="D3 code rendered successfully"
                )

            finally:
                # Clean up temp file
                try:
                    os.unlink(html_path)
                except Exception:
                    pass

        except Exception as e:
            error_msg = str(e)
            if "Executable doesn't exist" in error_msg:
                return RendererResult.from_error(
                    "Chromium browser not installed. Run: playwright install chromium"
                )
            return RendererResult.from_error(f"D3 rendering failed: {error_msg}")

    def _create_html_page(self, code: str, width: int, height: int, d3_source: Optional[str] = None) -> str:
        """Create an HTML page that renders the D3 code. If d3_source is provided, D3 is inlined (required for file://)."""
        escaped_code = code.replace("</script>", "<\\/script>")
        if d3_source:
            escaped_d3 = d3_source.replace("</script>", "<\\/script>")
            d3_tag = f"<script>{escaped_d3}</script>"
        else:
            d3_tag = '<script src="https://d3js.org/d3.v7.min.js"></script>'
        return f'''<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        * {{ margin: 0; padding: 0; box-sizing: border-box; }}
        body {{ 
            background: white;
            display: inline-block;
        }}
        svg {{
            display: block;
        }}
    </style>
    {d3_tag}
</head>
<body>
    <script>
        try {{
            {escaped_code}
        }} catch (e) {{
            console.error("D3 rendering error:", e);
            document.body.innerHTML = '<div style="color: #f87171; padding: 20px; font-family: monospace;">Error: ' + e.message + '</div>';
        }}
    </script>
</body>
</html>'''

    def validate_code(self, code: str) -> Optional[str]:
        """Validate D3.js code."""
        base_error = super().validate_code(code)
        if base_error:
            return base_error

        # Check for potentially dangerous operations
        dangerous_patterns = [
            "eval(",
            "Function(",
            "document.cookie",
            "localStorage",
            "sessionStorage",
            "XMLHttpRequest",
            "fetch(",
            "window.open",
            "document.write",
        ]

        code_lower = code.lower()
        for pattern in dangerous_patterns:
            if pattern.lower() in code_lower:
                # Allow fetch for D3 data loading but warn
                if pattern == "fetch(":
                    continue  # D3 often uses fetch for data
                return f"Code contains potentially unsafe operation: {pattern}"

        # Basic check for D3-like code
        d3_markers = ["d3.", "svg.", ".append(", ".attr(", ".select(", ".data("]
        has_d3 = any(marker in code for marker in d3_markers)
        
        if not has_d3:
            # It might still be valid JS that creates a chart
            # Just warn but don't block
            pass

        return None

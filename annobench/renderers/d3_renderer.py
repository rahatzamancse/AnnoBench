"""
D3 Renderer

Renders D3.js code to PNG rasters using Playwright headless browser.

Requirements:
- playwright must be installed (pip install playwright)
- Chromium browser must be installed (playwright install chromium)
"""

import asyncio
import functools
import http.server
import os
import socketserver
import tempfile
import threading
from pathlib import Path
from typing import List, Optional

import requests

from . import RendererFactory
from .base_renderer import BaseRenderer, RendererResult


class _QuietHTTPHandler(http.server.SimpleHTTPRequestHandler):
    """HTTP handler that suppresses all request logging."""
    def log_message(self, format, *args):
        pass


D3_V7_URL = "https://d3js.org/d3.v7.min.js"
TOPOJSON_URL = "https://cdn.jsdelivr.net/npm/topojson-client@3"
_d3_library_cache: Optional[str] = None
_topojson_library_cache: Optional[str] = None
_library_lock = threading.Lock()


def _fetch_d3_library() -> str:
    """Fetch D3 v7 library (cached per process). Inlining avoids file:// CDN load failures."""
    global _d3_library_cache
    with _library_lock:
        if _d3_library_cache is not None:
            return _d3_library_cache
        resp = requests.get(D3_V7_URL, timeout=30)
        resp.raise_for_status()
        _d3_library_cache = resp.text
        return _d3_library_cache


def _fetch_topojson_library() -> str:
    """Fetch topojson-client library (cached per process)."""
    global _topojson_library_cache
    with _library_lock:
        if _topojson_library_cache is not None:
            return _topojson_library_cache
        resp = requests.get(TOPOJSON_URL, timeout=30)
        resp.raise_for_status()
        _topojson_library_cache = resp.text
        return _topojson_library_cache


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
        *,
        base_dir: Path | str | None = None,
        **kwargs
    ) -> RendererResult:
        """
        Render D3.js code to PNG.

        Args:
            code: D3.js JavaScript code.
            width: Output width in pixels.
            height: Output height in pixels.
            base_dir: Directory to write the temp HTML into so that relative
                      data paths (e.g. ``data/cars.json``) resolve correctly.
                      When provided, a temporary HTTP server serves the directory
                      so that ``fetch()`` / ``d3.json()`` etc. work.
                      Falls back to the system temp directory when *None*.

        Returns:
            RendererResult with PNG data or error.
        """
        validation_error = self.validate_code(code)
        if validation_error:
            return RendererResult.from_error(validation_error)

        if not self.is_available():
            return RendererResult.from_error(
                "playwright is not installed. Install with: pip install playwright && playwright install chromium"
            )

        try:
            from playwright.async_api import async_playwright

            d3_source = await asyncio.to_thread(_fetch_d3_library)
            topojson_source = None
            if "topojson." in code:
                topojson_source = await asyncio.to_thread(_fetch_topojson_library)
            html_content = self._create_html_page(code, width, height, d3_source=d3_source, topojson_source=topojson_source)

            # Write temp HTML in base_dir when provided so relative data
            # paths in the D3 code resolve against the chart's directory.
            temp_dir: str | None = None
            if base_dir is not None:
                bd = Path(base_dir)
                if bd.is_dir():
                    temp_dir = str(bd)

            with tempfile.NamedTemporaryFile(
                mode='w', 
                suffix='.html', 
                delete=False,
                encoding='utf-8',
                dir=temp_dir,
            ) as f:
                f.write(html_content)
                html_path = f.name

            # Chromium's Fetch API does not support file:// URLs, so when
            # serving from a chart directory we spin up a temporary HTTP
            # server so that relative data paths (d3.json, d3.csv, …) work.
            use_http = temp_dir is not None
            httpd = None
            http_thread = None

            try:
                if use_http:
                    handler_cls = functools.partial(
                        _QuietHTTPHandler, directory=temp_dir,
                    )
                    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler_cls)
                    port = httpd.server_address[1]
                    http_thread = threading.Thread(target=httpd.serve_forever, daemon=True)
                    http_thread.start()
                    page_url = f"http://127.0.0.1:{port}/{os.path.basename(html_path)}"
                else:
                    page_url = f"file://{html_path}"

                async with async_playwright() as p:
                    browser = await p.chromium.launch(headless=True)
                    
                    # Use a large viewport so D3 charts are never clipped.
                    large_viewport = max(width, 4000)
                    context = await browser.new_context(
                        viewport={"width": large_viewport, "height": large_viewport},
                        device_scale_factor=2,  # For retina quality
                    )
                    
                    page = await context.new_page()

                    page_js_errors: list[str] = []

                    def _on_page_error(exc: BaseException) -> None:
                        page_js_errors.append(str(exc))

                    page.on("pageerror", _on_page_error)

                    await page.goto(page_url, wait_until="networkidle")

                    # Wait for D3 to finish rendering
                    await page.wait_for_timeout(1000)

                    d3_err = await page.evaluate(
                        "() => window.__llmchartbenchD3Error"
                    )
                    render_err: str | None = None
                    if d3_err:
                        render_err = str(d3_err)
                    elif page_js_errors:
                        render_err = page_js_errors[0]
                    if render_err:
                        await browser.close()
                        return RendererResult.from_error(
                            f"Rendering error: {render_err}"
                        )

                    # Try to find the SVG - D3 code typically appends directly to body
                    chart_element = await page.query_selector("body > svg")
                    if not chart_element:
                        chart_element = await page.query_selector("svg")
                    
                    if chart_element:
                        png_bytes = await chart_element.screenshot(type="png")
                    else:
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
                if httpd is not None:
                    httpd.shutdown()
                if http_thread is not None:
                    http_thread.join(timeout=5)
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

    def _create_html_page(self, code: str, width: int, height: int, d3_source: Optional[str] = None, topojson_source: Optional[str] = None) -> str:
        """Create an HTML page that renders the D3 code. If d3_source is provided, D3 is inlined (required for file://)."""
        escaped_code = code.replace("</script>", "<\\/script>")
        if d3_source:
            escaped_d3 = d3_source.replace("</script>", "<\\/script>")
            d3_tag = f"<script>{escaped_d3}</script>"
        else:
            d3_tag = '<script src="https://d3js.org/d3.v7.min.js"></script>'
        topojson_tag = ""
        if topojson_source:
            escaped_topo = topojson_source.replace("</script>", "<\\/script>")
            topojson_tag = f"<script>{escaped_topo}</script>"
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
    {topojson_tag}
</head>
<body>
    <script>
        window.__llmchartbenchD3Error = null;
        function __llmchartbenchSetD3Error(msg) {{
            if (msg == null || msg === "") return;
            if (window.__llmchartbenchD3Error == null)
                window.__llmchartbenchD3Error = String(msg);
        }}
        window.addEventListener("unhandledrejection", function (ev) {{
            var r = ev.reason;
            var m = (r && r.message) ? r.message : String(r);
            __llmchartbenchSetD3Error(m);
        }});
        try {{
            {escaped_code}
        }} catch (e) {{
            console.error("D3 rendering error:", e);
            var msg = (e && e.message) ? e.message : String(e);
            __llmchartbenchSetD3Error(msg);
            document.body.innerHTML = '<div data-llmchartbench-d3-error="1" style="color: #f87171; padding: 20px; font-family: monospace;">Error: ' + msg + '</div>';
        }}
    </script>
</body>
</html>'''

    def validate_code(self, code: str) -> Optional[str]:
        """Validate D3.js code."""
        return super().validate_code(code)

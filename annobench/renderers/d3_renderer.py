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
import re
import socketserver
import threading
from pathlib import Path
from typing import List, Optional

import requests

from . import RendererFactory
from .base_renderer import BaseRenderer, RendererResult


PAGE_NAME = "__annobench_render__.html"

_ES_MODULE_RE = re.compile(r"^\s*(import\s[^;]*\bfrom\s|import\s*[\"']|export\s)", re.MULTILINE)

# Bounding box (document coordinates) of the largest top-level <svg>, <canvas> or
# <img>, or null when nothing visible was drawn. A viewBox-only <svg> collapses to
# zero width inside the shrink-to-fit body, so it is first sized from its viewBox.
# Clipping a page screenshot avoids element screenshots, which wait forever when
# the first <svg> in the document is hidden or zero-sized.
_CONTENT_BOX_JS = """() => {
    const topLevel = (el) => !(el.parentElement && el.parentElement.closest("svg"));
    for (const el of document.querySelectorAll("svg")) {
        const vb = el.viewBox && el.viewBox.baseVal;
        const r = el.getBoundingClientRect();
        if (topLevel(el) && vb && vb.width > 0 && vb.height > 0 && (r.width === 0 || r.height === 0)) {
            el.setAttribute("width", vb.width);
            el.setAttribute("height", vb.height);
            el.style.maxWidth = "none";
        }
    }
    let best = null;
    for (const el of document.querySelectorAll("svg, canvas, img")) {
        if (!topLevel(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.width * r.height > (best ? best.width * best.height : 0)) best = r;
    }
    if (!best) return null;
    return {x: best.left + window.scrollX, y: best.top + window.scrollY, width: best.width, height: best.height};
}"""


def _serve_layout(base_dir: Path | str | None, data_root: Path | str | None) -> tuple[str | None, str]:
    """Directory to serve and the URL path of the render page inside it.

    The page is placed at ``base_dir``'s position below ``data_root`` so that
    relative fetches such as ``../../data/cars.json`` resolve the way they do
    when the chart's own HTML page is opened from the dataset.
    """
    if base_dir is None or not Path(base_dir).is_dir():
        return None, f"/{PAGE_NAME}"
    base = Path(base_dir).resolve()
    root = Path(data_root).resolve() if data_root is not None else base
    if not base.is_relative_to(root):
        root = base
    rel = "/".join(base.relative_to(root).parts)
    return str(root), f"/{rel}/{PAGE_NAME}" if rel else f"/{PAGE_NAME}"


class _RenderHTTPHandler(http.server.SimpleHTTPRequestHandler):
    """Serves the in-memory render page at ``page_path`` and, when enabled,
    static files from ``directory``. Request logging is suppressed."""

    def __init__(self, *args, page_html: bytes, page_path: str, serve_files: bool, **kwargs):
        self._page_html = page_html
        self._page_path = page_path
        self._serve_files = serve_files
        super().__init__(*args, **kwargs)

    def do_GET(self):
        if self.path.split("?", 1)[0] == self._page_path:
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(self._page_html)))
            self.end_headers()
            self.wfile.write(self._page_html)
        elif self._serve_files:
            super().do_GET()
        else:
            self.send_error(404)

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
        data_root: Path | str | None = None,
        **kwargs
    ) -> RendererResult:
        """
        Render D3.js code to PNG.

        Args:
            code: D3.js JavaScript code.
            width: Output width in pixels.
            height: Output height in pixels.
            base_dir: Directory the page behaves as if it lives in, so that
                      relative data paths (e.g. ``data/cars.json``) used by
                      ``fetch()`` / ``d3.json()`` etc. resolve. Nothing is
                      written to it.
            data_root: Directory served over HTTP (defaults to base_dir).
                       Must contain base_dir; lets paths such as
                       ``../../data/cars.json`` reach shared dataset files.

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

            # The page is served from memory so nothing is written to the
            # (possibly read-only) dataset; data files are served over HTTP
            # because Chromium's Fetch API does not support file:// URLs.
            data_dir, page_path = _serve_layout(base_dir, data_root)

            handler_cls = functools.partial(
                _RenderHTTPHandler,
                page_html=html_content.encode("utf-8"),
                page_path=page_path,
                serve_files=data_dir is not None,
                directory=data_dir,
            )
            httpd = socketserver.TCPServer(("127.0.0.1", 0), handler_cls)
            port = httpd.server_address[1]
            http_thread = threading.Thread(target=httpd.serve_forever, daemon=True)
            http_thread.start()
            page_url = f"http://127.0.0.1:{port}{page_path}"

            try:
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
                    console_errors: list[str] = []

                    def _on_page_error(exc: BaseException) -> None:
                        page_js_errors.append(str(exc))

                    def _on_console(message) -> None:
                        if message.type == "error":
                            console_errors.append(message.text)

                    page.on("pageerror", _on_page_error)
                    page.on("console", _on_console)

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

                    clip = await page.evaluate(_CONTENT_BOX_JS)
                    if clip is None:
                        await browser.close()
                        detail = "; ".join(console_errors[:3])
                        return RendererResult.from_error(
                            "Rendering error: D3 code produced no visible output"
                            + (f" (console: {detail})" if detail else "")
                        )
                    png_bytes = await page.screenshot(type="png", full_page=True, clip=clip)

                    await browser.close()

                if not png_bytes:
                    return RendererResult.from_error("D3 rendering produced empty output")

                return RendererResult.from_png_bytes(
                    png_bytes,
                    logs="D3 code rendered successfully"
                )

            finally:
                httpd.shutdown()
                httpd.server_close()
                http_thread.join(timeout=5)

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
        if _ES_MODULE_RE.search(code):
            code_tag = (
                '<script type="module" onerror="__llmchartbenchSetD3Error(\'Failed to load ES module imports\')">\n'
                f"{escaped_code}\n</script>"
            )
        else:
            code_tag = f'''<script>
        try {{
            {escaped_code}
        }} catch (e) {{
            console.error("D3 rendering error:", e);
            var msg = (e && e.message) ? e.message : String(e);
            __llmchartbenchSetD3Error(msg);
            document.body.innerHTML = '<div data-llmchartbench-d3-error="1" style="color: #f87171; padding: 20px; font-family: monospace;">Error: ' + msg + '</div>';
        }}
    </script>'''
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
    </script>
    {code_tag}
</body>
</html>'''

    def validate_code(self, code: str) -> Optional[str]:
        """Validate D3.js code."""
        return super().validate_code(code)

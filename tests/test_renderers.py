"""
Tests for renderer input handling.
"""

import asyncio
import io

import pytest
from PIL import Image

from annobench.renderers import RendererFactory
from annobench.renderers.d3_renderer import _ES_MODULE_RE
from annobench.renderers.svg_renderer import _strip_relative_root_size


@pytest.mark.parametrize(
    "svg, expected",
    [
        ('<svg width="9" style="max-width: 100%; height: auto;">', '<svg width="9" style="">'),
        ('<svg style="height: auto; height: intrinsic;">', '<svg style="">'),
        ('<svg style="background: white; width: 50%; color: red">', '<svg style="background: white; color: red">'),
        ('<svg width="1"><g style="height:auto"/></svg>', '<svg width="1"><g style="height:auto"/></svg>'),
    ],
)
def test_strip_relative_root_size(svg, expected):
    assert _strip_relative_root_size(svg) == expected


@pytest.mark.skipif(not RendererFactory.is_available("svg"), reason="cairosvg not installed")
def test_svg_with_auto_height_is_drawn():
    svg = (
        '<svg width="40" height="20" viewBox="0,0,40,20" style="max-width: 100%; height: auto;"'
        ' xmlns="http://www.w3.org/2000/svg"><rect width="40" height="20" fill="black"/></svg>'
    )
    result = asyncio.run(RendererFactory.get_renderer("svg").render(svg))
    assert result.success
    image = Image.open(io.BytesIO(result.raster_data)).convert("RGBA")
    assert image.getextrema()[3] != (0, 0)


@pytest.mark.parametrize(
    "code, is_module",
    [
        ('import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";\nd3.select("body");', True),
        ('// header\nimport { hexbin } from "d3-hexbin";', True),
        ('const svg = d3.select("body").append("svg");', False),
        ('// we import data below\nconst important = 1;', False),
    ],
)
def test_es_module_detection(code, is_module):
    assert bool(_ES_MODULE_RE.search(code)) is is_module

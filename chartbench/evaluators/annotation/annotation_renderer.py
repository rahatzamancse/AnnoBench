"""
Annotation renderer for drawing annotations on images.
Renders JSON annotation descriptions onto chart images.
"""

import json
import math
import re
import tempfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont


# Color name to BGR mapping
COLOR_MAP = {
    "red": (0, 0, 255),
    "green": (0, 255, 0),
    "blue": (255, 0, 0),
    "yellow": (0, 255, 255),
    "cyan": (255, 255, 0),
    "magenta": (255, 0, 255),
    "orange": (0, 165, 255),
    "purple": (128, 0, 128),
    "pink": (203, 192, 255),
    "white": (255, 255, 255),
    "black": (0, 0, 0),
}


def parse_color(color_str: Optional[str]) -> Tuple[int, int, int]:
    """Parse color string to BGR tuple."""
    if not color_str:
        return (0, 0, 255)  # Default red
    
    color_str = color_str.lower().strip()
    
    # Check named colors
    if color_str in COLOR_MAP:
        return COLOR_MAP[color_str]
    
    # Parse hex color
    if color_str.startswith("#"):
        try:
            hex_color = color_str[1:]
            if len(hex_color) == 3:
                hex_color = "".join(c * 2 for c in hex_color)
            r = int(hex_color[0:2], 16)
            g = int(hex_color[2:4], 16)
            b = int(hex_color[4:6], 16)
            return (b, g, r)  # BGR format
        except ValueError:
            pass
    
    return (0, 0, 255)  # Default red


def extract_annotations_json(text: str) -> Optional[Dict[str, Any]]:
    """Extract JSON annotations from model output text."""
    # Try to find JSON in code blocks
    json_match = re.search(r'```(?:json)?\s*(.*?)```', text, re.DOTALL | re.IGNORECASE)
    if json_match:
        try:
            return json.loads(json_match.group(1).strip())
        except json.JSONDecodeError:
            pass
    
    # Try to find raw JSON object
    json_match = re.search(r'\{.*\}', text, re.DOTALL)
    if json_match:
        try:
            return json.loads(json_match.group(0))
        except json.JSONDecodeError:
            pass
    
    return None


def render_annotations(
    image_path: str,
    annotations_json: Dict[str, Any],
    output_path: Optional[str] = None
) -> Tuple[np.ndarray, str]:
    """
    Render annotations onto an image.
    
    Args:
        image_path: Path to the original image
        annotations_json: JSON dict with "annotations" array
        output_path: Optional output path (generates temp file if not provided)
        
    Returns:
        Tuple of (annotated image array, output path)
    """
    # Load image
    image = cv2.imread(image_path)
    if image is None:
        raise ValueError(f"Could not load image: {image_path}")
    
    height, width = image.shape[:2]
    
    # Get annotations array
    annotations = annotations_json.get("annotations", [])
    if not isinstance(annotations, list):
        annotations = [annotations_json]  # Single annotation
    
    # Render each annotation
    for ann in annotations:
        ann_type = ann.get("type", "").lower()
        color = parse_color(ann.get("color"))
        
        if ann_type == "text":
            render_text_annotation(image, ann, width, height, color)
        elif ann_type == "arrow":
            render_arrow_annotation(image, ann, width, height, color)
        elif ann_type == "rectangle" or ann_type == "rect":
            render_rectangle_annotation(image, ann, width, height, color)
        elif ann_type == "circle" or ann_type == "ellipse":
            render_circle_annotation(image, ann, width, height, color)
        elif ann_type == "line":
            render_line_annotation(image, ann, width, height, color)
    
    # Save to output path
    if output_path is None:
        fd, output_path = tempfile.mkstemp(suffix=".png")
        import os
        os.close(fd)
    
    cv2.imwrite(output_path, image)
    
    return image, output_path


def render_text_annotation(
    image: np.ndarray,
    ann: Dict[str, Any],
    width: int,
    height: int,
    color: Tuple[int, int, int]
):
    """Render a text annotation."""
    text = str(ann.get("text", ""))
    if not text:
        return
    
    x = int(ann.get("x", 0.5) * width)
    y = int(ann.get("y", 0.5) * height)
    font_size = ann.get("font_size", 16)
    
    # Scale font based on image size
    font_scale = font_size / 20.0
    thickness = max(1, int(font_size / 10))
    
    # Get text size for background
    font = cv2.FONT_HERSHEY_SIMPLEX
    (text_width, text_height), baseline = cv2.getTextSize(text, font, font_scale, thickness)
    
    # Draw background rectangle
    padding = 4
    cv2.rectangle(
        image,
        (x - padding, y - text_height - padding),
        (x + text_width + padding, y + baseline + padding),
        (255, 255, 255),
        -1
    )
    
    # Draw text
    cv2.putText(image, text, (x, y), font, font_scale, color, thickness, cv2.LINE_AA)


def render_arrow_annotation(
    image: np.ndarray,
    ann: Dict[str, Any],
    width: int,
    height: int,
    color: Tuple[int, int, int]
):
    """Render an arrow annotation."""
    x1 = int(ann.get("x1", 0.3) * width)
    y1 = int(ann.get("y1", 0.5) * height)
    x2 = int(ann.get("x2", 0.5) * width)
    y2 = int(ann.get("y2", 0.3) * height)
    
    thickness = ann.get("thickness", 2)
    tip_length = ann.get("tip_length", 0.3)
    
    cv2.arrowedLine(image, (x1, y1), (x2, y2), color, thickness, tipLength=tip_length)


def render_rectangle_annotation(
    image: np.ndarray,
    ann: Dict[str, Any],
    width: int,
    height: int,
    color: Tuple[int, int, int]
):
    """Render a rectangle annotation."""
    x = int(ann.get("x", 0.3) * width)
    y = int(ann.get("y", 0.3) * height)
    w = int(ann.get("width", 0.2) * width)
    h = int(ann.get("height", 0.2) * height)
    
    thickness = ann.get("thickness", 2)
    fill = ann.get("fill", False)
    opacity = ann.get("opacity", 0.3)
    
    if fill:
        # Draw semi-transparent fill
        overlay = image.copy()
        cv2.rectangle(overlay, (x, y), (x + w, y + h), color, -1)
        cv2.addWeighted(overlay, opacity, image, 1 - opacity, 0, image)
    
    # Draw border
    cv2.rectangle(image, (x, y), (x + w, y + h), color, thickness)


def render_circle_annotation(
    image: np.ndarray,
    ann: Dict[str, Any],
    width: int,
    height: int,
    color: Tuple[int, int, int]
):
    """Render a circle/ellipse annotation."""
    cx = int(ann.get("cx", 0.5) * width)
    cy = int(ann.get("cy", 0.5) * height)
    
    # Support both radius and rx/ry for ellipse
    if "radius" in ann:
        radius = int(ann.get("radius") * min(width, height))
        axes = (radius, radius)
    else:
        rx = int(ann.get("rx", 0.1) * width)
        ry = int(ann.get("ry", 0.1) * height)
        axes = (rx, ry)
    
    thickness = ann.get("thickness", 2)
    fill = ann.get("fill", False)
    opacity = ann.get("opacity", 0.3)
    
    if fill:
        overlay = image.copy()
        cv2.ellipse(overlay, (cx, cy), axes, 0, 0, 360, color, -1)
        cv2.addWeighted(overlay, opacity, image, 1 - opacity, 0, image)
    
    cv2.ellipse(image, (cx, cy), axes, 0, 0, 360, color, thickness)


def render_line_annotation(
    image: np.ndarray,
    ann: Dict[str, Any],
    width: int,
    height: int,
    color: Tuple[int, int, int]
):
    """Render a line annotation."""
    x1 = int(ann.get("x1", 0.2) * width)
    y1 = int(ann.get("y1", 0.5) * height)
    x2 = int(ann.get("x2", 0.8) * width)
    y2 = int(ann.get("y2", 0.5) * height)
    
    thickness = ann.get("thickness", 2)
    dashed = ann.get("dashed", False)
    
    if dashed:
        # Draw dashed line
        dash_length = 10
        dx = x2 - x1
        dy = y2 - y1
        length = math.sqrt(dx * dx + dy * dy)
        if length > 0:
            dx /= length
            dy /= length
            
            pos = 0
            drawing = True
            while pos < length:
                segment_end = min(pos + dash_length, length)
                if drawing:
                    pt1 = (int(x1 + dx * pos), int(y1 + dy * pos))
                    pt2 = (int(x1 + dx * segment_end), int(y1 + dy * segment_end))
                    cv2.line(image, pt1, pt2, color, thickness)
                pos = segment_end
                drawing = not drawing
    else:
        cv2.line(image, (x1, y1), (x2, y2), color, thickness)


def render_annotations_from_text(
    image_path: str,
    model_output: str,
    output_path: Optional[str] = None
) -> Tuple[Optional[np.ndarray], Optional[str], Optional[Dict[str, Any]]]:
    """
    Parse model output and render annotations onto image.
    
    Args:
        image_path: Path to original image
        model_output: Model output text containing JSON annotations
        output_path: Optional output path
        
    Returns:
        Tuple of (annotated image array, output path, parsed JSON) or (None, None, None) on failure
    """
    # Parse JSON from model output
    annotations_json = extract_annotations_json(model_output)
    
    if annotations_json is None:
        return None, None, None
    
    try:
        image, output_path = render_annotations(image_path, annotations_json, output_path)
        return image, output_path, annotations_json
    except Exception as e:
        print(f"Error rendering annotations: {e}")
        return None, None, annotations_json


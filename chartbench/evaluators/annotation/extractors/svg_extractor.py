"""
SVG annotation extractor.
Extracts annotations from SVG content.
"""

import re
from typing import Any, Dict, List, Optional, Set
from xml.etree import ElementTree as ET

from ..base_annotation_evaluator import Annotation, AnnotationType, DataTarget
from .base_extractor import BaseAnnotationExtractor


class SVGAnnotationExtractor(BaseAnnotationExtractor):
    """Extract annotations from SVG content."""
    
    # SVG elements that are typically annotations
    ANNOTATION_ELEMENTS = {"text", "line", "rect", "circle", "ellipse", "path", "polygon", "polyline"}
    
    # Namespace handling
    SVG_NS = "{http://www.w3.org/2000/svg}"
    
    def extract(self, content: Any, original_content: Optional[Any] = None) -> List[Annotation]:
        """
        Extract annotations from SVG content.
        
        Args:
            content: SVG content as string
            original_content: Optional original SVG for diff-based extraction
            
        Returns:
            List of detected Annotation objects
        """
        annotations = []
        
        # Parse SVG
        try:
            root = ET.fromstring(content)
        except ET.ParseError as e:
            print(f"Error parsing SVG: {e}")
            return annotations
        
        # Get dimensions
        width, height = self._get_svg_dimensions(root)
        
        if original_content:
            # Use diff-based extraction
            try:
                original_root = ET.fromstring(original_content)
                annotations = self._extract_from_diff(root, original_root, width, height)
            except ET.ParseError:
                # Fall back to full extraction
                annotations = self._extract_from_svg(root, width, height)
        else:
            # Extract all annotation-like elements
            annotations = self._extract_from_svg(root, width, height)
        
        return annotations
    
    def _get_svg_dimensions(self, root: ET.Element) -> tuple:
        """Get SVG dimensions from root element."""
        width = 400  # default
        height = 300  # default
        
        # Try width/height attributes
        if "width" in root.attrib:
            try:
                width = float(re.sub(r"[^\d.]", "", root.attrib["width"]))
            except ValueError:
                pass
        
        if "height" in root.attrib:
            try:
                height = float(re.sub(r"[^\d.]", "", root.attrib["height"]))
            except ValueError:
                pass
        
        # Try viewBox
        if "viewBox" in root.attrib:
            parts = root.attrib["viewBox"].split()
            if len(parts) >= 4:
                try:
                    width = float(parts[2])
                    height = float(parts[3])
                except ValueError:
                    pass
        
        return width, height
    
    def _extract_from_diff(
        self, 
        annotated: ET.Element, 
        original: ET.Element,
        width: float,
        height: float
    ) -> List[Annotation]:
        """Extract annotations by comparing SVG trees."""
        annotations = []
        
        # Get element signatures from both trees
        original_sigs = self._get_element_signatures(original)
        
        # Find elements in annotated that are not in original
        for elem in self._iter_elements(annotated):
            sig = self._element_signature(elem)
            if sig not in original_sigs:
                ann = self._parse_element_as_annotation(elem, width, height)
                if ann:
                    annotations.append(ann)
        
        return annotations
    
    def _extract_from_svg(
        self, 
        root: ET.Element,
        width: float,
        height: float
    ) -> List[Annotation]:
        """Extract annotation-like elements from SVG."""
        annotations = []
        
        for elem in self._iter_elements(root):
            tag = self._get_tag_name(elem)
            
            if self._is_annotation_element(elem, tag):
                ann = self._parse_element_as_annotation(elem, width, height)
                if ann:
                    annotations.append(ann)
        
        return annotations
    
    def _iter_elements(self, root: ET.Element):
        """Iterate over all elements in the tree."""
        yield root
        for child in root:
            yield from self._iter_elements(child)
    
    def _get_tag_name(self, elem: ET.Element) -> str:
        """Get tag name without namespace."""
        tag = elem.tag
        if "}" in tag:
            tag = tag.split("}")[-1]
        return tag.lower()
    
    def _get_element_signatures(self, root: ET.Element) -> Set[str]:
        """Get signatures for all elements in tree."""
        sigs = set()
        for elem in self._iter_elements(root):
            sigs.add(self._element_signature(elem))
        return sigs
    
    def _element_signature(self, elem: ET.Element) -> str:
        """Create a unique signature for an element."""
        tag = self._get_tag_name(elem)
        parts = [tag]
        
        # Include key attributes
        for attr in ["id", "class", "d", "x", "y", "x1", "y1", "x2", "y2", 
                     "cx", "cy", "r", "rx", "ry", "width", "height", "points"]:
            if attr in elem.attrib:
                parts.append(f"{attr}={elem.attrib[attr]}")
        
        # Include text content for text elements
        if tag == "text" and elem.text:
            parts.append(f"text={elem.text.strip()}")
        
        return "|".join(parts)
    
    def _is_annotation_element(self, elem: ET.Element, tag: str) -> bool:
        """Determine if an element is likely an annotation."""
        # Text elements are typically annotations
        if tag == "text":
            return True
        
        # Check class or id for annotation hints
        class_attr = elem.attrib.get("class", "").lower()
        id_attr = elem.attrib.get("id", "").lower()
        
        if "annotation" in class_attr or "annotation" in id_attr:
            return True
        
        if "label" in class_attr or "label" in id_attr:
            return True
        
        # Lines that look like arrows (have marker-end)
        if tag == "line":
            if "marker-end" in elem.attrib:
                return True
            # Short lines with markers might be arrows
            style = elem.attrib.get("style", "")
            if "marker" in style:
                return True
        
        # Rects with low opacity are highlights
        if tag == "rect":
            opacity = elem.attrib.get("opacity", elem.attrib.get("fill-opacity", "1"))
            try:
                if float(opacity) < 0.5:
                    return True
            except ValueError:
                pass
        
        # Paths that define arrows
        if tag == "path":
            if "marker-end" in elem.attrib:
                return True
        
        return False
    
    def _parse_element_as_annotation(
        self, 
        elem: ET.Element,
        width: float,
        height: float
    ) -> Optional[Annotation]:
        """Parse an SVG element as an Annotation object."""
        tag = self._get_tag_name(elem)
        
        # Determine annotation type
        properties = dict(elem.attrib)
        ann_type = self._infer_annotation_type(tag, properties)
        
        # Check for arrow markers
        if "marker-end" in properties:
            ann_type = AnnotationType.ARROW
        
        # Extract position
        position = self._extract_position(elem, tag, width, height)
        
        # Extract bounds
        bounds = self._extract_bounds(elem, tag, width, height)
        
        # Extract text content
        text_content = None
        if tag == "text":
            text_content = self._get_text_content(elem)
        
        # Extract visual properties
        visual_props = {}
        for attr in ["fill", "stroke", "stroke-width", "opacity", "fill-opacity", 
                     "font-size", "font-family", "font-weight"]:
            if attr in elem.attrib:
                visual_props[attr] = elem.attrib[attr]
        
        return Annotation(
            type=ann_type,
            position=position,
            bounds=bounds,
            text_content=text_content,
            target_data=None,  # SVG doesn't have direct data references
            properties=visual_props,
        )
    
    def _extract_position(
        self, 
        elem: ET.Element, 
        tag: str,
        width: float,
        height: float
    ) -> Optional[Dict[str, float]]:
        """Extract position from element."""
        x = None
        y = None
        
        if tag in ["text", "rect", "image", "use"]:
            x = self._parse_number(elem.attrib.get("x"))
            y = self._parse_number(elem.attrib.get("y"))
        elif tag == "circle":
            x = self._parse_number(elem.attrib.get("cx"))
            y = self._parse_number(elem.attrib.get("cy"))
        elif tag == "ellipse":
            x = self._parse_number(elem.attrib.get("cx"))
            y = self._parse_number(elem.attrib.get("cy"))
        elif tag == "line":
            # Use midpoint
            x1 = self._parse_number(elem.attrib.get("x1"))
            y1 = self._parse_number(elem.attrib.get("y1"))
            x2 = self._parse_number(elem.attrib.get("x2"))
            y2 = self._parse_number(elem.attrib.get("y2"))
            if all(v is not None for v in [x1, y1, x2, y2]):
                x = (x1 + x2) / 2
                y = (y1 + y2) / 2
        elif tag == "path":
            # Try to extract from d attribute
            d = elem.attrib.get("d", "")
            match = re.search(r"[Mm]\s*([\d.]+)[,\s]+([\d.]+)", d)
            if match:
                x = float(match.group(1))
                y = float(match.group(2))
        
        return self._normalize_position(x, y, width, height)
    
    def _extract_bounds(
        self, 
        elem: ET.Element, 
        tag: str,
        width: float,
        height: float
    ) -> Optional[Dict[str, tuple]]:
        """Extract bounds from element."""
        if tag == "rect":
            x = self._parse_number(elem.attrib.get("x", "0"))
            y = self._parse_number(elem.attrib.get("y", "0"))
            w = self._parse_number(elem.attrib.get("width"))
            h = self._parse_number(elem.attrib.get("height"))
            return self._normalize_bounds(x, y, w, h, width, height)
        
        elif tag == "circle":
            cx = self._parse_number(elem.attrib.get("cx"))
            cy = self._parse_number(elem.attrib.get("cy"))
            r = self._parse_number(elem.attrib.get("r"))
            if all(v is not None for v in [cx, cy, r]):
                return self._normalize_bounds(cx - r, cy - r, r * 2, r * 2, width, height)
        
        elif tag == "ellipse":
            cx = self._parse_number(elem.attrib.get("cx"))
            cy = self._parse_number(elem.attrib.get("cy"))
            rx = self._parse_number(elem.attrib.get("rx"))
            ry = self._parse_number(elem.attrib.get("ry"))
            if all(v is not None for v in [cx, cy, rx, ry]):
                return self._normalize_bounds(cx - rx, cy - ry, rx * 2, ry * 2, width, height)
        
        elif tag == "line":
            x1 = self._parse_number(elem.attrib.get("x1"))
            y1 = self._parse_number(elem.attrib.get("y1"))
            x2 = self._parse_number(elem.attrib.get("x2"))
            y2 = self._parse_number(elem.attrib.get("y2"))
            if all(v is not None for v in [x1, y1, x2, y2]):
                return {
                    "x": (min(x1, x2) / width, max(x1, x2) / width),
                    "y": (min(y1, y2) / height, max(y1, y2) / height),
                }
        
        return None
    
    def _get_text_content(self, elem: ET.Element) -> str:
        """Get all text content from element and children."""
        texts = []
        
        if elem.text:
            texts.append(elem.text.strip())
        
        for child in elem:
            child_text = self._get_text_content(child)
            if child_text:
                texts.append(child_text)
            if child.tail:
                texts.append(child.tail.strip())
        
        return " ".join(t for t in texts if t)
    
    def _parse_number(self, value: Optional[str]) -> Optional[float]:
        """Parse a number from string, handling units."""
        if value is None:
            return None
        
        # Remove units
        value = re.sub(r"[a-zA-Z%]+$", "", value.strip())
        
        try:
            return float(value)
        except ValueError:
            return None


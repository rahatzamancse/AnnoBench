"""
D3.js annotation extractor.
Extracts annotations from D3.js code.
"""

import re
from typing import Any, Dict, List, Optional

from ..base_annotation_evaluator import Annotation, AnnotationType, DataTarget
from .base_extractor import BaseAnnotationExtractor


class D3AnnotationExtractor(BaseAnnotationExtractor):
    """
    Extract annotations from D3.js code.
    
    This extractor uses regex patterns to identify annotation-related code
    since proper AST parsing of JavaScript is complex and would require
    external dependencies like esprima.
    """
    
    # Patterns for detecting annotations in D3 code
    ANNOTATION_PATTERNS = {
        "text": [
            r'\.text\s*\(\s*["\']([^"\']+)["\']',  # .text("label")
            r'\.append\s*\(\s*["\']text["\']\s*\)',  # .append("text")
        ],
        "line": [
            r'\.append\s*\(\s*["\']line["\']\s*\)',  # .append("line")
            r'd3\.line\s*\(',  # d3.line()
        ],
        "rect": [
            r'\.append\s*\(\s*["\']rect["\']\s*\)',  # .append("rect")
        ],
        "circle": [
            r'\.append\s*\(\s*["\']circle["\']\s*\)',  # .append("circle")
        ],
        "path": [
            r'\.append\s*\(\s*["\']path["\']\s*\)',  # .append("path")
        ],
        "arrow": [
            r'marker-end',  # Arrow markers
            r'\.attr\s*\(\s*["\']marker-end["\']',
            r'defs.*marker.*arrow',  # Arrow definition
        ],
    }
    
    # Pattern for extracting position attributes
    POSITION_PATTERNS = {
        "x": r'\.attr\s*\(\s*["\']x["\']\s*,\s*(\d+(?:\.\d+)?)',
        "y": r'\.attr\s*\(\s*["\']y["\']\s*,\s*(\d+(?:\.\d+)?)',
        "cx": r'\.attr\s*\(\s*["\']cx["\']\s*,\s*(\d+(?:\.\d+)?)',
        "cy": r'\.attr\s*\(\s*["\']cy["\']\s*,\s*(\d+(?:\.\d+)?)',
        "x1": r'\.attr\s*\(\s*["\']x1["\']\s*,\s*(\d+(?:\.\d+)?)',
        "y1": r'\.attr\s*\(\s*["\']y1["\']\s*,\s*(\d+(?:\.\d+)?)',
        "x2": r'\.attr\s*\(\s*["\']x2["\']\s*,\s*(\d+(?:\.\d+)?)',
        "y2": r'\.attr\s*\(\s*["\']y2["\']\s*,\s*(\d+(?:\.\d+)?)',
    }
    
    def extract(self, content: Any, original_content: Optional[Any] = None) -> List[Annotation]:
        """
        Extract annotations from D3.js code.
        
        Args:
            content: D3.js code as string
            original_content: Optional original code for diff-based extraction
            
        Returns:
            List of detected Annotation objects
        """
        if not isinstance(content, str):
            content = str(content)
        
        annotations = []
        
        # Try to extract chart dimensions
        width, height = self._extract_dimensions(content)
        
        if original_content:
            # Use diff-based extraction
            annotations = self._extract_from_diff(content, str(original_content), width, height)
        else:
            # Extract all annotation-like code patterns
            annotations = self._extract_from_code(content, width, height)
        
        return annotations
    
    def _extract_dimensions(self, code: str) -> tuple:
        """Extract chart dimensions from D3 code."""
        width = 400  # default
        height = 300  # default
        
        # Look for width/height assignments
        width_match = re.search(r'(?:var|let|const)?\s*width\s*=\s*(\d+)', code)
        height_match = re.search(r'(?:var|let|const)?\s*height\s*=\s*(\d+)', code)
        
        if width_match:
            width = float(width_match.group(1))
        if height_match:
            height = float(height_match.group(1))
        
        # Also check for .attr("width", ...) on svg
        svg_width = re.search(r'\.attr\s*\(\s*["\']width["\']\s*,\s*(\d+)', code)
        svg_height = re.search(r'\.attr\s*\(\s*["\']height["\']\s*,\s*(\d+)', code)
        
        if svg_width:
            width = float(svg_width.group(1))
        if svg_height:
            height = float(svg_height.group(1))
        
        return width, height
    
    def _extract_from_diff(
        self, 
        annotated: str, 
        original: str,
        width: float,
        height: float
    ) -> List[Annotation]:
        """Extract annotations by comparing code."""
        annotations = []
        
        # Split into lines and find new lines
        original_lines = set(original.strip().split('\n'))
        annotated_lines = annotated.strip().split('\n')
        
        # Find new code blocks
        new_code_blocks = []
        current_block = []
        
        for line in annotated_lines:
            if line not in original_lines:
                current_block.append(line)
            else:
                if current_block:
                    new_code_blocks.append('\n'.join(current_block))
                    current_block = []
        
        if current_block:
            new_code_blocks.append('\n'.join(current_block))
        
        # Extract annotations from new code blocks
        for block in new_code_blocks:
            block_annotations = self._extract_from_code(block, width, height)
            annotations.extend(block_annotations)
        
        return annotations
    
    def _extract_from_code(
        self, 
        code: str,
        width: float,
        height: float
    ) -> List[Annotation]:
        """Extract annotation-like patterns from D3 code."""
        annotations = []
        
        # Find annotation patterns
        for ann_type_name, patterns in self.ANNOTATION_PATTERNS.items():
            for pattern in patterns:
                matches = re.finditer(pattern, code, re.IGNORECASE | re.DOTALL)
                for match in matches:
                    ann = self._create_annotation_from_match(
                        match, ann_type_name, code, width, height
                    )
                    if ann:
                        annotations.append(ann)
        
        # Look for d3-annotation library usage
        d3_annotation_matches = re.finditer(
            r'd3\.annotation\s*\(\s*\).*?\.annotations\s*\(\s*\[(.*?)\]\s*\)',
            code, re.DOTALL
        )
        for match in d3_annotation_matches:
            annotation_data = match.group(1)
            ann = self._parse_d3_annotation(annotation_data, width, height)
            if ann:
                annotations.append(ann)
        
        return annotations
    
    def _create_annotation_from_match(
        self,
        match: re.Match,
        ann_type_name: str,
        code: str,
        width: float,
        height: float
    ) -> Optional[Annotation]:
        """Create an Annotation object from a regex match."""
        # Determine annotation type
        type_map = {
            "text": AnnotationType.TEXT,
            "line": AnnotationType.REFERENCE_LINE,
            "rect": AnnotationType.ENCLOSURE,
            "circle": AnnotationType.ENCLOSURE,
            "path": AnnotationType.TREND_LINE,
            "arrow": AnnotationType.ARROW,
        }
        ann_type = type_map.get(ann_type_name, AnnotationType.TEXT)
        
        # Try to find position attributes near the match
        # Look in a window around the match
        start = max(0, match.start() - 200)
        end = min(len(code), match.end() + 500)
        context = code[start:end]
        
        position = self._extract_position_from_context(context, width, height)
        bounds = self._extract_bounds_from_context(context, width, height)
        
        # Extract text content if available
        text_content = None
        if ann_type_name == "text":
            text_match = re.search(r'\.text\s*\(\s*["\']([^"\']+)["\']', context)
            if text_match:
                text_content = text_match.group(1)
        
        # Extract properties
        properties = self._extract_properties_from_context(context)
        
        return Annotation(
            type=ann_type,
            position=position,
            bounds=bounds,
            text_content=text_content,
            target_data=None,
            properties=properties,
        )
    
    def _extract_position_from_context(
        self, 
        context: str,
        width: float,
        height: float
    ) -> Optional[Dict[str, float]]:
        """Extract position from code context."""
        x = None
        y = None
        
        # Try x, y attributes
        x_match = re.search(self.POSITION_PATTERNS["x"], context)
        y_match = re.search(self.POSITION_PATTERNS["y"], context)
        
        if x_match and y_match:
            x = float(x_match.group(1))
            y = float(y_match.group(1))
        else:
            # Try cx, cy for circles
            cx_match = re.search(self.POSITION_PATTERNS["cx"], context)
            cy_match = re.search(self.POSITION_PATTERNS["cy"], context)
            if cx_match and cy_match:
                x = float(cx_match.group(1))
                y = float(cy_match.group(1))
        
        return self._normalize_position(x, y, width, height)
    
    def _extract_bounds_from_context(
        self, 
        context: str,
        width: float,
        height: float
    ) -> Optional[Dict[str, tuple]]:
        """Extract bounds from code context."""
        # Try to find width/height attributes
        x_match = re.search(self.POSITION_PATTERNS["x"], context)
        y_match = re.search(self.POSITION_PATTERNS["y"], context)
        w_match = re.search(r'\.attr\s*\(\s*["\']width["\']\s*,\s*(\d+(?:\.\d+)?)', context)
        h_match = re.search(r'\.attr\s*\(\s*["\']height["\']\s*,\s*(\d+(?:\.\d+)?)', context)
        
        if all(m is not None for m in [x_match, y_match, w_match, h_match]):
            x = float(x_match.group(1))
            y = float(y_match.group(1))
            w = float(w_match.group(1))
            h = float(h_match.group(1))
            return self._normalize_bounds(x, y, w, h, width, height)
        
        # Try line bounds (x1, y1, x2, y2)
        x1_match = re.search(self.POSITION_PATTERNS["x1"], context)
        y1_match = re.search(self.POSITION_PATTERNS["y1"], context)
        x2_match = re.search(self.POSITION_PATTERNS["x2"], context)
        y2_match = re.search(self.POSITION_PATTERNS["y2"], context)
        
        if all(m is not None for m in [x1_match, y1_match, x2_match, y2_match]):
            x1 = float(x1_match.group(1))
            y1 = float(y1_match.group(1))
            x2 = float(x2_match.group(1))
            y2 = float(y2_match.group(1))
            return {
                "x": (min(x1, x2) / width, max(x1, x2) / width),
                "y": (min(y1, y2) / height, max(y1, y2) / height),
            }
        
        return None
    
    def _extract_properties_from_context(self, context: str) -> Dict[str, Any]:
        """Extract visual properties from code context."""
        properties = {}
        
        # Common style attributes
        patterns = {
            "fill": r'\.(?:attr|style)\s*\(\s*["\']fill["\']\s*,\s*["\']([^"\']+)["\']',
            "stroke": r'\.(?:attr|style)\s*\(\s*["\']stroke["\']\s*,\s*["\']([^"\']+)["\']',
            "stroke-width": r'\.(?:attr|style)\s*\(\s*["\']stroke-width["\']\s*,\s*(\d+(?:\.\d+)?)',
            "opacity": r'\.(?:attr|style)\s*\(\s*["\']opacity["\']\s*,\s*(\d+(?:\.\d+)?)',
            "font-size": r'\.(?:attr|style)\s*\(\s*["\']font-size["\']\s*,\s*["\']?(\d+(?:\.\d+)?)',
        }
        
        for prop_name, pattern in patterns.items():
            match = re.search(pattern, context)
            if match:
                properties[prop_name] = match.group(1)
        
        return properties
    
    def _parse_d3_annotation(
        self, 
        annotation_data: str,
        width: float,
        height: float
    ) -> Optional[Annotation]:
        """Parse d3-annotation library annotation data."""
        # Try to extract annotation properties from the JSON-like structure
        
        # Look for type
        type_match = re.search(r'type\s*:\s*d3\.annotation(\w+)', annotation_data)
        ann_type = AnnotationType.CALLOUT  # d3-annotation typically creates callouts
        
        if type_match:
            d3_type = type_match.group(1).lower()
            if "label" in d3_type:
                ann_type = AnnotationType.TEXT
            elif "line" in d3_type:
                ann_type = AnnotationType.REFERENCE_LINE
            elif "badge" in d3_type:
                ann_type = AnnotationType.ENCLOSURE
        
        # Extract position
        x_match = re.search(r'x\s*:\s*(\d+(?:\.\d+)?)', annotation_data)
        y_match = re.search(r'y\s*:\s*(\d+(?:\.\d+)?)', annotation_data)
        
        position = None
        if x_match and y_match:
            x = float(x_match.group(1))
            y = float(y_match.group(1))
            position = self._normalize_position(x, y, width, height)
        
        # Extract note/label text
        text_content = None
        note_match = re.search(r'note\s*:\s*\{[^}]*label\s*:\s*["\']([^"\']+)["\']', annotation_data)
        if note_match:
            text_content = note_match.group(1)
        
        return Annotation(
            type=ann_type,
            position=position,
            bounds=None,
            text_content=text_content,
            target_data=None,
            properties={"source": "d3-annotation"},
        )


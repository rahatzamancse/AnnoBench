"""
Vega annotation extractor.
Extracts annotations from Vega specifications.
"""

import json
from typing import Any, Dict, List, Optional

from deepdiff import DeepDiff

from ..base_annotation_evaluator import Annotation, AnnotationType, DataTarget
from .base_extractor import BaseAnnotationExtractor


class VegaAnnotationExtractor(BaseAnnotationExtractor):
    """Extract annotations from Vega specifications."""
    
    # Mark types commonly used for annotations in Vega
    ANNOTATION_MARKS = {"text", "rule", "rect", "symbol", "path", "line", "arc"}
    
    def extract(self, content: Any, original_content: Optional[Any] = None) -> List[Annotation]:
        """
        Extract annotations from Vega spec.
        
        Args:
            content: Vega spec as dict or JSON string
            original_content: Optional original spec for diff-based extraction
            
        Returns:
            List of detected Annotation objects
        """
        # Parse content if string
        if isinstance(content, str):
            content = json.loads(content)
        
        if original_content and isinstance(original_content, str):
            original_content = json.loads(original_content)
        
        annotations = []
        
        # Get chart dimensions for normalization
        width = content.get("width", 400)
        height = content.get("height", 300)
        
        if original_content:
            # Use diff-based extraction
            annotations = self._extract_from_diff(content, original_content, width, height)
        else:
            # Extract from marks that look like annotations
            annotations = self._extract_from_spec(content, width, height)
        
        return annotations
    
    def _extract_from_diff(
        self, 
        annotated: Dict[str, Any], 
        original: Dict[str, Any],
        width: float,
        height: float
    ) -> List[Annotation]:
        """Extract annotations by diffing specs."""
        annotations = []
        
        # Use DeepDiff to find additions
        diff = DeepDiff(original, annotated, ignore_order=True)
        
        # Process added marks
        if "iterable_item_added" in diff:
            for path, value in diff["iterable_item_added"].items():
                if "marks" in path and isinstance(value, dict):
                    ann = self._parse_mark_as_annotation(value, width, height)
                    if ann:
                        annotations.append(ann)
        
        # Compare marks arrays
        annotated_marks = annotated.get("marks", [])
        original_marks = original.get("marks", [])
        
        # Find new marks
        original_mark_signatures = {self._mark_signature(m) for m in original_marks}
        for mark in annotated_marks:
            if self._mark_signature(mark) not in original_mark_signatures:
                ann = self._parse_mark_as_annotation(mark, width, height)
                if ann:
                    annotations.append(ann)
        
        return annotations
    
    def _extract_from_spec(
        self, 
        spec: Dict[str, Any],
        width: float,
        height: float
    ) -> List[Annotation]:
        """Extract annotation-like elements from spec structure."""
        annotations = []
        
        # Check marks
        marks = spec.get("marks", [])
        for mark in marks:
            mark_type = mark.get("type", "")
            
            # Check if this looks like an annotation mark
            if self._is_annotation_mark(mark, mark_type):
                ann = self._parse_mark_as_annotation(mark, width, height)
                if ann:
                    annotations.append(ann)
            
            # Check nested marks (group marks)
            if mark_type == "group":
                nested_marks = mark.get("marks", [])
                for nested in nested_marks:
                    nested_type = nested.get("type", "")
                    if self._is_annotation_mark(nested, nested_type):
                        ann = self._parse_mark_as_annotation(nested, width, height)
                        if ann:
                            annotations.append(ann)
        
        return annotations
    
    def _is_annotation_mark(self, mark: Dict[str, Any], mark_type: str) -> bool:
        """Determine if a mark is likely an annotation."""
        # Text marks are usually annotations
        if mark_type == "text":
            return True
        
        # Rules are often reference lines
        if mark_type == "rule":
            return True
        
        # Check for annotation in name/description
        name = mark.get("name", "").lower()
        description = mark.get("description", "").lower()
        if "annotation" in name or "annotation" in description:
            return True
        
        # Rects with low opacity are highlights
        if mark_type == "rect":
            encode = mark.get("encode", {})
            enter = encode.get("enter", {})
            fill_opacity = enter.get("fillOpacity", {}).get("value", 1.0)
            if isinstance(fill_opacity, (int, float)) and fill_opacity < 0.5:
                return True
        
        return False
    
    def _parse_mark_as_annotation(
        self, 
        mark: Dict[str, Any],
        width: float,
        height: float
    ) -> Optional[Annotation]:
        """Parse a Vega mark as an Annotation object."""
        mark_type = mark.get("type", "unknown")
        encode = mark.get("encode", {})
        enter = encode.get("enter", {})
        update = encode.get("update", {})
        
        # Merge enter and update encodings
        properties_encode = {**enter, **update}
        
        # Determine annotation type
        ann_type = self._infer_annotation_type(mark_type, properties_encode)
        
        # Extract position
        position = self._extract_position(properties_encode, width, height)
        
        # Extract bounds
        bounds = self._extract_bounds(properties_encode, width, height)
        
        # Extract text content
        text_content = None
        if mark_type == "text":
            text_prop = properties_encode.get("text", {})
            if "value" in text_prop:
                text_content = str(text_prop["value"])
            elif "signal" in text_prop:
                text_content = f"[signal: {text_prop['signal']}]"
        
        # Extract data target
        data_target = self._extract_data_target(mark)
        
        # Get visual properties
        properties = {}
        for key in ["fill", "stroke", "opacity", "fillOpacity", "strokeWidth", "fontSize"]:
            if key in properties_encode:
                prop = properties_encode[key]
                if isinstance(prop, dict) and "value" in prop:
                    properties[key] = prop["value"]
                elif not isinstance(prop, dict):
                    properties[key] = prop
        
        return Annotation(
            type=ann_type,
            position=position,
            bounds=bounds,
            text_content=text_content,
            target_data=data_target,
            properties=properties,
        )
    
    def _extract_position(
        self, 
        encode: Dict[str, Any],
        width: float,
        height: float
    ) -> Optional[Dict[str, float]]:
        """Extract position from encoding."""
        x_val = None
        y_val = None
        
        x_prop = encode.get("x", {})
        y_prop = encode.get("y", {})
        
        if "value" in x_prop:
            x_val = float(x_prop["value"])
        
        if "value" in y_prop:
            y_val = float(y_prop["value"])
        
        return self._normalize_position(x_val, y_val, width, height)
    
    def _extract_bounds(
        self, 
        encode: Dict[str, Any],
        width: float,
        height: float
    ) -> Optional[Dict[str, tuple]]:
        """Extract bounds from encoding."""
        x = encode.get("x", {}).get("value")
        y = encode.get("y", {}).get("value")
        w = encode.get("width", {}).get("value")
        h = encode.get("height", {}).get("value")
        
        # Alternative: x2, y2
        x2 = encode.get("x2", {}).get("value")
        y2 = encode.get("y2", {}).get("value")
        
        if x is not None and y is not None:
            if w is not None and h is not None:
                return self._normalize_bounds(x, y, w, h, width, height)
            elif x2 is not None and y2 is not None:
                return {
                    "x": (float(min(x, x2)) / width, float(max(x, x2)) / width),
                    "y": (float(min(y, y2)) / height, float(max(y, y2)) / height),
                }
        
        return None
    
    def _extract_data_target(self, mark: Dict[str, Any]) -> Optional[DataTarget]:
        """Extract data target information from mark."""
        # Check from property
        from_prop = mark.get("from", {})
        if "data" in from_prop:
            return DataTarget(
                type="data_point",
                field=from_prop["data"],
            )
        
        # Check for facet
        if "facet" in from_prop:
            facet = from_prop["facet"]
            return DataTarget(
                type="data_range",
                field=facet.get("data"),
                condition=facet.get("groupby"),
            )
        
        return None
    
    def _mark_signature(self, mark: Dict[str, Any]) -> str:
        """Create a signature for a mark for comparison."""
        parts = [mark.get("type", "unknown")]
        
        encode = mark.get("encode", {})
        enter = encode.get("enter", {})
        
        # Add key properties to signature
        for prop in ["x", "y", "text", "fill"]:
            if prop in enter:
                val = enter[prop]
                if isinstance(val, dict) and "value" in val:
                    parts.append(f"{prop}={val['value']}")
        
        return "|".join(str(p) for p in parts)


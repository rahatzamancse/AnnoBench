"""
Vega-Lite annotation extractor.
Extracts annotations from Vega-Lite specifications.
"""

import json
from typing import Any, Dict, List, Optional

from deepdiff import DeepDiff

from ..base_annotation_evaluator import Annotation, AnnotationType, DataTarget
from .base_extractor import BaseAnnotationExtractor


class VegaLiteAnnotationExtractor(BaseAnnotationExtractor):
    """Extract annotations from Vega-Lite specifications."""
    
    # Mark types commonly used for annotations
    ANNOTATION_MARKS = {"text", "rule", "rect", "line", "point", "circle"}
    
    def extract(self, content: Any, original_content: Optional[Any] = None) -> List[Annotation]:
        """
        Extract annotations from Vega-Lite spec.
        
        Args:
            content: Vega-Lite spec as dict or JSON string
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
            # Extract from layers and marks that look like annotations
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
        
        # Process added layers
        if "iterable_item_added" in diff:
            for path, value in diff["iterable_item_added"].items():
                if "layer" in path and isinstance(value, dict):
                    ann = self._parse_layer_as_annotation(value, width, height)
                    if ann:
                        annotations.append(ann)
        
        # Process added dictionary items (could be new properties)
        if "dictionary_item_added" in diff:
            for path in diff["dictionary_item_added"]:
                if "layer" in path:
                    value = self._get_value_at_path(annotated, path)
                    if isinstance(value, dict):
                        ann = self._parse_layer_as_annotation(value, width, height)
                        if ann:
                            annotations.append(ann)
        
        # Also check for layers in annotated that don't have matching structure in original
        annotated_layers = annotated.get("layer", [])
        original_layers = original.get("layer", [])
        
        # Simple heuristic: new layers at the end are likely annotations
        if len(annotated_layers) > len(original_layers):
            for layer in annotated_layers[len(original_layers):]:
                ann = self._parse_layer_as_annotation(layer, width, height)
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
        
        # Check layers
        layers = spec.get("layer", [])
        for layer in layers:
            mark = layer.get("mark", {})
            mark_type = mark if isinstance(mark, str) else mark.get("type", "")
            
            # Check if this looks like an annotation layer
            if self._is_annotation_layer(layer, mark_type):
                ann = self._parse_layer_as_annotation(layer, width, height)
                if ann:
                    annotations.append(ann)
        
        # Check for annotations in selection/params
        params = spec.get("params", [])
        for param in params:
            if param.get("name", "").lower().startswith("annotation"):
                # This is an annotation parameter
                pass  # Annotations via params are rendered differently
        
        return annotations
    
    def _is_annotation_layer(self, layer: Dict[str, Any], mark_type: str) -> bool:
        """Determine if a layer is likely an annotation."""
        # Text marks are usually annotations
        if mark_type == "text":
            return True
        
        # Rules with specific positioning are usually reference lines
        if mark_type == "rule":
            encoding = layer.get("encoding", {})
            # Check for constant position (not data-driven)
            if "x" in encoding or "y" in encoding:
                x_enc = encoding.get("x", {})
                y_enc = encoding.get("y", {})
                if "datum" in x_enc or "datum" in y_enc or "value" in x_enc or "value" in y_enc:
                    return True
        
        # Rects with low opacity are usually highlights
        if mark_type == "rect":
            mark_props = layer.get("mark", {})
            if isinstance(mark_props, dict):
                opacity = mark_props.get("opacity", mark_props.get("fillOpacity", 1.0))
                if isinstance(opacity, (int, float)) and opacity < 0.5:
                    return True
        
        # Check for "annotation" in layer description or name
        description = layer.get("description", "").lower()
        name = layer.get("name", "").lower()
        if "annotation" in description or "annotation" in name:
            return True
        
        return False
    
    def _parse_layer_as_annotation(
        self, 
        layer: Dict[str, Any],
        width: float,
        height: float
    ) -> Optional[Annotation]:
        """Parse a Vega-Lite layer as an Annotation object."""
        mark = layer.get("mark", {})
        mark_type = mark if isinstance(mark, str) else mark.get("type", "unknown")
        encoding = layer.get("encoding", {})
        
        # Determine annotation type
        ann_type = self._infer_annotation_type(mark_type, mark if isinstance(mark, dict) else {})
        
        # Extract position
        position = self._extract_position(encoding, width, height)
        
        # Extract bounds for rect-like marks
        bounds = self._extract_bounds(encoding, width, height)
        
        # Extract text content
        text_content = None
        if mark_type == "text":
            text_enc = encoding.get("text", {})
            if "value" in text_enc:
                text_content = str(text_enc["value"])
            elif "datum" in text_enc:
                text_content = str(text_enc["datum"])
            elif isinstance(mark, dict) and "text" in mark:
                text_content = str(mark["text"])
        
        # Extract data target
        data_target = self._extract_data_target(layer, encoding)
        
        # Get additional properties
        properties = {}
        if isinstance(mark, dict):
            for key in ["color", "fill", "stroke", "opacity", "strokeWidth", "fontSize"]:
                if key in mark:
                    properties[key] = mark[key]
        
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
        encoding: Dict[str, Any],
        width: float,
        height: float
    ) -> Optional[Dict[str, float]]:
        """Extract position from encoding."""
        x_val = None
        y_val = None
        
        x_enc = encoding.get("x", {})
        y_enc = encoding.get("y", {})
        
        # Check for value or datum
        if "value" in x_enc:
            x_val = float(x_enc["value"])
        elif "datum" in x_enc and isinstance(x_enc["datum"], (int, float)):
            x_val = float(x_enc["datum"])
        
        if "value" in y_enc:
            y_val = float(y_enc["value"])
        elif "datum" in y_enc and isinstance(y_enc["datum"], (int, float)):
            y_val = float(y_enc["datum"])
        
        return self._normalize_position(x_val, y_val, width, height)
    
    def _extract_bounds(
        self, 
        encoding: Dict[str, Any],
        width: float,
        height: float
    ) -> Optional[Dict[str, tuple]]:
        """Extract bounds from encoding (for rect marks)."""
        x_enc = encoding.get("x", {})
        x2_enc = encoding.get("x2", {})
        y_enc = encoding.get("y", {})
        y2_enc = encoding.get("y2", {})
        
        x1 = x_enc.get("value") or x_enc.get("datum")
        x2 = x2_enc.get("value") or x2_enc.get("datum")
        y1 = y_enc.get("value") or y_enc.get("datum")
        y2 = y2_enc.get("value") or y2_enc.get("datum")
        
        if all(v is not None for v in [x1, x2, y1, y2]):
            return {
                "x": (float(min(x1, x2)) / width, float(max(x1, x2)) / width),
                "y": (float(min(y1, y2)) / height, float(max(y1, y2)) / height),
            }
        
        return None
    
    def _extract_data_target(
        self, 
        layer: Dict[str, Any],
        encoding: Dict[str, Any]
    ) -> Optional[DataTarget]:
        """Extract data target information from layer."""
        # Check for data references in encoding
        for channel in ["x", "y", "color", "text"]:
            enc = encoding.get(channel, {})
            if "field" in enc:
                return DataTarget(
                    type="data_point",
                    field=enc["field"],
                    condition=enc.get("condition"),
                )
        
        # Check for filter transform
        transforms = layer.get("transform", [])
        for transform in transforms:
            if "filter" in transform:
                return DataTarget(
                    type="data_point",
                    condition=str(transform["filter"]),
                )
        
        return None
    
    def _get_value_at_path(self, obj: Dict[str, Any], path: str) -> Any:
        """Get value at a DeepDiff-style path."""
        import re
        path = path.replace("root", "")
        
        current = obj
        for match in re.finditer(r"\['([^']+)'\]|\[(\d+)\]", path):
            key = match.group(1)
            index = match.group(2)
            
            try:
                if key is not None:
                    current = current[key]
                elif index is not None:
                    current = current[int(index)]
            except (KeyError, IndexError, TypeError):
                return None
        
        return current


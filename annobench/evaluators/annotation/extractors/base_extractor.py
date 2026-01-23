"""
Base class for annotation extractors.
"""

from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional

from ..base_annotation_evaluator import Annotation, AnnotationType


class BaseAnnotationExtractor(ABC):
    """Base class for extracting annotations from different chart formats."""
    
    # Mapping of mark/element types to annotation types
    ANNOTATION_TYPE_MAP = {
        # Text annotations
        "text": AnnotationType.TEXT,
        "label": AnnotationType.TEXT,
        # Arrows and lines
        "rule": AnnotationType.REFERENCE_LINE,
        "line": AnnotationType.REFERENCE_LINE,
        "arrow": AnnotationType.ARROW,
        # Shapes for enclosures
        "rect": AnnotationType.ENCLOSURE,
        "circle": AnnotationType.ENCLOSURE,
        "ellipse": AnnotationType.ENCLOSURE,
        "arc": AnnotationType.ENCLOSURE,
        # Trend lines
        "trend": AnnotationType.TREND_LINE,
        "regression": AnnotationType.TREND_LINE,
        # Highlights
        "area": AnnotationType.HIGHLIGHT,
        "highlight": AnnotationType.HIGHLIGHT,
    }
    
    def __init__(self, config: Optional[Dict[str, Any]] = None):
        """
        Initialize extractor.
        
        Args:
            config: Optional configuration dictionary
        """
        self.config = config or {}
    
    @abstractmethod
    def extract(self, content: Any, original_content: Optional[Any] = None) -> List[Annotation]:
        """
        Extract annotations from content.
        
        Args:
            content: The annotated content (spec, code, or SVG)
            original_content: Optional original content for diff-based extraction
            
        Returns:
            List of detected Annotation objects
        """
        pass
    
    def _infer_annotation_type(self, element_type: str, properties: Dict[str, Any] = None) -> AnnotationType:
        """
        Infer annotation type from element type and properties.
        
        Args:
            element_type: The type of the element (e.g., "text", "rule", "rect")
            properties: Additional properties that might help identify the type
            
        Returns:
            Inferred AnnotationType
        """
        element_type_lower = element_type.lower()
        
        # Direct mapping
        if element_type_lower in self.ANNOTATION_TYPE_MAP:
            return self.ANNOTATION_TYPE_MAP[element_type_lower]
        
        # Check properties for clues
        if properties:
            # Check for arrow markers
            if properties.get("marker-end") or properties.get("markerEnd"):
                return AnnotationType.ARROW
            
            # Check for stroke dash (often used for reference lines)
            if properties.get("strokeDash") or properties.get("stroke-dasharray"):
                return AnnotationType.REFERENCE_LINE
            
            # Check for opacity (often used for highlights)
            opacity = properties.get("opacity", properties.get("fillOpacity", 1.0))
            if isinstance(opacity, (int, float)) and opacity < 0.5:
                return AnnotationType.HIGHLIGHT
        
        # Default to text for unknown types
        return AnnotationType.TEXT
    
    def _normalize_position(
        self, 
        x: Optional[float], 
        y: Optional[float],
        width: float = 1.0,
        height: float = 1.0
    ) -> Optional[Dict[str, float]]:
        """
        Normalize position coordinates to 0-1 range.
        
        Args:
            x: X coordinate
            y: Y coordinate
            width: Total width for normalization
            height: Total height for normalization
            
        Returns:
            Normalized position dict or None
        """
        if x is None or y is None:
            return None
        
        return {
            "x": x / width if width > 0 else x,
            "y": y / height if height > 0 else y,
        }
    
    def _normalize_bounds(
        self,
        x: Optional[float],
        y: Optional[float],
        w: Optional[float],
        h: Optional[float],
        total_width: float = 1.0,
        total_height: float = 1.0
    ) -> Optional[Dict[str, tuple]]:
        """
        Normalize bounding box coordinates to 0-1 range.
        
        Args:
            x, y: Top-left corner
            w, h: Width and height
            total_width, total_height: Total dimensions for normalization
            
        Returns:
            Normalized bounds dict or None
        """
        if any(v is None for v in [x, y, w, h]):
            return None
        
        return {
            "x": (x / total_width, (x + w) / total_width) if total_width > 0 else (x, x + w),
            "y": (y / total_height, (y + h) / total_height) if total_height > 0 else (y, y + h),
        }


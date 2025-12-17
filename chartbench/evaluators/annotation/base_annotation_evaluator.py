"""
Base annotation evaluator class for ChartBench.
Defines common annotation types, region checking, and scoring logic.
"""

from abc import abstractmethod
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional, Tuple

from ..base_evaluator import BaseEvaluator
from .diff_processor import sanitize_for_json


class AnnotationType(Enum):
    """Supported annotation types."""
    ARROW = "arrow"
    TEXT = "text"
    ENCLOSURE = "enclosure"  # Circles, rectangles around regions
    CALLOUT = "callout"  # Text with connecting line/arrow
    TREND_LINE = "trend_line"
    REFERENCE_LINE = "reference_line"
    HIGHLIGHT = "highlight"  # Color/opacity emphasis


@dataclass
class AnnotationRegion:
    """
    Defines a region in the chart where annotations are expected.
    Coordinates are normalized (0-1) relative to chart dimensions.
    """
    name: str
    bounds: Dict[str, Tuple[float, float]]  # {"x": (min, max), "y": (min, max)}
    tolerance: float = 0.1  # Allowable deviation from bounds
    
    def contains_point(self, x: float, y: float) -> bool:
        """Check if a point is within this region (with tolerance)."""
        x_min, x_max = self.bounds.get("x", (0.0, 1.0))
        y_min, y_max = self.bounds.get("y", (0.0, 1.0))
        
        return (
            x_min - self.tolerance <= x <= x_max + self.tolerance and
            y_min - self.tolerance <= y <= y_max + self.tolerance
        )
    
    def overlap_ratio(self, other_bounds: Dict[str, Tuple[float, float]]) -> float:
        """Calculate overlap ratio with another bounding box."""
        x_min, x_max = self.bounds.get("x", (0.0, 1.0))
        y_min, y_max = self.bounds.get("y", (0.0, 1.0))
        
        other_x_min, other_x_max = other_bounds.get("x", (0.0, 1.0))
        other_y_min, other_y_max = other_bounds.get("y", (0.0, 1.0))
        
        # Calculate intersection
        inter_x_min = max(x_min, other_x_min)
        inter_x_max = min(x_max, other_x_max)
        inter_y_min = max(y_min, other_y_min)
        inter_y_max = min(y_max, other_y_max)
        
        if inter_x_min >= inter_x_max or inter_y_min >= inter_y_max:
            return 0.0
        
        inter_area = (inter_x_max - inter_x_min) * (inter_y_max - inter_y_min)
        self_area = (x_max - x_min) * (y_max - y_min)
        
        if self_area == 0:
            return 0.0
        
        return inter_area / self_area


@dataclass
class DataTarget:
    """Specifies which data points annotations should reference."""
    type: str  # "data_point", "data_range", "aggregate"
    field: Optional[str] = None  # Field/column name in data
    condition: Optional[str] = None  # e.g., "top_3", "max", "min", "outliers"
    values: Optional[List[Any]] = None  # Specific values to match


@dataclass
class Annotation:
    """Represents a detected or expected annotation."""
    type: AnnotationType
    position: Optional[Dict[str, float]] = None  # Normalized x, y coordinates
    bounds: Optional[Dict[str, Tuple[float, float]]] = None  # Bounding box
    text_content: Optional[str] = None  # For text/callout annotations
    target_data: Optional[DataTarget] = None  # Referenced data
    properties: Dict[str, Any] = field(default_factory=dict)  # Additional properties
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert annotation to dictionary."""
        return {
            "type": self.type.value if isinstance(self.type, AnnotationType) else self.type,
            "position": sanitize_for_json(self.position),
            "bounds": sanitize_for_json(self.bounds),
            "text_content": self.text_content,
            "target_data": {
                "type": self.target_data.type,
                "field": self.target_data.field,
                "condition": self.target_data.condition,
                "values": sanitize_for_json(self.target_data.values),
            } if self.target_data else None,
            "properties": sanitize_for_json(self.properties),
        }


@dataclass
class ExpectedAnnotations:
    """Defines expected annotations for a task."""
    types: List[AnnotationType]
    count: Optional[Dict[str, int]] = None  # Expected count per type
    targets: Optional[List[DataTarget]] = None  # Data targets
    regions: Optional[List[AnnotationRegion]] = None  # Expected regions
    text_patterns: Optional[List[str]] = None  # Expected text patterns (regex)
    
    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "ExpectedAnnotations":
        """Create ExpectedAnnotations from task config dictionary."""
        types = [
            AnnotationType(t) if isinstance(t, str) else t 
            for t in data.get("types", [])
        ]
        
        targets = None
        if "targets" in data:
            targets = [
                DataTarget(
                    type=t.get("type", "data_point"),
                    field=t.get("field"),
                    condition=t.get("condition"),
                    values=t.get("values"),
                )
                for t in data["targets"]
            ]
        
        regions = None
        if "regions" in data:
            regions = [
                AnnotationRegion(
                    name=r.get("name", f"region_{i}"),
                    bounds=r.get("bounds", {}),
                    tolerance=r.get("tolerance", 0.1),
                )
                for i, r in enumerate(data["regions"])
            ]
        
        return cls(
            types=types,
            count=data.get("count"),
            targets=targets,
            regions=regions,
            text_patterns=data.get("text_patterns"),
        )


@dataclass
class ProcessingStepInfo:
    """Lightweight processing step info for serialization."""
    name: str
    description: str
    status: str  # "success", "warning", "error"
    data: Dict[str, Any] = field(default_factory=dict)
    images: Dict[str, str] = field(default_factory=dict)  # Base64 encoded images
    duration_ms: Optional[float] = None
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "name": self.name,
            "description": self.description,
            "status": self.status,
            "data": sanitize_for_json(self.data),
            "images": self.images,
            "duration_ms": float(self.duration_ms) if self.duration_ms is not None else None,
        }


@dataclass
class AnnotationEvaluationResult:
    """Result of annotation evaluation with detailed subscores."""
    correct: bool
    score: float
    max_score: float
    partial_credit: float
    subscores: Dict[str, float]  # presence, accuracy, relevance, clarity, preservation
    annotations_found: List[Annotation]
    annotations_missing: List[str]
    explanation: str
    metadata: Dict[str, Any] = field(default_factory=dict)
    processing_steps: List[ProcessingStepInfo] = field(default_factory=list)
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert result to dictionary format."""
        return {
            "correct": bool(self.correct),
            "score": float(self.score),
            "max_score": float(self.max_score),
            "partial_credit": float(self.partial_credit),
            "subscores": sanitize_for_json(self.subscores),
            "annotations_found": [a.to_dict() for a in self.annotations_found],
            "annotations_missing": self.annotations_missing,
            "explanation": self.explanation,
            "metadata": sanitize_for_json(self.metadata),
            "processing_steps": [s.to_dict() for s in self.processing_steps],
        }


class BaseAnnotationEvaluator(BaseEvaluator):
    """
    Base class for annotation evaluators.
    Provides common utilities for annotation type checking, region verification,
    and scoring logic.
    """
    
    # Subscore weights for final score calculation
    DEFAULT_WEIGHTS = {
        "presence": 0.25,
        "accuracy": 0.30,
        "relevance": 0.20,
        "clarity": 0.15,
        "preservation": 0.10,
    }
    
    def __init__(self, task_config: Dict[str, Any]):
        """
        Initialize annotation evaluator.
        
        Args:
            task_config: Task configuration dictionary containing:
                - expected_annotations: Dict defining expected annotation properties
                - evaluation_params: Dict with evaluation parameters
        """
        super().__init__(task_config)
        
        # Parse expected annotations from config
        expected_config = task_config.get("expected_annotations", {})
        self.expected_annotations = ExpectedAnnotations.from_dict(expected_config)
        
        # Get evaluation parameters
        self.require_all_types = self.evaluation_params.get("require_all_types", False)
        self.position_tolerance = self.evaluation_params.get("position_tolerance", 0.1)
        self.allow_partial = self.evaluation_params.get("partial_credit", True)
        
        # Subscore weights (can be customized per task)
        self.weights = self.evaluation_params.get("weights", self.DEFAULT_WEIGHTS)
    
    @abstractmethod
    def extract_annotations(self, model_output: Any, original_input: Any) -> List[Annotation]:
        """
        Extract annotations from model output.
        Must be implemented by subclasses.
        
        Args:
            model_output: The output from the model (code, spec, or image path)
            original_input: The original chart input for diff comparison
            
        Returns:
            List of detected Annotation objects
        """
        pass
    
    def evaluate(self, model_output: str, expected_answers: Any) -> Dict[str, Any]:
        """
        Evaluate model output against expected annotations.
        
        Args:
            model_output: The output from the model
            expected_answers: Expected annotations config (or original input for diff)
            
        Returns:
            Evaluation result dictionary
        """
        import time
        
        processing_steps = []
        
        # Step 1: Extract annotations from model output
        step_start = time.time()
        annotations = self.extract_annotations(model_output, expected_answers)
        
        # Get processing steps from subclass if available
        if hasattr(self, 'get_processing_steps'):
            processing_steps.extend(self.get_processing_steps())
        
        # Step 2: Calculate subscores
        step_start = time.time()
        presence_score = self._calculate_presence_score(annotations)
        accuracy_score = self._calculate_accuracy_score(annotations)
        relevance_score = self._calculate_relevance_score(annotations)
        clarity_score = self._calculate_clarity_score(annotations)
        preservation_score = self._calculate_preservation_score(model_output, expected_answers)
        
        subscores = {
            "presence": presence_score,
            "accuracy": accuracy_score,
            "relevance": relevance_score,
            "clarity": clarity_score,
            "preservation": preservation_score,
        }
        
        processing_steps.append(ProcessingStepInfo(
            name="score_calculation",
            description="Calculate evaluation subscores based on detected annotations",
            status="success",
            data={
                "subscores": subscores,
                "weights": self.weights,
                "annotations_count": len(annotations),
                "expected_types": [t.value for t in self.expected_annotations.types],
            },
            duration_ms=(time.time() - step_start) * 1000,
        ))
        
        # Calculate weighted final score
        final_score = sum(
            subscores[key] * self.weights.get(key, 0.2)
            for key in subscores
        )
        
        # Determine correctness
        threshold = self.evaluation_params.get("pass_threshold", 0.6)
        correct = final_score >= threshold
        
        # Calculate partial credit
        partial_credit = final_score if self.allow_partial else (1.0 if correct else 0.0)
        
        # Generate explanation
        missing = self._get_missing_annotations(annotations)
        explanation = self._generate_explanation(subscores, annotations, missing)
        
        # Final evaluation step
        processing_steps.append(ProcessingStepInfo(
            name="final_evaluation",
            description="Compute final score and determine correctness",
            status="success" if correct else "warning",
            data={
                "final_score": final_score,
                "weighted_score": final_score * self.max_points,
                "max_points": self.max_points,
                "threshold": threshold,
                "correct": correct,
                "partial_credit": partial_credit,
                "missing_annotations": missing,
            },
        ))
        
        result = AnnotationEvaluationResult(
            correct=correct,
            score=final_score * self.max_points,
            max_score=self.max_points,
            partial_credit=partial_credit,
            subscores=subscores,
            annotations_found=annotations,
            annotations_missing=missing,
            explanation=explanation,
            processing_steps=processing_steps,
        )
        
        return result.to_dict()
    
    def _calculate_presence_score(self, annotations: List[Annotation]) -> float:
        """
        Calculate presence score based on required annotation types being present.
        
        Args:
            annotations: List of detected annotations
            
        Returns:
            Score between 0 and 1
        """
        if not self.expected_annotations.types:
            return 1.0
        
        found_types = {a.type for a in annotations}
        expected_types = set(self.expected_annotations.types)
        
        # Check type presence
        types_present = len(found_types & expected_types) / len(expected_types) if expected_types else 1.0
        
        # Check count requirements
        count_score = 1.0
        if self.expected_annotations.count:
            count_scores = []
            for type_name, expected_count in self.expected_annotations.count.items():
                try:
                    ann_type = AnnotationType(type_name)
                    actual_count = sum(1 for a in annotations if a.type == ann_type)
                    count_scores.append(min(actual_count / expected_count, 1.0) if expected_count > 0 else 1.0)
                except ValueError:
                    continue
            count_score = sum(count_scores) / len(count_scores) if count_scores else 1.0
        
        return (types_present + count_score) / 2
    
    def _calculate_accuracy_score(self, annotations: List[Annotation]) -> float:
        """
        Calculate accuracy score based on annotations pointing to correct data.
        
        Args:
            annotations: List of detected annotations
            
        Returns:
            Score between 0 and 1
        """
        if not self.expected_annotations.regions:
            return 1.0  # No region requirements
        
        region_scores = []
        for region in self.expected_annotations.regions:
            # Find annotations that fall within this region
            in_region = False
            for ann in annotations:
                if ann.position:
                    if region.contains_point(ann.position.get("x", 0), ann.position.get("y", 0)):
                        in_region = True
                        break
                elif ann.bounds:
                    if region.overlap_ratio(ann.bounds) > 0.3:
                        in_region = True
                        break
            region_scores.append(1.0 if in_region else 0.0)
        
        return sum(region_scores) / len(region_scores) if region_scores else 1.0
    
    def _calculate_relevance_score(self, annotations: List[Annotation]) -> float:
        """
        Calculate relevance score based on annotation content matching expected patterns.
        
        Args:
            annotations: List of detected annotations
            
        Returns:
            Score between 0 and 1
        """
        import re
        
        if not self.expected_annotations.text_patterns:
            return 1.0  # No text requirements
        
        # Collect all text content from annotations
        text_annotations = [a for a in annotations if a.text_content]
        if not text_annotations:
            return 0.0
        
        # Check how many patterns are matched
        matched_patterns = 0
        for pattern in self.expected_annotations.text_patterns:
            for ann in text_annotations:
                if re.search(pattern, ann.text_content or "", re.IGNORECASE):
                    matched_patterns += 1
                    break
        
        return matched_patterns / len(self.expected_annotations.text_patterns)
    
    def _calculate_clarity_score(self, annotations: List[Annotation]) -> float:
        """
        Calculate clarity score based on annotation overlap and visual quality.
        
        Args:
            annotations: List of detected annotations
            
        Returns:
            Score between 0 and 1
        """
        if len(annotations) < 2:
            return 1.0
        
        # Check for overlapping annotations (penalize if too much overlap)
        overlaps = 0
        total_pairs = 0
        
        for i, ann1 in enumerate(annotations):
            for ann2 in annotations[i+1:]:
                total_pairs += 1
                if ann1.bounds and ann2.bounds:
                    region1 = AnnotationRegion(name="ann1", bounds=ann1.bounds)
                    if region1.overlap_ratio(ann2.bounds) > 0.5:
                        overlaps += 1
        
        if total_pairs == 0:
            return 1.0
        
        overlap_ratio = overlaps / total_pairs
        return max(0.0, 1.0 - overlap_ratio)
    
    def _calculate_preservation_score(self, model_output: Any, original_input: Any) -> float:
        """
        Calculate preservation score based on original chart being preserved.
        Subclasses should override this with format-specific logic.
        
        Args:
            model_output: The model's output
            original_input: The original chart input
            
        Returns:
            Score between 0 and 1
        """
        # Default implementation assumes preservation is good
        # Subclasses should implement format-specific checks
        return 1.0
    
    def _get_missing_annotations(self, annotations: List[Annotation]) -> List[str]:
        """
        Determine which expected annotations are missing.
        
        Args:
            annotations: List of detected annotations
            
        Returns:
            List of missing annotation descriptions
        """
        missing = []
        found_types = {a.type for a in annotations}
        
        for expected_type in self.expected_annotations.types:
            if expected_type not in found_types:
                missing.append(f"Missing annotation type: {expected_type.value}")
        
        if self.expected_annotations.count:
            for type_name, expected_count in self.expected_annotations.count.items():
                try:
                    ann_type = AnnotationType(type_name)
                    actual_count = sum(1 for a in annotations if a.type == ann_type)
                    if actual_count < expected_count:
                        missing.append(
                            f"Insufficient {type_name} annotations: "
                            f"found {actual_count}, expected {expected_count}"
                        )
                except ValueError:
                    continue
        
        return missing
    
    def _generate_explanation(
        self, 
        subscores: Dict[str, float], 
        annotations: List[Annotation],
        missing: List[str]
    ) -> str:
        """
        Generate human-readable explanation of the evaluation.
        
        Args:
            subscores: Dictionary of subscore values
            annotations: List of detected annotations
            missing: List of missing annotation descriptions
            
        Returns:
            Explanation string
        """
        lines = []
        
        # Overall summary
        avg_score = sum(subscores.values()) / len(subscores)
        lines.append(f"Overall annotation score: {avg_score:.2f}")
        
        # Annotations found
        lines.append(f"Annotations found: {len(annotations)}")
        type_counts = {}
        for ann in annotations:
            type_name = ann.type.value if isinstance(ann.type, AnnotationType) else str(ann.type)
            type_counts[type_name] = type_counts.get(type_name, 0) + 1
        for type_name, count in type_counts.items():
            lines.append(f"  - {type_name}: {count}")
        
        # Subscores
        lines.append("Subscores:")
        for name, score in subscores.items():
            lines.append(f"  - {name}: {score:.2f}")
        
        # Missing annotations
        if missing:
            lines.append("Issues:")
            for issue in missing:
                lines.append(f"  - {issue}")
        
        return "\n".join(lines)


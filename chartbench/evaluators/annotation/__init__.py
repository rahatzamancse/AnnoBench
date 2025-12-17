"""
Annotation evaluators package for ChartBench.
Evaluates LLM capabilities in adding annotations to charts.
"""

from .base_annotation_evaluator import (
    AnnotationType,
    Annotation,
    AnnotationRegion,
    ExpectedAnnotations,
    BaseAnnotationEvaluator,
    ProcessingStepInfo,
)
from .diff_processor import DiffProcessor, DiffResult, StructuralDiff, ProcessingStep, sanitize_for_json
from .structural_evaluator import StructuralAnnotationEvaluator
from .vlm_judge_evaluator import VLMJudgeAnnotationEvaluator
from .cv_evaluator import CVAnnotationEvaluator
from .annotation_renderer import (
    render_annotations,
    render_annotations_from_text,
    extract_annotations_json,
)

__all__ = [
    "AnnotationType",
    "Annotation",
    "AnnotationRegion",
    "ExpectedAnnotations",
    "BaseAnnotationEvaluator",
    "ProcessingStepInfo",
    "ProcessingStep",
    "DiffProcessor",
    "DiffResult",
    "StructuralDiff",
    "StructuralAnnotationEvaluator",
    "VLMJudgeAnnotationEvaluator",
    "CVAnnotationEvaluator",
    "render_annotations",
    "render_annotations_from_text",
    "extract_annotations_json",
    "sanitize_for_json",
]


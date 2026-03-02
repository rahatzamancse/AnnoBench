"""
Annotation evaluators package for AnnoBench.
Evaluates LLM capabilities in adding annotations to charts.
"""

from .diff_processor import DiffProcessor, DiffResult, sanitize_for_json
from .vlm_judge_evaluator import VLMJudgeAnnotationEvaluator

__all__ = [
    "DiffProcessor",
    "DiffResult",
    "VLMJudgeAnnotationEvaluator",
    "sanitize_for_json",
]

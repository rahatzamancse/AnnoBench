"""
ChartBench Evaluators Package
"""

from .base_evaluator import BaseEvaluator, EvaluatorFactory
from .exact_match_evaluator import ExactMatchEvaluator
from .numeric_match_evaluator import NumericMatchEvaluator
from .fuzzy_match_evaluator import FuzzyMatchEvaluator
from .semantic_match_evaluator import SemanticMatchEvaluator

# Import annotation evaluators to trigger registration
from .annotation.structural_evaluator import StructuralAnnotationEvaluator
from .annotation.vlm_judge_evaluator import VLMJudgeAnnotationEvaluator
from .annotation.cv_evaluator import CVAnnotationEvaluator

__all__ = [
    'BaseEvaluator',
    'EvaluatorFactory',
    'ExactMatchEvaluator',
    'NumericMatchEvaluator',
    'FuzzyMatchEvaluator',
    'SemanticMatchEvaluator',
    'StructuralAnnotationEvaluator',
    'VLMJudgeAnnotationEvaluator',
    'CVAnnotationEvaluator',
]


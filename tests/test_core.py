"""
Basic tests for AnnoBench components.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))


def test_imports():
    """Test that basic imports work."""
    from annobench.evaluators import BaseEvaluator, EvaluatorFactory
    from annobench.models import LLMModel, ModelFactory
    from annobench.runners import LLMRunner

    assert BaseEvaluator is not None
    assert EvaluatorFactory is not None
    assert LLMModel is not None
    assert ModelFactory is not None
    assert LLMRunner is not None


def test_evaluator_factory():
    """Test evaluator factory registration."""
    from annobench.evaluators import EvaluatorFactory

    assert "exact_match" in EvaluatorFactory._evaluators
    assert "numeric_match" in EvaluatorFactory._evaluators
    assert "fuzzy_match" in EvaluatorFactory._evaluators
    assert "semantic_match" in EvaluatorFactory._evaluators


def test_numeric_match_evaluator():
    """Test numeric match evaluator."""
    from annobench.evaluators import EvaluatorFactory

    task_config = {
        "evaluation_method": "numeric_match",
        "evaluation_params": {
            "tolerance": 2,
            "tolerance_type": "absolute"
        },
        "expected_answers": 91,
        "points": 15
    }

    evaluator = EvaluatorFactory.create_evaluator(task_config)

    result = evaluator.evaluate("91", 91)
    assert result["correct"] is True
    assert result["score"] == 15

    result = evaluator.evaluate("The value is 90", 91)
    assert result["correct"] is True
    assert result["score"] > 0

    result = evaluator.evaluate("100", 91)
    assert result["correct"] is False
    assert result["score"] == 0


def test_fuzzy_match_evaluator():
    """Test fuzzy match evaluator."""
    from annobench.evaluators import EvaluatorFactory

    task_config = {
        "evaluation_method": "fuzzy_match",
        "evaluation_params": {
            "min_similarity": 0.8,
            "case_insensitive": True
        },
        "expected_answers": "scatter plot",
        "points": 10
    }

    evaluator = EvaluatorFactory.create_evaluator(task_config)

    result = evaluator.evaluate("scatterplot", "scatter plot")
    assert result["correct"] is True

    result = evaluator.evaluate("bar chart", "scatter plot")
    assert result["correct"] is False


def test_semantic_match_evaluator():
    """Test semantic match evaluator."""
    from annobench.evaluators import EvaluatorFactory

    task_config = {
        "evaluation_method": "semantic_match",
        "evaluation_params": {
            "key_elements": ["Product D", "Product B", "Product E"],
            "require_order": False,
            "partial_credit": True
        },
        "points": 25
    }

    evaluator = EvaluatorFactory.create_evaluator(task_config)

    result = evaluator.evaluate("Product D, Product B, and Product E", None)
    assert result["correct"] is True
    assert result["score"] == 25

    result = evaluator.evaluate("Product D and Product B", None)
    assert result["score"] > 0
    assert result["score"] < 25


def test_model_factory():
    """Test model factory registration."""
    from annobench.models import ModelFactory

    available = ModelFactory.list_available()
    assert "ollama" in available
    assert "openai" in available

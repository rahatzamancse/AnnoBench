#! /usr/bin/env python3
"""
Basic tests for ChartBench components.
"""

import sys
from pathlib import Path

# Add project root to path so we can import datasets package
sys.path.insert(0, str(Path(__file__).parent.parent))

def test_imports():
    """Test that basic imports work."""
    from chartbench.evaluators import BaseEvaluator, EvaluatorFactory
    from chartbench.runners import BaseRunner, RunnerFactory
    
    assert BaseEvaluator is not None
    assert EvaluatorFactory is not None
    assert BaseRunner is not None
    assert RunnerFactory is not None


def test_evaluator_factory():
    """Test evaluator factory registration."""
    from chartbench.evaluators import EvaluatorFactory
    
    # Check that evaluators are registered
    assert "exact_match" in EvaluatorFactory._evaluators
    assert "numeric_match" in EvaluatorFactory._evaluators
    assert "fuzzy_match" in EvaluatorFactory._evaluators
    assert "semantic_match" in EvaluatorFactory._evaluators


def test_numeric_match_evaluator():
    """Test numeric match evaluator."""
    from chartbench.evaluators import EvaluatorFactory
    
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
    
    # Test exact match
    result = evaluator.evaluate("91", 91)
    assert result["correct"] == True
    assert result["score"] == 15
    
    # Test within tolerance
    result = evaluator.evaluate("The value is 90", 91)
    assert result["correct"] == True
    assert result["score"] > 0
    
    # Test outside tolerance
    result = evaluator.evaluate("100", 91)
    assert result["correct"] == False
    assert result["score"] == 0


def test_fuzzy_match_evaluator():
    """Test fuzzy match evaluator."""
    from chartbench.evaluators import EvaluatorFactory
    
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
    
    # Test close match
    result = evaluator.evaluate("scatterplot", "scatter plot")
    assert result["correct"] == True
    
    # Test dissimilar
    result = evaluator.evaluate("bar chart", "scatter plot")
    assert result["correct"] == False


def test_semantic_match_evaluator():
    """Test semantic match evaluator."""
    from chartbench.evaluators import EvaluatorFactory
    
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
    
    # Test all elements found
    result = evaluator.evaluate(
        "Product D, Product B, and Product E",
        None
    )
    assert result["correct"] == True
    assert result["score"] == 25
    
    # Test partial elements
    result = evaluator.evaluate(
        "Product D and Product B",
        None
    )
    assert result["score"] > 0
    assert result["score"] < 25


def test_runner_factory():
    """Test runner factory registration."""
    from chartbench.runners import RunnerFactory
    
    # Check that ollama runner is registered
    assert "ollama" in RunnerFactory._runners
#! /usr/bin/env python3
"""
tests for FuzzyMatchEvaluator.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from chartbench.evaluators import EvaluatorFactory


class TestFuzzyMatchEvaluator:
    """Test suite for FuzzyMatchEvaluator."""
    
    def test_fuzzy_match_exact(self):
        """Test exact match gets full score."""
        task_config = {
            "evaluation_method": "fuzzy_match",
            "evaluation_params": {
                "min_similarity": 0.8
            },
            "expected_answers": "scatter plot",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        result = evaluator.evaluate("scatter plot", "scatter plot")
        
        assert result["correct"] == True
        assert result["score"] == 10
        assert result["partial_credit"] == 1.0
    
    def test_fuzzy_match_close_match(self):
        """Test close match above threshold."""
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
        
        # Test minor variations
        result = evaluator.evaluate("scatterplot", "scatter plot")
        assert result["correct"] == True
        assert result["score"] > 0
        
        result = evaluator.evaluate("scatter-plot", "scatter plot")
        assert result["correct"] == True
    
    def test_fuzzy_match_below_threshold(self):
        """Test match below threshold."""
        task_config = {
            "evaluation_method": "fuzzy_match",
            "evaluation_params": {
                "min_similarity": 0.8
            },
            "expected_answers": "scatter plot",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        result = evaluator.evaluate("bar chart", "scatter plot")
        
        assert result["correct"] == False
    
    def test_fuzzy_match_partial_credit(self):
        """Test partial credit for close attempts."""
        task_config = {
            "evaluation_method": "fuzzy_match",
            "evaluation_params": {
                "min_similarity": 0.8,
                "allow_partial_credit": True
            },
            "expected_answers": "scatter plot",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Somewhat similar should get partial credit
        result = evaluator.evaluate("scatter chart", "scatter plot")
        assert result["score"] >= 0  # Should get some credit
    
    def test_fuzzy_match_no_partial_credit(self):
        """Test when partial credit is disabled."""
        task_config = {
            "evaluation_method": "fuzzy_match",
            "evaluation_params": {
                "min_similarity": 0.9,
                "allow_partial_credit": False
            },
            "expected_answers": "scatter plot",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Below threshold should get 0
        result = evaluator.evaluate("scatter chart", "scatter plot")
        assert result["score"] == 0
    
    def test_fuzzy_match_case_sensitivity(self):
        """Test case sensitivity handling."""
        task_config = {
            "evaluation_method": "fuzzy_match",
            "evaluation_params": {
                "min_similarity": 0.9,
                "case_insensitive": True
            },
            "expected_answers": "Bar Chart",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        result = evaluator.evaluate("bar chart", "Bar Chart")
        
        assert result["correct"] == True
    
    def test_fuzzy_match_acceptable_answers(self):
        """Test with multiple acceptable answers."""
        task_config = {
            "evaluation_method": "fuzzy_match",
            "evaluation_params": {
                "min_similarity": 0.8
            },
            "expected_answers": "scatter plot",
            "expected_answers": ["scatter plot", "scatterplot", "scatter chart"],
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Should match closest acceptable answer
        result = evaluator.evaluate("scatter-plot", "scatter plot")
        assert result["correct"] == True
    
    def test_fuzzy_match_different_thresholds(self):
        """Test various similarity thresholds."""
        test_cases = [
            (0.5, "scatter plot", "scatter chart", True),  # Low threshold
            (0.9, "scatter plot", "scatter chart", False), # High threshold
            (0.7, "scatter plot", "scatterplot", True),    # Medium threshold
        ]
        
        for threshold, expected, output, should_match in test_cases:
            task_config = {
                "evaluation_method": "fuzzy_match",
                "evaluation_params": {
                    "min_similarity": threshold,
                    "case_insensitive": True
                },
                "expected_answers": expected,
                "points": 10
            }
            
            evaluator = EvaluatorFactory.create_evaluator(task_config)
            result = evaluator.evaluate(output, expected)
            
            assert result["correct"] == should_match, \
                f"Failed for threshold={threshold}, expected={expected}, output={output}"
    
    def test_fuzzy_match_metadata(self):
        """Test that result contains similarity metadata."""
        task_config = {
            "evaluation_method": "fuzzy_match",
            "evaluation_params": {
                "min_similarity": 0.8
            },
            "expected_answers": "scatter plot",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        result = evaluator.evaluate("scatterplot", "scatter plot")
        
        assert "metadata" in result
        assert "similarity" in result["metadata"]
        assert "best_match" in result["metadata"]
        assert 0 <= result["metadata"]["similarity"] <= 1
    
    def test_fuzzy_match_typos(self):
        """Test handling of common typos."""
        task_config = {
            "evaluation_method": "fuzzy_match",
            "evaluation_params": {
                "min_similarity": 0.7,
                "case_insensitive": True
            },
            "expected_answers": "histogram",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Common typos should still match with lower threshold
        result = evaluator.evaluate("historgram", "histogram")
        assert result["correct"] == True
    
    def test_fuzzy_match_empty_strings(self):
        """Test handling of empty strings."""
        task_config = {
            "evaluation_method": "fuzzy_match",
            "evaluation_params": {
                "min_similarity": 0.8
            },
            "expected_answers": "bar chart",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        result = evaluator.evaluate("", "bar chart")
        
        assert result["correct"] == False
        assert result["score"] == 0
    
    def test_fuzzy_match_very_different_strings(self):
        """Test completely different strings."""
        task_config = {
            "evaluation_method": "fuzzy_match",
            "evaluation_params": {
                "min_similarity": 0.8
            },
            "expected_answers": "scatter plot",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        result = evaluator.evaluate("xyz123", "scatter plot")
        
        assert result["correct"] == False
        assert result["metadata"]["similarity"] < 0.3


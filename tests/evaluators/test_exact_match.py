#! /usr/bin/env python3
"""
tests for ExactMatchEvaluator.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from chartbench.evaluators import EvaluatorFactory


class TestExactMatchEvaluator:
    """Test suite for ExactMatchEvaluator."""
    
    def test_exact_match_basic(self):
        """Test basic exact match."""
        task_config = {
            "evaluation_method": "exact_match",
            "evaluation_params": {},
            "expected_answers": "bar chart",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        result = evaluator.evaluate("bar chart", "bar chart")
        
        assert result["correct"] == True
        assert result["score"] == 10
        assert result["partial_credit"] == 1.0
        assert result["max_score"] == 10
    
    def test_exact_match_case_insensitive(self):
        """Test case insensitive matching."""
        task_config = {
            "evaluation_method": "exact_match",
            "evaluation_params": {
                "case_insensitive": True
            },
            "expected_answers": "bar chart",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Test various cases
        assert evaluator.evaluate("Bar Chart", "bar chart")["correct"] == True
        assert evaluator.evaluate("BAR CHART", "bar chart")["correct"] == True
        assert evaluator.evaluate("bar chart", "bar chart")["correct"] == True
    
    def test_exact_match_case_sensitive(self):
        """Test case sensitive matching."""
        task_config = {
            "evaluation_method": "exact_match",
            "evaluation_params": {
                "case_insensitive": False
            },
            "expected_answers": "Bar Chart",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Exact case should match
        assert evaluator.evaluate("Bar Chart", "Bar Chart")["correct"] == True
        
        # Different case should not match
        assert evaluator.evaluate("bar chart", "Bar Chart")["correct"] == False
    
    def test_exact_match_substring(self):
        """Test that expected answer found in longer output."""
        task_config = {
            "evaluation_method": "exact_match",
            "evaluation_params": {
                "case_insensitive": True
            },
            "expected_answers": "scatter plot",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Should match when answer is substring
        result = evaluator.evaluate("The chart is a scatter plot showing data.", "scatter plot")
        assert result["correct"] == True
    
    def test_exact_match_acceptable_answers(self):
        """Test multiple acceptable answers."""
        task_config = {
            "evaluation_method": "exact_match",
            "evaluation_params": {
                "case_insensitive": True
            },
            "expected_answers": ["bar chart", "barchart", "bar graph"],
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        expected_answers = ["bar chart", "barchart", "bar graph"]
        
        # All acceptable answers should match
        assert evaluator.evaluate("bar chart", expected_answers)["correct"] == True
        assert evaluator.evaluate("barchart", expected_answers)["correct"] == True
        assert evaluator.evaluate("bar graph", expected_answers)["correct"] == True
        
        # Non-acceptable answer should not match
        assert evaluator.evaluate("line chart", expected_answers)["correct"] == False
    
    def test_exact_match_no_match(self):
        """Test when there's no match."""
        task_config = {
            "evaluation_method": "exact_match",
            "evaluation_params": {
                "case_insensitive": True
            },
            "expected_answers": "bar chart",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        result = evaluator.evaluate("line chart", "bar chart")
        
        assert result["correct"] == False
        assert result["score"] == 0
        assert result["partial_credit"] == 0.0
    
    def test_exact_match_with_punctuation_stripping(self):
        """Test matching with punctuation stripping."""
        task_config = {
            "evaluation_method": "exact_match",
            "evaluation_params": {
                "case_insensitive": True,
                "strip_punctuation": True
            },
            "expected_answers": "bar chart!",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Should match even with different punctuation
        result = evaluator.evaluate("bar chart?", "bar chart!")
        assert result["correct"] == True
    
    def test_exact_match_with_whitespace_stripping(self):
        """Test matching with whitespace stripping."""
        task_config = {
            "evaluation_method": "exact_match",
            "evaluation_params": {
                "case_insensitive": True,
                "strip_whitespace": True
            },
            "expected_answers": "bar chart",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Should match with extra whitespace
        result = evaluator.evaluate("  bar chart  ", "bar chart")
        assert result["correct"] == True
    
    def test_exact_match_metadata(self):
        """Test that result contains proper metadata."""
        task_config = {
            "evaluation_method": "exact_match",
            "evaluation_params": {},
            "expected_answers": "bar chart",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        result = evaluator.evaluate("bar chart", "bar chart")
        
        assert "evaluation_method" in result
        assert result["evaluation_method"] == "exact_match"
        assert "explanation" in result
        assert "metadata" in result
    
    def test_exact_match_various_point_values(self):
        """Test with different point values."""
        for points in [5, 10, 20, 100]:
            task_config = {
                "evaluation_method": "exact_match",
                "evaluation_params": {},
                "expected_answers": "test",
                "points": points
            }
            
            evaluator = EvaluatorFactory.create_evaluator(task_config)
            result = evaluator.evaluate("test", "test")
            
            assert result["score"] == points
            assert result["max_score"] == points

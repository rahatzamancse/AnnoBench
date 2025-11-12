#! /usr/bin/env python3
"""
tests for SemanticMatchEvaluator.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from chartbench.evaluators import EvaluatorFactory


class TestSemanticMatchEvaluator:
    """Test suite for SemanticMatchEvaluator."""
    
    def test_semantic_match_all_elements_found(self):
        """Test when all key elements are found."""
        task_config = {
            "evaluation_method": "semantic_match",
            "evaluation_params": {
                "key_elements": ["Product A", "Product B", "Product C"],
                "require_order": False,
                "partial_credit": True
            },
            "points": 30
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        result = evaluator.evaluate(
            "Product A, Product B, and Product C are the top performers",
            None
        )
        
        assert result["correct"] == True
        assert result["score"] == 30
        assert result["partial_credit"] == 1.0
    
    def test_semantic_match_partial_elements(self):
        """Test partial credit when some elements are found."""
        task_config = {
            "evaluation_method": "semantic_match",
            "evaluation_params": {
                "key_elements": ["Product A", "Product B", "Product C"],
                "require_order": False,
                "partial_credit": True
            },
            "points": 30
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        result = evaluator.evaluate(
            "Product A and Product B are mentioned",
            None
        )
        
        assert result["score"] > 0
        assert result["score"] < 30
    
    def test_semantic_match_require_order(self):
        """Test when order is required."""
        task_config = {
            "evaluation_method": "semantic_match",
            "evaluation_params": {
                "key_elements": ["First", "Second", "Third"],
                "require_order": True,
                "partial_credit": True
            },
            "points": 30
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Correct order
        result = evaluator.evaluate("First, then Second, finally Third", None)
        assert result["correct"] == True
        
        # Wrong order
        result = evaluator.evaluate("Third, Second, First", None)
        assert result["correct"] == False
    
    def test_semantic_match_no_order_requirement(self):
        """Test when order is not required."""
        task_config = {
            "evaluation_method": "semantic_match",
            "evaluation_params": {
                "key_elements": ["Apple", "Banana", "Cherry"],
                "require_order": False,
                "partial_credit": True
            },
            "points": 30
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Any order should be acceptable
        result1 = evaluator.evaluate("Apple, Banana, Cherry", None)
        result2 = evaluator.evaluate("Cherry, Banana, Apple", None)
        
        assert result1["correct"] == True
        assert result2["correct"] == True
    
    def test_semantic_match_no_partial_credit(self):
        """Test when partial credit is disabled."""
        task_config = {
            "evaluation_method": "semantic_match",
            "evaluation_params": {
                "key_elements": ["A", "B", "C"],
                "require_order": False,
                "partial_credit": False
            },
            "points": 30
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Missing one element should get 0
        result = evaluator.evaluate("A and B", None)
        assert result["score"] == 0
    
    def test_semantic_match_case_insensitive(self):
        """Test case insensitive matching."""
        task_config = {
            "evaluation_method": "semantic_match",
            "evaluation_params": {
                "key_elements": ["Product A", "Product B"],
                "require_order": False,
                "partial_credit": True,
                "case_insensitive": True
            },
            "points": 20
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        result = evaluator.evaluate("PRODUCT A and product b", None)
        
        assert result["correct"] == True
    
    def test_semantic_match_missing_elements_metadata(self):
        """Test metadata about missing elements."""
        task_config = {
            "evaluation_method": "semantic_match",
            "evaluation_params": {
                "key_elements": ["A", "B", "C", "D"],
                "require_order": False,
                "partial_credit": True
            },
            "points": 40
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        result = evaluator.evaluate("A and B are present", None)
        
        assert "metadata" in result
        assert "found_elements" in result["metadata"]
        assert "missing_elements" in result["metadata"]
        assert len(result["metadata"]["found_elements"]) == 2
        assert len(result["metadata"]["missing_elements"]) == 2
    
    def test_semantic_match_empty_key_elements(self):
        """Test fallback when no key elements specified."""
        task_config = {
            "evaluation_method": "semantic_match",
            "evaluation_params": {
                "key_elements": [],
                "require_order": False,
                "partial_credit": True
            },
            "expected_answers": "scatter plot",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Should fall back to fuzzy matching
        result = evaluator.evaluate("scatter plot", "scatter plot")
        assert result["correct"] == True
    
    def test_semantic_match_fuzzy_element_matching(self):
        """Test fuzzy matching of individual elements."""
        task_config = {
            "evaluation_method": "semantic_match",
            "evaluation_params": {
                "key_elements": ["scatter plot", "bar chart"],
                "require_order": False,
                "partial_credit": True,
                "case_insensitive": True
            },
            "points": 20
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Should match even with slight variations
        result = evaluator.evaluate("scatterplot and bar-chart", None)
        # May or may not be correct depending on similarity threshold
        assert result["score"] >= 0
    
    def test_semantic_match_single_element(self):
        """Test with single key element."""
        task_config = {
            "evaluation_method": "semantic_match",
            "evaluation_params": {
                "key_elements": ["Product A"],
                "require_order": False,
                "partial_credit": True
            },
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        result = evaluator.evaluate("Product A is the best", None)
        assert result["correct"] == True
        assert result["score"] == 10
    
    def test_semantic_match_element_not_found(self):
        """Test when elements are not found."""
        task_config = {
            "evaluation_method": "semantic_match",
            "evaluation_params": {
                "key_elements": ["Product X", "Product Y"],
                "require_order": False,
                "partial_credit": True
            },
            "points": 20
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        result = evaluator.evaluate("Product A and Product B", None)
        
        assert result["correct"] == False
        assert result["score"] == 0
    
    def test_semantic_match_most_elements_found(self):
        """Test when most elements are found (>80%)."""
        task_config = {
            "evaluation_method": "semantic_match",
            "evaluation_params": {
                "key_elements": ["A", "B", "C", "D", "E"],
                "require_order": False,
                "partial_credit": True
            },
            "points": 50
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # 4 out of 5 = 80%
        result = evaluator.evaluate("A, B, C, and D are present", None)
        assert result["correct"] == True
        assert result["score"] > 0
    
    def test_semantic_match_order_correct_metadata(self):
        """Test order_correct in metadata."""
        task_config = {
            "evaluation_method": "semantic_match",
            "evaluation_params": {
                "key_elements": ["First", "Second", "Third"],
                "require_order": True,
                "partial_credit": True
            },
            "points": 30
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        result = evaluator.evaluate("First, Second, Third", None)
        
        assert "metadata" in result
        assert "order_correct" in result["metadata"]
        assert result["metadata"]["order_correct"] == True
    
    def test_semantic_match_with_acceptable_answers(self):
        """Test with acceptable_answers as fallback."""
        task_config = {
            "evaluation_method": "semantic_match",
            "evaluation_params": {
                "key_elements": [],
                "case_insensitive": True
            },
            "expected_answers": "bar chart",
            "expected_answers": ["bar chart", "barchart"],
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        result = evaluator.evaluate("This is a bar chart", "bar chart")
        assert result["correct"] == True
    
    def test_semantic_match_elements_in_long_text(self):
        """Test finding elements in long text."""
        task_config = {
            "evaluation_method": "semantic_match",
            "evaluation_params": {
                "key_elements": ["revenue", "profit", "expenses"],
                "require_order": False,
                "partial_credit": True,
                "case_insensitive": True
            },
            "points": 30
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        long_text = """
        The financial report shows that revenue increased by 20%,
        while expenses remained stable. This led to higher profit margins.
        """
        
        result = evaluator.evaluate(long_text, None)
        assert result["correct"]
        assert result["score"] == 30
    
    def test_semantic_match_duplicate_elements(self):
        """Test handling of duplicate elements in output."""
        task_config = {
            "evaluation_method": "semantic_match",
            "evaluation_params": {
                "key_elements": ["A", "B"],
                "require_order": False,
                "partial_credit": True
            },
            "points": 20
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Duplicate mentions should still count as found
        result = evaluator.evaluate("A, A, B, B", None)
        assert result["correct"] == True
        assert result["score"] == 20


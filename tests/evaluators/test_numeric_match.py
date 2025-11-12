#! /usr/bin/env python3
"""
tests for NumericMatchEvaluator.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from chartbench.evaluators import EvaluatorFactory


class TestNumericMatchEvaluator:
    """Test suite for NumericMatchEvaluator."""
    
    def test_numeric_match_exact(self):
        """Test exact numeric match."""
        task_config = {
            "evaluation_method": "numeric_match",
            "evaluation_params": {
                "tolerance": 0,
                "tolerance_type": "absolute"
            },
            "expected_answer": 42,
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        result = evaluator.evaluate("42", 42)
        
        assert result["correct"] == True
        assert result["score"] == 10
        assert result["partial_credit"] == 1.0
    
    def test_numeric_match_absolute_tolerance(self):
        """Test absolute tolerance matching."""
        task_config = {
            "evaluation_method": "numeric_match",
            "evaluation_params": {
                "tolerance": 5,
                "tolerance_type": "absolute"
            },
            "expected_answer": 100,
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Within tolerance
        assert evaluator.evaluate("98", 100)["correct"] == True
        assert evaluator.evaluate("102", 100)["correct"] == True
        assert evaluator.evaluate("100", 100)["correct"] == True
        
        # Outside tolerance
        assert evaluator.evaluate("94", 100)["correct"] == False
        assert evaluator.evaluate("106", 100)["correct"] == False
    
    def test_numeric_match_relative_tolerance(self):
        """Test relative tolerance matching."""
        task_config = {
            "evaluation_method": "numeric_match",
            "evaluation_params": {
                "tolerance": 0.1,  # 10%
                "tolerance_type": "relative"
            },
            "expected_answer": 100,
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Within 10%
        assert evaluator.evaluate("95", 100)["correct"] == True
        assert evaluator.evaluate("105", 100)["correct"] == True
        
        # Outside 10%
        assert evaluator.evaluate("89", 100)["correct"] == False
        assert evaluator.evaluate("111", 100)["correct"] == False
    
    def test_numeric_match_extract_from_text(self):
        """Test extracting numbers from text."""
        task_config = {
            "evaluation_method": "numeric_match",
            "evaluation_params": {
                "tolerance": 2,
                "tolerance_type": "absolute"
            },
            "expected_answer": 42,
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Should extract number from various formats
        assert evaluator.evaluate("The answer is 42", 42)["correct"] == True
        assert evaluator.evaluate("Value: 43", 42)["correct"] == True
        assert evaluator.evaluate("Approximately 41.5", 42)["correct"] == True
    
    def test_numeric_match_decimal_numbers(self):
        """Test matching decimal numbers."""
        task_config = {
            "evaluation_method": "numeric_match",
            "evaluation_params": {
                "tolerance": 0.1,
                "tolerance_type": "absolute"
            },
            "expected_answer": 3.14,
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        assert evaluator.evaluate("3.14", 3.14)["correct"] == True
        assert evaluator.evaluate("3.2", 3.14)["correct"] == True
        assert evaluator.evaluate("3.0", 3.14)["correct"] == False
    
    def test_numeric_match_negative_numbers(self):
        """Test matching negative numbers."""
        task_config = {
            "evaluation_method": "numeric_match",
            "evaluation_params": {
                "tolerance": 2,
                "tolerance_type": "absolute"
            },
            "expected_answer": -10,
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        assert evaluator.evaluate("-10", -10)["correct"] == True
        assert evaluator.evaluate("-11", -10)["correct"] == True
        assert evaluator.evaluate("-8", -10)["correct"] == True
        assert evaluator.evaluate("-13", -10)["correct"] == False
    
    def test_numeric_match_zero_tolerance(self):
        """Test with zero tolerance (exact match only)."""
        task_config = {
            "evaluation_method": "numeric_match",
            "evaluation_params": {
                "tolerance": 0,
                "tolerance_type": "absolute"
            },
            "expected_answer": 50,
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        assert evaluator.evaluate("50", 50)["correct"] == True
        assert evaluator.evaluate("50.0", 50)["correct"] == True
        assert evaluator.evaluate("51", 50)["correct"] == False
        assert evaluator.evaluate("49", 50)["correct"] == False
    
    def test_numeric_match_large_numbers(self):
        """Test matching large numbers."""
        task_config = {
            "evaluation_method": "numeric_match",
            "evaluation_params": {
                "tolerance": 100,
                "tolerance_type": "absolute"
            },
            "expected_answer": 1000000,
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        assert evaluator.evaluate("1000000", 1000000)["correct"] == True
        assert evaluator.evaluate("1000050", 1000000)["correct"] == True
        assert evaluator.evaluate("999950", 1000000)["correct"] == True
    
    def test_numeric_match_comma_formatted(self):
        """Test numbers with comma formatting."""
        task_config = {
            "evaluation_method": "numeric_match",
            "evaluation_params": {
                "tolerance": 10,
                "tolerance_type": "absolute"
            },
            "expected_answer": 1000,
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        result = evaluator.evaluate("The value is 1,000", 1000)
        assert result["correct"] == True
        assert result["metadata"]["extracted_value"] == 1000.0
        
        # Test with larger comma-formatted numbers
        result = evaluator.evaluate("Total: 1,234,567", 1234567)
        assert result["correct"] == True
        assert result["metadata"]["extracted_value"] == 1234567.0
        
        # Test with decimal comma-formatted numbers
        result = evaluator.evaluate("Amount is 1,234.56", 1234.56)
        assert result["correct"] == True
        assert result["metadata"]["extracted_value"] == 1234.56
    
    def test_numeric_match_partial_credit(self):
        """Test partial credit based on closeness."""
        task_config = {
            "evaluation_method": "numeric_match",
            "evaluation_params": {
                "tolerance": 10,
                "tolerance_type": "absolute"
            },
            "expected_answer": 100,
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Exact match should get full credit
        result = evaluator.evaluate("100", 100)
        assert result["partial_credit"] == 1.0
        
        # Within tolerance should get partial credit
        result = evaluator.evaluate("105", 100)
        assert result["partial_credit"] >= 0.5
        assert result["partial_credit"] < 1.0
    
    def test_numeric_match_invalid_model_output(self):
        """Test handling of non-numeric model output."""
        task_config = {
            "evaluation_method": "numeric_match",
            "evaluation_params": {
                "tolerance": 5,
                "tolerance_type": "absolute"
            },
            "expected_answer": 100,
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Should handle non-numeric output gracefully
        result = evaluator.evaluate("not a number", 100)
        assert result["correct"] == False
        assert result["score"] == 0
    
    def test_numeric_match_invalid_expected_answer(self):
        """Test handling of non-numeric expected answer."""
        task_config = {
            "evaluation_method": "numeric_match",
            "evaluation_params": {
                "tolerance": 5,
                "tolerance_type": "absolute"
            },
            "expected_answer": "invalid",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        result = evaluator.evaluate("100", "invalid")
        
        assert result["correct"] == False
        assert result["score"] == 0
    
    def test_numeric_match_metadata(self):
        """Test that result contains numeric metadata."""
        task_config = {
            "evaluation_method": "numeric_match",
            "evaluation_params": {
                "tolerance": 5,
                "tolerance_type": "absolute"
            },
            "expected_answer": 100,
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        result = evaluator.evaluate("102", 100)
        
        assert "metadata" in result
        assert "extracted_value" in result["metadata"]
        assert "difference" in result["metadata"]
        assert result["metadata"]["extracted_value"] == 102
        assert result["metadata"]["difference"] == 2
    
    def test_numeric_match_float_to_int(self):
        """Test matching float to int expectations."""
        task_config = {
            "evaluation_method": "numeric_match",
            "evaluation_params": {
                "tolerance": 0,
                "tolerance_type": "absolute"
            },
            "expected_answer": 10,
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # 10.0 should match 10
        result = evaluator.evaluate("10.0", 10)
        assert result["correct"] == True
    
    def test_numeric_match_zero_value(self):
        """Test matching zero values."""
        task_config = {
            "evaluation_method": "numeric_match",
            "evaluation_params": {
                "tolerance": 1,
                "tolerance_type": "absolute"
            },
            "expected_answer": 0,
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        assert evaluator.evaluate("0", 0)["correct"] == True
        assert evaluator.evaluate("0.5", 0)["correct"] == True
        assert evaluator.evaluate("-0.5", 0)["correct"] == True
    
    def test_numeric_match_relative_tolerance_zero(self):
        """Test relative tolerance with zero expected value."""
        task_config = {
            "evaluation_method": "numeric_match",
            "evaluation_params": {
                "tolerance": 0.1,
                "tolerance_type": "relative"
            },
            "expected_answer": 0,
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        # Should handle division by zero gracefully
        result = evaluator.evaluate("0.05", 0)
        assert result["correct"] == True  # Within absolute tolerance


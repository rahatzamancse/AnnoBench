#! /usr/bin/env python3
"""
tests for BaseEvaluator utility methods.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from chartbench.evaluators.base_evaluator import BaseEvaluator, EvaluatorFactory


class DummyEvaluator(BaseEvaluator):
    """Dummy evaluator for testing base class methods."""
    
    def evaluate(self, model_output: str, expected_answer) -> dict:
        return self.format_result(
            correct=True,
            score=self.max_points,
            explanation="Test evaluation",
            partial_credit=1.0
        )


class TestBaseEvaluator:
    """Test suite for BaseEvaluator utility methods."""
    
    def test_normalize_text_basic(self):
        """Test basic text normalization."""
        config = {
            "evaluation_method": "test",
            "evaluation_params": {},
            "points": 10
        }
        evaluator = DummyEvaluator(config)
        
        result = evaluator.normalize_text("Hello World")
        assert result == "Hello World"
    
    def test_normalize_text_case_insensitive(self):
        """Test case insensitive normalization."""
        config = {
            "evaluation_method": "test",
            "evaluation_params": {
                "case_insensitive": True
            },
            "points": 10
        }
        evaluator = DummyEvaluator(config)
        
        result = evaluator.normalize_text("Hello WORLD")
        assert result == "hello world"
    
    def test_normalize_text_strip_whitespace(self):
        """Test whitespace stripping."""
        config = {
            "evaluation_method": "test",
            "evaluation_params": {
                "strip_whitespace": True
            },
            "points": 10
        }
        evaluator = DummyEvaluator(config)
        
        result = evaluator.normalize_text("  Hello World  ")
        assert result == "Hello World"
    
    def test_normalize_text_strip_punctuation(self):
        """Test punctuation stripping."""
        config = {
            "evaluation_method": "test",
            "evaluation_params": {
                "strip_punctuation": True
            },
            "points": 10
        }
        evaluator = DummyEvaluator(config)
        
        result = evaluator.normalize_text("Hello, World!")
        assert result == "Hello World"
    
    def test_normalize_text_combined(self):
        """Test combined normalization options."""
        config = {
            "evaluation_method": "test",
            "evaluation_params": {
                "case_insensitive": True,
                "strip_whitespace": True,
                "strip_punctuation": True
            },
            "points": 10
        }
        evaluator = DummyEvaluator(config)
        
        result = evaluator.normalize_text("  Hello, World!  ")
        assert result == "hello world"
    
    def test_normalize_text_non_string(self):
        """Test normalization of non-string input."""
        config = {
            "evaluation_method": "test",
            "evaluation_params": {},
            "points": 10
        }
        evaluator = DummyEvaluator(config)
        
        result = evaluator.normalize_text(str(123))
        assert result == "123"
    
    def test_extract_number_basic(self):
        """Test basic number extraction."""
        config = {
            "evaluation_method": "test",
            "evaluation_params": {},
            "points": 10
        }
        evaluator = DummyEvaluator(config)
        
        assert evaluator.extract_number("42") == 42.0
        assert evaluator.extract_number("3.14") == 3.14
        assert evaluator.extract_number("-10") == -10.0
    
    def test_extract_number_from_text(self):
        """Test extracting numbers from text."""
        config = {
            "evaluation_method": "test",
            "evaluation_params": {},
            "points": 10
        }
        evaluator = DummyEvaluator(config)
        
        assert evaluator.extract_number("The value is 42") == 42.0
        assert evaluator.extract_number("Price: $99.99") == 99.99
        assert evaluator.extract_number("Negative -5 degrees") == -5.0
    
    def test_extract_number_with_commas(self):
        """Test extracting numbers with comma formatting."""
        config = {
            "evaluation_method": "test",
            "evaluation_params": {},
            "points": 10
        }
        evaluator = DummyEvaluator(config)
        
        assert evaluator.extract_number("1,000") == 1000.0
        assert evaluator.extract_number("1,234,567") == 1234567.0
        assert evaluator.extract_number("The value is 1,000.50") == 1000.50
        assert evaluator.extract_number("Price: $1,234.99") == 1234.99
    
    def test_extract_number_no_match(self):
        """Test extraction when no number is found."""
        config = {
            "evaluation_method": "test",
            "evaluation_params": {},
            "points": 10
        }
        evaluator = DummyEvaluator(config)
        
        assert evaluator.extract_number("no numbers here") is None
        assert evaluator.extract_number("") is None
    
    def test_calculate_similarity_identical(self):
        """Test similarity of identical strings."""
        config = {
            "evaluation_method": "test",
            "evaluation_params": {},
            "points": 10
        }
        evaluator = DummyEvaluator(config)
        
        similarity = evaluator.calculate_similarity("hello", "hello")
        assert similarity == 1.0
    
    def test_calculate_similarity_different(self):
        """Test similarity of different strings."""
        config = {
            "evaluation_method": "test",
            "evaluation_params": {},
            "points": 10
        }
        evaluator = DummyEvaluator(config)
        
        similarity = evaluator.calculate_similarity("hello", "world")
        assert 0.0 <= similarity < 1.0
    
    def test_calculate_similarity_close(self):
        """Test similarity of close strings."""
        config = {
            "evaluation_method": "test",
            "evaluation_params": {},
            "points": 10
        }
        evaluator = DummyEvaluator(config)
        
        # Single character difference
        similarity = evaluator.calculate_similarity("hello", "hallo")
        assert similarity >= 0.8
    
    def test_calculate_similarity_empty(self):
        """Test similarity with empty strings."""
        config = {
            "evaluation_method": "test",
            "evaluation_params": {},
            "points": 10
        }
        evaluator = DummyEvaluator(config)
        
        similarity1 = evaluator.calculate_similarity("", "")
        assert similarity1 == 1.0
        
        similarity2 = evaluator.calculate_similarity("hello", "")
        assert similarity2 == 0.0
    
    def test_calculate_similarity_case_sensitive(self):
        """Test similarity with case sensitivity."""
        config = {
            "evaluation_method": "test",
            "evaluation_params": {
                "case_insensitive": False
            },
            "points": 10
        }
        evaluator = DummyEvaluator(config)
        
        similarity = evaluator.calculate_similarity("Hello", "hello")
        assert similarity < 1.0
    
    def test_calculate_similarity_case_insensitive(self):
        """Test similarity with case insensitivity."""
        config = {
            "evaluation_method": "test",
            "evaluation_params": {
                "case_insensitive": True
            },
            "points": 10
        }
        evaluator = DummyEvaluator(config)
        
        similarity = evaluator.calculate_similarity("Hello", "hello")
        assert similarity == 1.0
    
    def test_format_result_basic(self):
        """Test basic result formatting."""
        config = {
            "evaluation_method": "test",
            "evaluation_params": {},
            "points": 10
        }
        evaluator = DummyEvaluator(config)
        
        result = evaluator.format_result(
            correct=True,
            score=10,
            explanation="Test passed",
            partial_credit=1.0
        )
        
        assert result["correct"] == True
        assert result["score"] == 10
        assert result["max_score"] == 10
        assert result["partial_credit"] == 1.0
        assert result["explanation"] == "Test passed"
        assert result["evaluation_method"] == "test"
        assert "metadata" in result
    
    def test_format_result_with_metadata(self):
        """Test result formatting with custom metadata."""
        config = {
            "evaluation_method": "test",
            "evaluation_params": {},
            "points": 10
        }
        evaluator = DummyEvaluator(config)
        
        custom_metadata = {"custom_key": "custom_value"}
        result = evaluator.format_result(
            correct=True,
            score=10,
            explanation="Test",
            partial_credit=1.0,
            metadata=custom_metadata
        )
        
        assert result["metadata"]["custom_key"] == "custom_value"
    
    def test_format_result_partial_credit(self):
        """Test result formatting with partial credit."""
        config = {
            "evaluation_method": "test",
            "evaluation_params": {},
            "points": 20
        }
        evaluator = DummyEvaluator(config)
        
        result = evaluator.format_result(
            correct=False,
            score=10,
            explanation="Partial match",
            partial_credit=0.5
        )
        
        assert result["correct"] == False
        assert result["score"] == 10
        assert result["max_score"] == 20
        assert result["partial_credit"] == 0.5


class TestEvaluatorFactory:
    """Test suite for EvaluatorFactory."""
    
    def test_factory_create_exact_match(self):
        """Test creating exact match evaluator."""
        config = {
            "evaluation_method": "exact_match",
            "expected_answer": "test",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(config)
        assert evaluator is not None
        assert evaluator.evaluation_method == "exact_match"
    
    def test_factory_create_fuzzy_match(self):
        """Test creating fuzzy match evaluator."""
        config = {
            "evaluation_method": "fuzzy_match",
            "expected_answer": "test",
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(config)
        assert evaluator is not None
        assert evaluator.evaluation_method == "fuzzy_match"
    
    def test_factory_create_numeric_match(self):
        """Test creating numeric match evaluator."""
        config = {
            "evaluation_method": "numeric_match",
            "expected_answer": 42,
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(config)
        assert evaluator is not None
        assert evaluator.evaluation_method == "numeric_match"
    
    def test_factory_create_semantic_match(self):
        """Test creating semantic match evaluator."""
        config = {
            "evaluation_method": "semantic_match",
            "evaluation_params": {
                "key_elements": ["test"]
            },
            "points": 10
        }
        
        evaluator = EvaluatorFactory.create_evaluator(config)
        assert evaluator is not None
        assert evaluator.evaluation_method == "semantic_match"
    
    def test_factory_unknown_method(self):
        """Test creating evaluator with unknown method."""
        config = {
            "evaluation_method": "unknown_method",
            "expected_answer": "test",
            "points": 10
        }
        
        try:
            EvaluatorFactory.create_evaluator(config)
            assert False, "Should have raised ValueError"
        except ValueError as e:
            assert "Unknown evaluation method" in str(e)
    
    def test_factory_default_method(self):
        """Test creating evaluator with default method."""
        config = {
            "expected_answer": "test",
            "points": 10
        }
        
        # Should default to exact_match
        evaluator = EvaluatorFactory.create_evaluator(config)
        assert evaluator.evaluation_method == "exact_match"
    
    def test_factory_register_custom_evaluator(self):
        """Test registering a custom evaluator."""
        
        class CustomEvaluator(BaseEvaluator):
            def evaluate(self, model_output: str, expected_answer):
                return {"correct": True, "score": 100}
        
        # Register custom evaluator
        EvaluatorFactory.register_evaluator("custom", CustomEvaluator)
        
        # Verify it's registered
        assert "custom" in EvaluatorFactory._evaluators
        
        # Create instance
        config = {
            "evaluation_method": "custom",
            "points": 100
        }
        evaluator = EvaluatorFactory.create_evaluator(config)
        assert isinstance(evaluator, CustomEvaluator)


class TestEvaluatorInitialization:
    """Test evaluator initialization and configuration."""
    
    def test_evaluator_init_basic(self):
        """Test basic evaluator initialization."""
        config = {
            "evaluation_method": "test",
            "points": 10
        }
        evaluator = DummyEvaluator(config)
        
        assert evaluator.task_config == config
        assert evaluator.evaluation_method == "test"
        assert evaluator.max_points == 10
    
    def test_evaluator_init_with_params(self):
        """Test evaluator initialization with evaluation params."""
        config = {
            "evaluation_method": "test",
            "evaluation_params": {
                "tolerance": 5,
                "case_insensitive": True
            },
            "points": 20
        }
        evaluator = DummyEvaluator(config)
        
        assert evaluator.evaluation_params["tolerance"] == 5
        assert evaluator.evaluation_params["case_insensitive"] == True
    
    def test_evaluator_init_defaults(self):
        """Test evaluator initialization with defaults."""
        config = {}
        evaluator = DummyEvaluator(config)
        
        assert evaluator.task_type == "unknown"
        assert evaluator.evaluation_method == "exact_match"
        assert evaluator.evaluation_params == {}
        assert evaluator.max_points == 100
    
    def test_evaluator_init_task_type(self):
        """Test evaluator initialization with task type."""
        config = {
            "task_type": "value_read",
            "evaluation_method": "numeric_match",
            "points": 15
        }
        evaluator = DummyEvaluator(config)
        
        assert evaluator.task_type == "value_read"


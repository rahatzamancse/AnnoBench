"""
Base evaluator class for AnnoBench tasks.
All specific evaluators should inherit from this class.
"""

from abc import ABC, abstractmethod
from typing import Any, Dict, Optional
import re


class BaseEvaluator(ABC):
    """Base class for all evaluators."""
    
    def __init__(self, task_config: Dict[str, Any]):
        """
        Initialize evaluator with task configuration.
        
        Args:
            task_config: Dictionary containing task configuration
        """
        self.task_config = task_config
        default_eval = "manual" if task_config.get("task_type") == "annotation" else "exact_match"
        self.evaluation_method = task_config.get("evaluation_method", default_eval)
        self.evaluation_params = task_config.get("evaluation_params", {})
        self.max_points = task_config.get("points", 100)
        
    @abstractmethod
    def evaluate(self, model_output: str, expected_answers: Any) -> Dict[str, Any]:
        """
        Evaluate model output against expected answers.
        
        Args:
            model_output: The output from the model
            expected_answers: List of acceptable answers
            
        Returns:
            Dictionary containing:
                - correct: bool indicating if answer is correct
                - score: float score (0 to max_points)
                - explanation: str explaining the evaluation
                - partial_credit: float (0 to 1) for partial correctness
        """
        pass
    
    @staticmethod
    def _normalize_expected_answers(expected_answers: Any) -> list:
        """Coerce expected_answers to a list of strings/values."""
        if isinstance(expected_answers, list):
            return expected_answers
        if isinstance(expected_answers, (str, int, float)):
            return [expected_answers]
        raise ValueError(f"Expected answers must be a list or scalar, got {type(expected_answers)}")

    def extract_answer(self, model_output: str) -> str:
        """
        Extract the actual answer from model output.
        Handles the "ANSWER: " format and other common patterns.
        
        Args:
            model_output: Raw output from the model
            
        Returns:
            Extracted answer text
        """
        if not isinstance(model_output, str):
            model_output = str(model_output)
        
        # First, try to extract "ANSWER: " format
        answer_pattern = r'ANSWER:\s*(.+?)(?:\n|$)'
        match = re.search(answer_pattern, model_output, re.IGNORECASE | re.MULTILINE)
        if match:
            return match.group(1).strip()
        
        # Try other common answer prefix patterns
        prefix_patterns = [
            r'(?:the\s+)?answer\s+is:?\s*(.+?)(?:\n|$)',
            r'(?:the\s+)?result\s+is:?\s*(.+?)(?:\n|$)',
            r'(?:the\s+)?response\s+is:?\s*(.+?)(?:\n|$)',
            r'result:\s*(.+?)(?:\n|$)',
            r'response:\s*(.+?)(?:\n|$)',
        ]
        
        for pattern in prefix_patterns:
            match = re.search(pattern, model_output.strip(), re.IGNORECASE | re.MULTILINE)
            if match:
                extracted = match.group(1).strip()
                # Clean up common prefixes from the extracted part
                extracted = re.sub(r'^(?:is|are|was|were|the|a|an)\s+', '', extracted, flags=re.IGNORECASE)
                return extracted
        
        # Try to extract content after "based on", "according to", etc. and get the last sentence
        # This handles cases like "Based on the chart, I can see it is a line chart."
        intro_pattern = r'(?:based on|according to|from|in)\s+(?:the\s+)?(?:chart|graph|data|image),?\s+(.+?)(?:\.|$)'
        match = re.search(intro_pattern, model_output.strip(), re.IGNORECASE | re.MULTILINE)
        if match:
            content = match.group(1).strip()
            # Extract the actual value after "is", "are", etc.
            value_pattern = r'(?:it\s+)?(?:is|are|shows?|indicates?|represents?)\s+(?:a|an|the)?\s*(.+?)(?:\.|$)'
            value_match = re.search(value_pattern, content, re.IGNORECASE)
            if value_match:
                return value_match.group(1).strip()
        
        # If no pattern matches, return the first non-empty line
        lines = [line.strip() for line in model_output.strip().split('\n') if line.strip()]
        if lines:
            return lines[0]
        
        # Fallback: return the whole output stripped
        return model_output.strip()
    
    def normalize_text(self, text: str) -> str:
        """
        Normalize text for comparison.
        
        Args:
            text: Input text
            
        Returns:
            Normalized text
        """
        if not isinstance(text, str):
            text = str(text)
            
        # Convert to lowercase if case_insensitive
        if self.evaluation_params.get("case_insensitive", False):
            text = text.lower()
        
        # Strip whitespace
        if self.evaluation_params.get("strip_whitespace", False):
            text = text.strip()
        
        # Remove punctuation
        if self.evaluation_params.get("strip_punctuation", False):
            text = re.sub(r'[^\w\s]', '', text)
        
        return text
    
    def extract_number(self, text: str) -> Optional[float]:
        """
        Extract first number from text.
        
        Args:
            text: Input text
            
        Returns:
            Extracted number or None if not found
        """
        # Try to find numbers in the text
        # Pattern order matters: more specific patterns first
        patterns = [
            r'[-+]?\d{1,3}(?:,\d{3})+(?:\.\d+)?',  # Match comma-formatted numbers (e.g., 1,000 or 1,234,567.89)
            r'[-+]?\d*\.?\d+',  # Match simple decimal numbers
        ]
        
        for pattern in patterns:
            match = re.search(pattern, str(text))
            if match:
                try:
                    num_str = match.group(0).replace(',', '')
                    return float(num_str)
                except ValueError:
                    continue
        
        return None
    
    def calculate_similarity(self, str1: str, str2: str) -> float:
        """
        Calculate similarity between two strings using Levenshtein distance.
        
        Args:
            str1: First string
            str2: Second string
            
        Returns:
            Similarity score between 0 and 1
        """
        str1 = self.normalize_text(str1)
        str2 = self.normalize_text(str2)
        
        if str1 == str2:
            return 1.0
        
        # Simple Levenshtein distance implementation
        if len(str1) < len(str2):
            str1, str2 = str2, str1
        
        if len(str2) == 0:
            return 0.0
        
        previous_row = range(len(str2) + 1)
        for i, c1 in enumerate(str1):
            current_row = [i + 1]
            for j, c2 in enumerate(str2):
                insertions = previous_row[j + 1] + 1
                deletions = current_row[j] + 1
                substitutions = previous_row[j] + (c1 != c2)
                current_row.append(min(insertions, deletions, substitutions))
            previous_row = current_row
        
        distance = previous_row[-1]
        max_len = max(len(str1), len(str2))
        
        return 1.0 - (distance / max_len)
    
    def format_result(self, correct: bool, score: float, 
                     explanation: str, partial_credit: float = 0.0,
                     metadata: Optional[Dict] = None) -> Dict[str, Any]:
        """
        Format evaluation result.
        
        Args:
            correct: Whether answer is correct
            score: Score achieved
            explanation: Explanation of evaluation
            partial_credit: Partial credit ratio
            metadata: Additional metadata
            
        Returns:
            Formatted result dictionary
        """
        return {
            "correct": correct,
            "score": score,
            "max_score": self.max_points,
            "partial_credit": partial_credit,
            "explanation": explanation,
            "evaluation_method": self.evaluation_method,
            "metadata": metadata or {}
        }


class EvaluatorFactory:
    """Factory for creating appropriate evaluators based on task type."""
    
    _evaluators = {}
    
    @classmethod
    def register_evaluator(cls, evaluation_method: str, evaluator_class):
        """Register an evaluator class for a specific method."""
        cls._evaluators[evaluation_method] = evaluator_class
    
    @classmethod
    def create_evaluator(cls, task_config: Dict[str, Any]) -> BaseEvaluator:
        """
        Create appropriate evaluator based on task configuration.
        
        Args:
            task_config: Task configuration dictionary
            
        Returns:
            Appropriate evaluator instance
        """
        default_eval = "manual" if task_config.get("task_type") == "annotation" else "exact_match"
        evaluation_method = task_config.get("evaluation_method", default_eval)
        
        evaluator_class = cls._evaluators.get(evaluation_method)
        if not evaluator_class:
            raise ValueError(f"Unknown evaluation method: {evaluation_method}")
        
        return evaluator_class(task_config)


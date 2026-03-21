"""
Exact match evaluator for AnnoBench tasks.
"""

from typing import Any, Dict
from .base_evaluator import BaseEvaluator, EvaluatorFactory


class ExactMatchEvaluator(BaseEvaluator):
    """Evaluator for exact string matching."""
    
    def evaluate(self, model_output: str, expected_answers: Any) -> Dict[str, Any]:
        """
        Evaluate using exact match (with optional normalization).
        
        Args:
            model_output: The output from the model
            expected_answers: List of acceptable answers
            
        Returns:
            Evaluation result dictionary
        """
        # Extract the actual answer from structured output
        extracted_output = self.extract_answer(model_output)
        expected_answers = self._normalize_expected_answers(expected_answers)
        
        # Normalize model output
        normalized_output = self.normalize_text(extracted_output)
        
        # Check against all acceptable answers
        for acceptable in expected_answers:
            normalized_acceptable = self.normalize_text(str(acceptable))
            
            if normalized_output == normalized_acceptable:
                return self.format_result(
                    correct=True,
                    score=1.0,
                    explanation=f"Exact match found: '{extracted_output}' matches '{acceptable}'",
                )
            
            if normalized_acceptable in normalized_output:
                return self.format_result(
                    correct=True,
                    score=1.0,
                    explanation=f"Match found: '{acceptable}' found in output '{extracted_output}'",
                )
        
        return self.format_result(
            correct=False,
            score=0.0,
            explanation=f"No match found. Output: '{extracted_output}', Expected one of: {expected_answers}",
        )


# Register this evaluator
EvaluatorFactory.register_evaluator("exact_match", ExactMatchEvaluator)


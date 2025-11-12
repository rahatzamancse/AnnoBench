"""
Exact match evaluator for ChartBench tasks.
"""

from typing import Any, Dict
from .base_evaluator import BaseEvaluator, EvaluatorFactory


class ExactMatchEvaluator(BaseEvaluator):
    """Evaluator for exact string matching."""
    
    def evaluate(self, model_output: str, expected_answer: Any) -> Dict[str, Any]:
        """
        Evaluate using exact match (with optional normalization).
        
        Args:
            model_output: The output from the model
            expected_answer: The expected correct answer
            
        Returns:
            Evaluation result dictionary
        """
        # Extract the actual answer from structured output
        extracted_output = self.extract_answer(model_output)
        
        # Get acceptable answers
        acceptable_answers = self.task_config.get("acceptable_answers", [expected_answer])
        if expected_answer not in acceptable_answers:
            acceptable_answers.append(expected_answer)
        
        # Normalize model output
        normalized_output = self.normalize_text(extracted_output)
        
        # Check against all acceptable answers
        for acceptable in acceptable_answers:
            normalized_acceptable = self.normalize_text(str(acceptable))
            
            if normalized_output == normalized_acceptable:
                return self.format_result(
                    correct=True,
                    score=self.max_points,
                    explanation=f"Exact match found: '{extracted_output}' matches '{acceptable}'",
                    partial_credit=1.0
                )
            
            # Also check if the acceptable answer is contained in the output
            if normalized_acceptable in normalized_output:
                return self.format_result(
                    correct=True,
                    score=self.max_points,
                    explanation=f"Match found: '{acceptable}' found in output '{extracted_output}'",
                    partial_credit=1.0
                )
        
        return self.format_result(
            correct=False,
            score=0.0,
            explanation=f"No match found. Output: '{extracted_output}', Expected one of: {acceptable_answers}",
            partial_credit=0.0
        )


# Register this evaluator
EvaluatorFactory.register_evaluator("exact_match", ExactMatchEvaluator)


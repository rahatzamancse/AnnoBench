"""
Numeric match evaluator for ChartBench tasks.
"""

from typing import Any, Dict
from .base_evaluator import BaseEvaluator, EvaluatorFactory


class NumericMatchEvaluator(BaseEvaluator):
    """Evaluator for numeric value matching with tolerance."""
    
    def evaluate(self, model_output: str, expected_answer: Any) -> Dict[str, Any]:
        """
        Evaluate using numeric matching with tolerance.
        
        Args:
            model_output: The output from the model
            expected_answer: The expected correct answer (numeric)
            
        Returns:
            Evaluation result dictionary
        """
        # Extract the actual answer from structured output
        extracted_output = self.extract_answer(model_output)
        
        # Extract expected value
        try:
            if isinstance(expected_answer, (int, float)):
                expected_value = float(expected_answer)
            else:
                expected_value = float(str(expected_answer).strip())
        except (ValueError, TypeError):
            return self.format_result(
                correct=False,
                score=0.0,
                explanation=f"Invalid expected answer format: {expected_answer}",
                partial_credit=0.0
            )
        
        # Extract model output value
        model_value = self.extract_number(extracted_output)
        
        if model_value is None:
            # Try direct conversion
            try:
                model_value = float(str(extracted_output).strip())
            except (ValueError, TypeError):
                return self.format_result(
                    correct=False,
                    score=0.0,
                    explanation=f"Could not extract numeric value from: '{extracted_output}'",
                    partial_credit=0.0
                )
        
        # Get tolerance settings
        tolerance = self.evaluation_params.get("tolerance", 0)
        tolerance_type = self.evaluation_params.get("tolerance_type", "absolute")
        
        # Calculate difference
        diff = abs(model_value - expected_value)
        
        if tolerance_type == "absolute":
            within_tolerance = diff <= tolerance
            tolerance_desc = f"±{tolerance}"
        elif tolerance_type == "relative":
            # Relative tolerance as percentage
            rel_diff = diff / abs(expected_value) if expected_value != 0 else diff
            within_tolerance = rel_diff <= tolerance
            tolerance_desc = f"±{tolerance*100}%"
        else:
            within_tolerance = diff == 0
            tolerance_desc = "exact"
        
        if within_tolerance:
            # Calculate partial credit based on how close the answer is
            if diff == 0:
                partial_credit = 1.0
            elif tolerance > 0:
                if tolerance_type == "absolute":
                    partial_credit = 1.0 - (diff / (tolerance * 2))
                else:
                    rel_diff = diff / abs(expected_value) if expected_value != 0 else diff
                    partial_credit = 1.0 - (rel_diff / (tolerance * 2))
                partial_credit = max(0.5, min(1.0, partial_credit))  # At least 50% if within tolerance
            else:
                partial_credit = 1.0
            
            score = self.max_points * partial_credit
            
            return self.format_result(
                correct=True,
                score=score,
                explanation=f"Numeric match within tolerance {tolerance_desc}: {model_value} ≈ {expected_value} (diff: {diff:.2f})",
                partial_credit=partial_credit,
                metadata={"extracted_value": model_value, "difference": diff}
            )
        else:
            return self.format_result(
                correct=False,
                score=0.0,
                explanation=f"Numeric value outside tolerance {tolerance_desc}: {model_value} vs {expected_value} (diff: {diff:.2f})",
                partial_credit=0.0,
                metadata={"extracted_value": model_value, "difference": diff}
            )


# Register this evaluator
EvaluatorFactory.register_evaluator("numeric_match", NumericMatchEvaluator)


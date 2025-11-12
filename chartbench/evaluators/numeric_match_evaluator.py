"""
Numeric match evaluator for ChartBench tasks.
"""

from typing import Any, Dict
from .base_evaluator import BaseEvaluator, EvaluatorFactory


class NumericMatchEvaluator(BaseEvaluator):
    """Evaluator for numeric value matching with tolerance."""
    
    def evaluate(self, model_output: str, expected_answers: Any) -> Dict[str, Any]:
        """
        Evaluate using numeric matching with tolerance.
        
        Args:
            model_output: The output from the model
            expected_answers: Expected answer (numeric value or list containing numeric values)
            
        Returns:
            Evaluation result dictionary
        """
        # Extract the actual answer from structured output
        extracted_output = self.extract_answer(model_output)
        
        # Extract model output value first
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
        
        # Ensure expected_answers is a list
        if not isinstance(expected_answers, list):
            expected_answers = [expected_answers]
        
        # Convert all expected answers to numeric values and find the closest one
        expected_values = []
        for answer in expected_answers:
            try:
                if isinstance(answer, (int, float)):
                    expected_values.append(float(answer))
                else:
                    # Try to extract number from string
                    num = self.extract_number(str(answer))
                    if num is not None:
                        expected_values.append(num)
                    else:
                        # Try direct conversion
                        expected_values.append(float(str(answer).strip()))
            except (ValueError, TypeError):
                # Skip invalid expected answers
                continue
        
        if not expected_values:
            return self.format_result(
                correct=False,
                score=0.0,
                explanation=f"No valid numeric expected answers found in: {expected_answers}",
                partial_credit=0.0
            )
        
        # Find the closest expected value to the model output
        closest_expected = min(expected_values, key=lambda x: abs(x - model_value))
        expected_value = closest_expected
        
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
            
            explanation = f"Numeric match within tolerance {tolerance_desc}: {model_value} ≈ {expected_value} (diff: {diff:.2f})"
            if len(expected_values) > 1:
                explanation += f" [closest of {len(expected_values)} expected values]"
            
            return self.format_result(
                correct=True,
                score=score,
                explanation=explanation,
                partial_credit=partial_credit,
                metadata={
                    "extracted_value": model_value, 
                    "difference": diff,
                    "closest_expected": expected_value,
                    "all_expected_values": expected_values
                }
            )
        else:
            explanation = f"Numeric value outside tolerance {tolerance_desc}: {model_value} vs {expected_value} (diff: {diff:.2f})"
            if len(expected_values) > 1:
                explanation += f" [closest of {len(expected_values)} expected values]"
            
            return self.format_result(
                correct=False,
                score=0.0,
                explanation=explanation,
                partial_credit=0.0,
                metadata={
                    "extracted_value": model_value, 
                    "difference": diff,
                    "closest_expected": expected_value,
                    "all_expected_values": expected_values
                }
            )


# Register this evaluator
EvaluatorFactory.register_evaluator("numeric_match", NumericMatchEvaluator)


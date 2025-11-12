"""
Fuzzy match evaluator for ChartBench tasks.
"""

from typing import Any, Dict
from .base_evaluator import BaseEvaluator, EvaluatorFactory


class FuzzyMatchEvaluator(BaseEvaluator):
    """Evaluator for fuzzy string matching using similarity scores."""
    
    def evaluate(self, model_output: str, expected_answers: Any) -> Dict[str, Any]:
        """
        Evaluate using fuzzy matching based on string similarity.
        
        Args:
            model_output: The output from the model
            expected_answers: List of acceptable answers
            
        Returns:
            Evaluation result dictionary
        """
        # Extract the actual answer from structured output
        extracted_output = self.extract_answer(model_output)
        
        # Ensure expected_answers is a list
        if not isinstance(expected_answers, list):
            if isinstance(expected_answers, str):
                expected_answers = [expected_answers]
            else:
                raise ValueError(f"Expected answers must be a list or a string, got {type(expected_answers)}")

        # Get minimum similarity threshold
        min_similarity = self.evaluation_params.get("min_similarity", 0.8)
        
        # Calculate similarity with each acceptable answer
        best_similarity = 0.0
        best_match = None
        
        for acceptable in expected_answers:
            similarity = self.calculate_similarity(extracted_output, str(acceptable))
            if similarity > best_similarity:
                best_similarity = similarity
                best_match = acceptable
        
        # Determine if match is good enough
        if best_similarity >= min_similarity:
            # Calculate score with partial credit based on similarity
            partial_credit = best_similarity
            score = self.max_points * partial_credit
            
            return self.format_result(
                correct=True,
                score=score,
                explanation=f"Fuzzy match (similarity: {best_similarity:.2f}): '{extracted_output}' ≈ '{best_match}'",
                partial_credit=partial_credit,
                metadata={"best_match": best_match, "similarity": best_similarity}
            )
        else:
            # Check if partial credit is allowed
            allow_partial = self.evaluation_params.get("allow_partial_credit", True)
            
            if allow_partial and best_similarity >= 0.5:
                # Give some partial credit for close attempts
                partial_credit = best_similarity * 0.5  # Half credit for close attempts
                score = self.max_points * partial_credit
                
                return self.format_result(
                    correct=False,
                    score=score,
                    explanation=f"Partial match (similarity: {best_similarity:.2f}): '{extracted_output}' somewhat matches '{best_match}'",
                    partial_credit=partial_credit,
                    metadata={"best_match": best_match, "similarity": best_similarity}
                )
            else:
                return self.format_result(
                    correct=False,
                    score=0.0,
                    explanation=f"No match (similarity: {best_similarity:.2f}): '{extracted_output}' vs '{best_match}'",
                    partial_credit=0.0,
                    metadata={"best_match": best_match, "similarity": best_similarity}
                )


# Register this evaluator
EvaluatorFactory.register_evaluator("fuzzy_match", FuzzyMatchEvaluator)


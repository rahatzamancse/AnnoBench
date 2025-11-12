"""
Semantic match evaluator for ChartBench tasks.
Evaluates based on presence of key elements and semantic understanding.
"""

from typing import Any, Dict
from .base_evaluator import BaseEvaluator, EvaluatorFactory


class SemanticMatchEvaluator(BaseEvaluator):
    """Evaluator for semantic matching based on key elements."""
    
    def evaluate(self, model_output: str, expected_answers: Any) -> Dict[str, Any]:
        """
        Evaluate based on presence of key semantic elements.
        
        Args:
            model_output: The output from the model
            expected_answers: List of acceptable answers
            
        Returns:
            Evaluation result dictionary
        """
        # Get key elements that should be present
        key_elements = self.evaluation_params.get("key_elements", [])
        require_order = self.evaluation_params.get("require_order", False)
        allow_partial = self.evaluation_params.get("partial_credit", True)
        
        if not key_elements:
            # Fall back to fuzzy matching if no key elements specified
            # Extract the actual answer from structured output
            extracted_output = self.extract_answer(model_output)
            
            # Ensure expected_answers is a list
            if not isinstance(expected_answers, list):
                if isinstance(expected_answers, str):
                    expected_answers = [expected_answers]
                else:
                    raise ValueError(f"Expected answers must be a list or a string, got {type(expected_answers)}")
            
            normalized_output = self.normalize_text(extracted_output)
            
            for acceptable in expected_answers:
                normalized_acceptable = self.normalize_text(str(acceptable))
                if normalized_acceptable in normalized_output or \
                   self.calculate_similarity(normalized_output, normalized_acceptable) >= 0.7:
                    return self.format_result(
                        correct=True,
                        score=self.max_points,
                        explanation="Semantic match found: output contains expected content",
                        partial_credit=1.0
                    )
            
            return self.format_result(
                correct=False,
                score=0.0,
                explanation="No semantic match found in output",
                partial_credit=0.0
            )
        
        # When searching for key elements, use the full model output
        # (not extracted answer) to find all semantic elements
        normalized_output = self.normalize_text(model_output)
        
        # Track which elements were found
        found_elements = []
        missing_elements = []
        element_positions = []
        
        for element in key_elements:
            normalized_element = self.normalize_text(str(element))
            
            # Check if element is in the output
            position = normalized_output.find(normalized_element)
            
            if position >= 0:
                found_elements.append(element)
                element_positions.append(position)
            else:
                # Try fuzzy matching for this element
                if self.calculate_similarity(normalized_output, normalized_element) >= 0.6:
                    found_elements.append(element)
                    element_positions.append(normalized_output.find(normalized_element.split()[0]))
                else:
                    missing_elements.append(element)
        
        # Calculate score based on found elements
        found_ratio = len(found_elements) / len(key_elements) if key_elements else 0
        
        # Check order if required
        order_correct = True
        if require_order and len(element_positions) > 1:
            order_correct = all(element_positions[i] <= element_positions[i+1] 
                              for i in range(len(element_positions)-1))
        
        # Calculate final score
        if found_ratio == 1.0 and order_correct:
            # Perfect match
            return self.format_result(
                correct=True,
                score=self.max_points,
                explanation=f"All key elements found in correct order: {found_elements}",
                partial_credit=1.0,
                metadata={"found_elements": found_elements, "order_correct": order_correct}
            )
        elif found_ratio >= 0.8 and (not require_order or order_correct):
            # Most elements found
            partial_credit = found_ratio
            score = self.max_points * partial_credit
            
            return self.format_result(
                correct=True,
                score=score,
                explanation=f"Most key elements found ({len(found_elements)}/{len(key_elements)}): {found_elements}",
                partial_credit=partial_credit,
                metadata={"found_elements": found_elements, "missing_elements": missing_elements}
            )
        elif allow_partial and found_ratio > 0:
            # Some elements found, give partial credit
            partial_credit = found_ratio * 0.7  # Max 70% for incomplete answers
            score = self.max_points * partial_credit
            
            return self.format_result(
                correct=False,
                score=score,
                explanation=f"Partial match: found {len(found_elements)}/{len(key_elements)} elements. Missing: {missing_elements}",
                partial_credit=partial_credit,
                metadata={"found_elements": found_elements, "missing_elements": missing_elements}
            )
        else:
            return self.format_result(
                correct=False,
                score=0.0,
                explanation=f"Insufficient elements found. Missing: {missing_elements}",
                partial_credit=0.0,
                metadata={"found_elements": found_elements, "missing_elements": missing_elements}
            )


# Register this evaluator
EvaluatorFactory.register_evaluator("semantic_match", SemanticMatchEvaluator)


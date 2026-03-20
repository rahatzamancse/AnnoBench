"""
Manual Evaluator for AnnoBench.

Provides a human-in-the-loop evaluation mechanism where users can score
benchmark task results manually. Supports various question types for
flexible evaluation workflows.
"""

from abc import ABC
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional, Union
import re

from .base_evaluator import BaseEvaluator, EvaluatorFactory
from ..scoring_rubrics import get_rubric


class QuestionType(Enum):
    """Supported question types for manual evaluation."""
    SLIDER = "slider"  # Slider with custom range and steps
    TEXT = "text"  # Free-form text answer
    NUMBER = "number"  # Numeric value input
    REGEX = "regex"  # Text validated against regex pattern
    MULTIPLE_CHOICE = "multiple_choice"  # Multiple selection (checkboxes)
    SINGLE_CHOICE = "single_choice"  # Single selection (radio buttons)


@dataclass
class SliderConfig:
    """Configuration for slider question type."""
    min_value: float = 0.0
    max_value: float = 10.0
    step: float = 1.0
    default_value: Optional[float] = None
    labels: Optional[Dict[float, str]] = None  # Value -> Label mapping
    show_value: bool = True

    def to_dict(self) -> Dict[str, Any]:
        return {
            "type": QuestionType.SLIDER.value,
            "min_value": self.min_value,
            "max_value": self.max_value,
            "step": self.step,
            "default_value": self.default_value,
            "labels": self.labels,
            "show_value": self.show_value,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "SliderConfig":
        return cls(
            min_value=data.get("min_value", 0.0),
            max_value=data.get("max_value", 10.0),
            step=data.get("step", 1.0),
            default_value=data.get("default_value"),
            labels=data.get("labels"),
            show_value=data.get("show_value", True),
        )


@dataclass
class TextConfig:
    """Configuration for text answer question type."""
    placeholder: str = "Enter your answer..."
    max_length: Optional[int] = None
    multiline: bool = False
    required: bool = True

    def to_dict(self) -> Dict[str, Any]:
        return {
            "type": QuestionType.TEXT.value,
            "placeholder": self.placeholder,
            "max_length": self.max_length,
            "multiline": self.multiline,
            "required": self.required,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "TextConfig":
        return cls(
            placeholder=data.get("placeholder", "Enter your answer..."),
            max_length=data.get("max_length"),
            multiline=data.get("multiline", False),
            required=data.get("required", True),
        )


@dataclass
class NumberConfig:
    """Configuration for numeric answer question type."""
    min_value: Optional[float] = None
    max_value: Optional[float] = None
    step: Optional[float] = None
    decimal_places: Optional[int] = None
    placeholder: str = "Enter a number..."
    required: bool = True

    def to_dict(self) -> Dict[str, Any]:
        return {
            "type": QuestionType.NUMBER.value,
            "min_value": self.min_value,
            "max_value": self.max_value,
            "step": self.step,
            "decimal_places": self.decimal_places,
            "placeholder": self.placeholder,
            "required": self.required,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "NumberConfig":
        return cls(
            min_value=data.get("min_value"),
            max_value=data.get("max_value"),
            step=data.get("step"),
            decimal_places=data.get("decimal_places"),
            placeholder=data.get("placeholder", "Enter a number..."),
            required=data.get("required", True),
        )


@dataclass
class RegexConfig:
    """Configuration for regex-validated text answer."""
    pattern: str  # Regex pattern for validation
    error_message: str = "Invalid format"
    placeholder: str = "Enter your answer..."
    required: bool = True

    def to_dict(self) -> Dict[str, Any]:
        return {
            "type": QuestionType.REGEX.value,
            "pattern": self.pattern,
            "error_message": self.error_message,
            "placeholder": self.placeholder,
            "required": self.required,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "RegexConfig":
        return cls(
            pattern=data.get("pattern", ".*"),
            error_message=data.get("error_message", "Invalid format"),
            placeholder=data.get("placeholder", "Enter your answer..."),
            required=data.get("required", True),
        )


@dataclass
class ChoiceOption:
    """A single option for choice questions."""
    value: str
    label: str
    description: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "value": self.value,
            "label": self.label,
            "description": self.description,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "ChoiceOption":
        return cls(
            value=data.get("value", ""),
            label=data.get("label", ""),
            description=data.get("description"),
        )


@dataclass
class MultipleChoiceConfig:
    """Configuration for multiple choice (checkbox) question type."""
    options: List[ChoiceOption] = field(default_factory=list)
    min_selections: int = 0
    max_selections: Optional[int] = None
    required: bool = False

    def to_dict(self) -> Dict[str, Any]:
        return {
            "type": QuestionType.MULTIPLE_CHOICE.value,
            "options": [o.to_dict() for o in self.options],
            "min_selections": self.min_selections,
            "max_selections": self.max_selections,
            "required": self.required,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "MultipleChoiceConfig":
        options = [
            ChoiceOption.from_dict(o) if isinstance(o, dict) else ChoiceOption(value=str(o), label=str(o))
            for o in data.get("options", [])
        ]
        return cls(
            options=options,
            min_selections=data.get("min_selections", 0),
            max_selections=data.get("max_selections"),
            required=data.get("required", False),
        )


@dataclass
class SingleChoiceConfig:
    """Configuration for single choice (radio button) question type."""
    options: List[ChoiceOption] = field(default_factory=list)
    default_value: Optional[str] = None
    required: bool = True

    def to_dict(self) -> Dict[str, Any]:
        return {
            "type": QuestionType.SINGLE_CHOICE.value,
            "options": [o.to_dict() for o in self.options],
            "default_value": self.default_value,
            "required": self.required,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "SingleChoiceConfig":
        options = [
            ChoiceOption.from_dict(o) if isinstance(o, dict) else ChoiceOption(value=str(o), label=str(o))
            for o in data.get("options", [])
        ]
        return cls(
            options=options,
            default_value=data.get("default_value"),
            required=data.get("required", True),
        )


# Type alias for all config types
QuestionConfig = Union[
    SliderConfig,
    TextConfig,
    NumberConfig,
    RegexConfig,
    MultipleChoiceConfig,
    SingleChoiceConfig,
]


def parse_question_config(data: Dict[str, Any]) -> QuestionConfig:
    """Parse a question configuration dictionary into the appropriate config object."""
    question_type = data.get("type", QuestionType.SLIDER.value)
    
    if question_type == QuestionType.SLIDER.value:
        return SliderConfig.from_dict(data)
    elif question_type == QuestionType.TEXT.value:
        return TextConfig.from_dict(data)
    elif question_type == QuestionType.NUMBER.value:
        return NumberConfig.from_dict(data)
    elif question_type == QuestionType.REGEX.value:
        return RegexConfig.from_dict(data)
    elif question_type == QuestionType.MULTIPLE_CHOICE.value:
        return MultipleChoiceConfig.from_dict(data)
    elif question_type == QuestionType.SINGLE_CHOICE.value:
        return SingleChoiceConfig.from_dict(data)
    else:
        # Default to slider for unknown types
        return SliderConfig.from_dict(data)


@dataclass
class ManualQuestion:
    """
    A single question for manual evaluation.
    
    Questions can be of various types and are displayed to the user
    during the manual evaluation process.
    """
    id: str  # Unique identifier for the question
    label: str  # Question text displayed to user
    config: QuestionConfig  # Question type-specific configuration
    weight: float = 1.0  # Weight for scoring (for questions contributing to score)
    help_text: Optional[str] = None  # Additional help text
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "label": self.label,
            "config": self.config.to_dict(),
            "weight": self.weight,
            "help_text": self.help_text,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "ManualQuestion":
        config_data = data.get("config", {"type": "slider"})
        config = parse_question_config(config_data)
        return cls(
            id=data.get("id", ""),
            label=data.get("label", ""),
            config=config,
            weight=data.get("weight", 1.0),
            help_text=data.get("help_text"),
        )


@dataclass
class ManualEvaluationResponse:
    """
    User's response to manual evaluation questions.
    """
    question_id: str
    value: Any  # The user's answer (type depends on question type)
    timestamp: Optional[str] = None  # ISO timestamp when answered
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "question_id": self.question_id,
            "value": self.value,
            "timestamp": self.timestamp,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "ManualEvaluationResponse":
        return cls(
            question_id=data.get("question_id", ""),
            value=data.get("value"),
            timestamp=data.get("timestamp"),
        )


@dataclass
class ManualEvaluationResult:
    """
    Complete manual evaluation result for a task.
    """
    responses: List[ManualEvaluationResponse]
    score: float  # Computed score (0-10 scale normalized to task points)
    max_score: float
    submitted_at: str  # ISO timestamp
    evaluator_id: Optional[str] = None  # Optional evaluator identifier
    notes: Optional[str] = None  # Optional notes from evaluator
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "responses": [r.to_dict() for r in self.responses],
            "score": self.score,
            "max_score": self.max_score,
            "submitted_at": self.submitted_at,
            "evaluator_id": self.evaluator_id,
            "notes": self.notes,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "ManualEvaluationResult":
        return cls(
            responses=[
                ManualEvaluationResponse.from_dict(r)
                for r in data.get("responses", [])
            ],
            score=data.get("score", 0.0),
            max_score=data.get("max_score", 100.0),
            submitted_at=data.get("submitted_at", ""),
            evaluator_id=data.get("evaluator_id"),
            notes=data.get("notes"),
        )


class ManualEvaluator(BaseEvaluator):
    """
    Manual evaluator for human-in-the-loop evaluation.
    
    By default, provides a 0-10 slider for overall quality scoring.
    Can be extended or configured with custom questions for more
    detailed evaluation workflows.
    
    Usage in task specification:
    ```json
    {
        "evaluation_method": "manual",
        "evaluation_params": {
            "questions": [
                {
                    "id": "quality",
                    "label": "Overall quality of the output",
                    "config": {
                        "type": "slider",
                        "min_value": 0,
                        "max_value": 10,
                        "step": 1
                    },
                    "weight": 1.0
                }
            ]
        }
    }
    ```
    """
    
    @classmethod
    def from_task_metadata(cls, metadata: dict, evaluation: dict | None = None, task_type: str = "qa") -> "ManualEvaluator":
        """Create a ManualEvaluator from task metadata and optional evaluation dict."""
        return cls({
            "evaluation_method": "manual",
            "evaluation_params": metadata.get("manual_evaluation_params", {}),
            "points": metadata.get("points", evaluation.get("max_score", 100) if evaluation else 100),
            "task_type": task_type,
        })

    @staticmethod
    def questions_from_rubric(task_type: str) -> List["ManualQuestion"]:
        """Build ManualQuestion list from the centralized scoring rubric."""
        rubric = get_rubric(task_type)
        questions = []
        for entry in rubric:
            keyword = entry["keyword"]
            total = entry["total_score"]
            questions.append(ManualQuestion(
                id=keyword.lower().replace(" ", "_"),
                label=entry["question"],
                config=SliderConfig(
                    min_value=0.0,
                    max_value=float(total),
                    step=1.0,
                    default_value=float(total) / 2,
                    labels={0: "Poor", total / 2: "Average", total: "Excellent"},
                ),
                weight=1.0,
                help_text=f"Score for: {keyword}",
            ))
        return questions

    def __init__(self, task_config: Dict[str, Any]):
        super().__init__(task_config)

        questions_config = self.evaluation_params.get("questions", [])
        if questions_config:
            self.questions = [
                ManualQuestion.from_dict(q) for q in questions_config
            ]
        else:
            task_type = task_config.get("task_type", "qa")
            self.questions = self.questions_from_rubric(task_type)
    
    def get_questions(self) -> List[Dict[str, Any]]:
        """
        Get the questions for manual evaluation.
        
        Returns:
            List of question dictionaries for frontend rendering.
        """
        return [q.to_dict() for q in self.questions]
    
    def validate_response(
        self,
        response: ManualEvaluationResponse,
    ) -> tuple[bool, Optional[str]]:
        """
        Validate a single response against its question configuration.
        
        Args:
            response: The user's response to validate.
            
        Returns:
            Tuple of (is_valid, error_message).
        """
        # Find the question for this response
        question = next(
            (q for q in self.questions if q.id == response.question_id),
            None,
        )
        if not question:
            return False, f"Unknown question: {response.question_id}"
        
        config = question.config
        value = response.value
        
        if isinstance(config, SliderConfig):
            if not isinstance(value, (int, float)):
                return False, "Slider value must be a number"
            if value < config.min_value or value > config.max_value:
                return False, f"Value must be between {config.min_value} and {config.max_value}"
                
        elif isinstance(config, TextConfig):
            if config.required and (value is None or str(value).strip() == ""):
                return False, "This field is required"
            if config.max_length and len(str(value)) > config.max_length:
                return False, f"Maximum length is {config.max_length} characters"
                
        elif isinstance(config, NumberConfig):
            if config.required and value is None:
                return False, "This field is required"
            if value is not None:
                try:
                    num_value = float(value)
                    if config.min_value is not None and num_value < config.min_value:
                        return False, f"Value must be at least {config.min_value}"
                    if config.max_value is not None and num_value > config.max_value:
                        return False, f"Value must be at most {config.max_value}"
                except (ValueError, TypeError):
                    return False, "Must be a valid number"
                    
        elif isinstance(config, RegexConfig):
            if config.required and (value is None or str(value).strip() == ""):
                return False, "This field is required"
            if value and not re.match(config.pattern, str(value)):
                return False, config.error_message
                
        elif isinstance(config, MultipleChoiceConfig):
            if not isinstance(value, list):
                return False, "Must be a list of selected values"
            valid_values = {o.value for o in config.options}
            for v in value:
                if v not in valid_values:
                    return False, f"Invalid option: {v}"
            if len(value) < config.min_selections:
                return False, f"Select at least {config.min_selections} options"
            if config.max_selections and len(value) > config.max_selections:
                return False, f"Select at most {config.max_selections} options"
                
        elif isinstance(config, SingleChoiceConfig):
            if config.required and (value is None or str(value).strip() == ""):
                return False, "This field is required"
            if value:
                valid_values = {o.value for o in config.options}
                if value not in valid_values:
                    return False, f"Invalid option: {value}"
        
        return True, None
    
    def validate_responses(
        self,
        responses: List[ManualEvaluationResponse],
    ) -> tuple[bool, List[str]]:
        """
        Validate all responses.
        
        Args:
            responses: List of user responses.
            
        Returns:
            Tuple of (all_valid, list_of_errors).
        """
        errors = []
        for response in responses:
            is_valid, error = self.validate_response(response)
            if not is_valid:
                errors.append(f"{response.question_id}: {error}")
        return len(errors) == 0, errors
    
    def compute_score(
        self,
        responses: List[ManualEvaluationResponse],
    ) -> float:
        """
        Compute the score from manual evaluation responses.
        
        The score is computed as a weighted average of slider/number
        responses, normalized to the task's max_points.
        
        Args:
            responses: List of validated responses.
            
        Returns:
            Computed score (0 to max_points).
        """
        total_weight = 0.0
        weighted_sum = 0.0
        
        for response in responses:
            question = next(
                (q for q in self.questions if q.id == response.question_id),
                None,
            )
            if not question:
                continue
            
            config = question.config
            
            # Only slider and number types contribute to score
            if isinstance(config, SliderConfig):
                # Normalize to 0-1 range
                range_size = config.max_value - config.min_value
                if range_size > 0:
                    normalized = (float(response.value) - config.min_value) / range_size
                else:
                    normalized = 0.5
                weighted_sum += normalized * question.weight
                total_weight += question.weight
                
            elif isinstance(config, NumberConfig):
                # For number inputs, assume the value is already in a meaningful range
                # If min/max are set, normalize; otherwise, use value directly
                if config.min_value is not None and config.max_value is not None:
                    range_size = config.max_value - config.min_value
                    if range_size > 0:
                        normalized = (float(response.value) - config.min_value) / range_size
                    else:
                        normalized = 0.5
                else:
                    # Assume 0-10 range if not specified
                    normalized = min(max(float(response.value) / 10.0, 0.0), 1.0)
                weighted_sum += normalized * question.weight
                total_weight += question.weight
        
        if total_weight == 0:
            return self.max_points * 0.5  # Default to 50% if no scoring questions
        
        normalized_score = weighted_sum / total_weight
        return normalized_score * self.max_points
    
    def evaluate(
        self,
        model_output: str,
        expected_answers: Any,
    ) -> Dict[str, Any]:
        """
        Return a pending manual evaluation result.
        
        This method returns a placeholder result indicating that
        manual evaluation is required. The actual evaluation happens
        when the user submits their responses via the API.
        
        Args:
            model_output: The model's output (not used for manual eval).
            expected_answers: Expected answers (not used for manual eval).
            
        Returns:
            Dictionary indicating pending manual evaluation.
        """
        return {
            "correct": False,
            "score": 0,
            "max_score": self.max_points,
            "partial_credit": 0.0,
            "explanation": "Manual evaluation pending",
            "evaluation_method": "manual",
            "manual_evaluation_required": True,
            "manual_evaluation_questions": self.get_questions(),
            "manual_evaluation_result": None,
        }
    
    def evaluate_with_responses(
        self,
        responses: List[Dict[str, Any]],
        evaluator_id: Optional[str] = None,
        notes: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Evaluate using submitted manual responses.
        
        Args:
            responses: List of response dictionaries.
            evaluator_id: Optional identifier for the evaluator.
            notes: Optional notes from the evaluator.
            
        Returns:
            Complete evaluation result dictionary.
        """
        from datetime import datetime
        
        parsed_responses = [
            ManualEvaluationResponse.from_dict(r) for r in responses
        ]
        
        # Validate responses
        is_valid, errors = self.validate_responses(parsed_responses)
        if not is_valid:
            return {
                "correct": False,
                "score": 0,
                "max_score": self.max_points,
                "partial_credit": 0.0,
                "explanation": f"Invalid responses: {'; '.join(errors)}",
                "evaluation_method": "manual",
                "manual_evaluation_required": True,
                "manual_evaluation_questions": self.get_questions(),
                "manual_evaluation_result": None,
                "validation_errors": errors,
            }
        
        # Compute score
        score = self.compute_score(parsed_responses)
        
        # Create result
        result = ManualEvaluationResult(
            responses=parsed_responses,
            score=score,
            max_score=self.max_points,
            submitted_at=datetime.utcnow().isoformat(),
            evaluator_id=evaluator_id,
            notes=notes,
        )
        
        # Determine correctness based on score threshold
        threshold = self.evaluation_params.get("pass_threshold", 0.6)
        normalized_score = score / self.max_points if self.max_points > 0 else 0
        correct = normalized_score >= threshold
        
        return {
            "correct": correct,
            "score": score,
            "max_score": self.max_points,
            "partial_credit": normalized_score,
            "explanation": f"Manual evaluation score: {score:.1f}/{self.max_points}",
            "evaluation_method": "manual",
            "manual_evaluation_required": False,
            "manual_evaluation_questions": self.get_questions(),
            "manual_evaluation_result": result.to_dict(),
        }


# Register the evaluator
EvaluatorFactory.register_evaluator("manual", ManualEvaluator)


def get_default_manual_evaluator_config(task_type: str = "qa") -> Dict[str, Any]:
    """Get the default manual evaluator configuration for a given task type."""
    return {
        "evaluation_method": "manual",
        "evaluation_params": {
            "questions": [
                q.to_dict()
                for q in ManualEvaluator.questions_from_rubric(task_type)
            ],
        },
    }

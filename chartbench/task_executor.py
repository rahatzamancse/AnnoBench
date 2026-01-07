"""
Task execution logic shared between CLI and API.

This module provides the TaskExecutor class which handles:
- Preparing chart inputs for the model
- Running tasks with the LLM runner
- Evaluating model responses
- Creating TaskResult objects
"""

import time
import traceback
from dataclasses import dataclass, field
from typing import Any, Callable

from .dataset_manager import DatasetManager, INPUT_TYPE_FILES
from .evaluators import EvaluatorFactory
from .result_manager import TaskResult
from .evaluators.annotation.annotation_renderer import render_annotations_from_text


@dataclass
class TaskExecutorConfig:
    """Configuration for task execution."""
    
    # Input types to use (None means all available)
    input_types: list[str] | None = None
    
    # Evaluation settings
    allow_partial_credit: bool = True
    
    # Whether to save detailed task info in metadata
    save_detailed: bool = True
    
    # System prompt to use
    system_prompt: str | None = None
    
    # Callback for logging/progress updates
    on_warning: Callable[[str], None] | None = None
    on_error: Callable[[str], None] | None = None


@dataclass
class TaskExecutionResult:
    """Result of executing a single task."""
    
    task_result: TaskResult
    
    # Additional info for API/UI use
    processing_steps: list[dict[str, Any]] | None = None
    rendered_image_path: str | None = None


class TaskExecutor:
    """
    Executes benchmark tasks with an LLM runner.
    
    This class encapsulates the common logic for running tasks that is shared
    between the CLI (chartbench.py) and API (api.py).
    """
    
    def __init__(
        self,
        dataset: DatasetManager,
        config: TaskExecutorConfig | None = None,
    ):
        """
        Initialize the TaskExecutor.
        
        Args:
            dataset: DatasetManager instance for accessing chart data.
            config: Configuration for task execution.
        """
        self.dataset = dataset
        self.config = config or TaskExecutorConfig()
    
    def _log_warning(self, message: str) -> None:
        """Log a warning message."""
        if self.config.on_warning:
            self.config.on_warning(message)
        else:
            print(f"Warning: {message}")
    
    def _log_error(self, message: str) -> None:
        """Log an error message."""
        if self.config.on_error:
            self.config.on_error(message)
        else:
            print(f"Error: {message}")
    
    def prepare_inputs(
        self,
        chart_id: str,
        task_type: str,
        runner_supports_vision: bool,
        runner_model_name: str,
    ) -> tuple[str | None, list[dict[str, str]], str | None, dict[str, Any]]:
        """
        Prepare inputs for a task.
        
        Args:
            chart_id: Chart identifier.
            task_type: Type of task (qa, annotation, etc.).
            runner_supports_vision: Whether the runner supports vision.
            runner_model_name: Name of the model (for error messages).
        
        Returns:
            Tuple of (image_path, text_inputs, original_content, chart_inputs).
        
        Raises:
            ValueError: If task requires vision but model doesn't support it.
        """
        # Get available chart inputs
        chart_inputs = self.dataset.get_chart_inputs(chart_id, self.config.input_types)
        
        image_path = None
        text_inputs: list[dict[str, str]] = []
        original_content = None
        
        # Check if we have inputs available
        if not chart_inputs:
            configured_types = self.config.input_types or list(INPUT_TYPE_FILES.keys())
            self._log_warning(
                f"No inputs matching configured types found for chart {chart_id}. "
                f"Configured input types: {', '.join(configured_types)}"
            )
        
        # Handle vision inputs (raster images)
        if "raster" in chart_inputs:
            if not runner_supports_vision:
                raise ValueError(
                    f"Task requires image (raster) input but model '{runner_model_name}' "
                    f"does not support vision. Either use a vision-capable model or "
                    f"exclude 'raster' from input_types."
                )
            image_path = str(chart_inputs["raster"])
            if task_type == "annotation":
                original_content = image_path
        
        # Handle text-based inputs (svg, vegalite, vega, d3, ggplot2)
        for input_type in ["svg", "vegalite", "vega", "d3", "ggplot2"]:
            if input_type in chart_inputs:
                try:
                    content = self.dataset.get_chart_file_content(chart_id, input_type)
                    text_inputs.append({
                        "type": input_type,
                        "content": content,
                    })
                    # Store first text input as original for annotation diff
                    if task_type == "annotation" and original_content is None:
                        original_content = content
                except Exception as e:
                    self._log_warning(f"Could not read {input_type} file: {e}")
        
        return image_path, text_inputs, original_content, chart_inputs
    
    def generate_response(
        self,
        runner: Any,
        prompt: str,
        task_type: str,
        output_format: str | None,
        image_path: str | None,
        text_inputs: list[dict[str, str]],
    ) -> tuple[str, dict[str, Any]]:
        """
        Generate a response from the model.
        
        Args:
            runner: Model runner instance.
            prompt: Task prompt.
            task_type: Type of task.
            output_format: Output format for annotation tasks.
            image_path: Path to image if using vision.
            text_inputs: List of text inputs.
        
        Returns:
            Tuple of (model_output, metadata).
        """
        if task_type == "annotation":
            formatted_prompt = runner.format_annotation_prompt(
                prompt, text_inputs, output_format
            )
            response = runner.generate(
                prompt=formatted_prompt,
                image_path=image_path,
                text_inputs=None,  # Already included in formatted prompt
                system_prompt=self.config.system_prompt,
            )
        else:
            response = runner.generate(
                prompt=prompt,
                image_path=image_path,
                text_inputs=text_inputs,
                system_prompt=self.config.system_prompt,
            )
        
        model_output = response["response"]
        metadata = response["metadata"]
        
        # Track which inputs were used
        inputs_used = []
        if image_path:
            inputs_used.append("image")
        inputs_used.extend([t["type"] for t in text_inputs])
        
        metadata["chart_inputs_used"] = {
            "image_path": image_path,
            "text_input_types": [t["type"] for t in text_inputs],
            "inputs_used": inputs_used,
        }
        metadata["task_type"] = task_type
        
        return model_output, metadata
    
    def evaluate_response(
        self,
        task_config: dict[str, Any],
        task_type: str,
        model_output: str,
        original_content: str | None,
        output_format: str | None = None,
        rendered_image_path: str | None = None,
    ) -> dict[str, Any]:
        """
        Evaluate a model response.
        
        Args:
            task_config: Full task configuration dict.
            task_type: Type of task.
            model_output: The model's response.
            original_content: Original content for annotation comparison.
            output_format: Output format for annotation tasks.
            rendered_image_path: Path to rendered annotation image (for raster format).
        
        Returns:
            Evaluation result dictionary.
        """
        evaluator = EvaluatorFactory.create_evaluator(task_config)
        
        if task_type == "annotation":
            # For raster format with rendered image, use the rendered image
            if output_format == "raster" and rendered_image_path:
                evaluation = evaluator.evaluate(rendered_image_path, original_content)
            else:
                evaluation = evaluator.evaluate(model_output, original_content)
        else:
            expected_answers = task_config.get("expected_answers")
            evaluation = evaluator.evaluate(model_output, expected_answers)
        
        # Apply partial credit setting
        if not self.config.allow_partial_credit:
            if not evaluation.get("correct", False):
                evaluation["score"] = 0
            else:
                evaluation["score"] = evaluation.get(
                    "max_score", task_config.get("points", 100)
                )
        
        return evaluation
    
    def run_task(
        self,
        runner: Any,
        task_config: dict[str, Any],
        chart_id: str,
    ) -> TaskExecutionResult:
        """
        Run a single task with the model.
        
        Args:
            runner: Model runner instance.
            task_config: Task configuration dictionary.
            chart_id: Chart identifier.
        
        Returns:
            TaskExecutionResult with the task result and any additional info.
        """
        task_start_time = time.time()
        
        prompt = task_config.get("prompt", "")
        task_type = task_config.get("task_type", "qa")
        task_id = task_config.get("task_id", "")
        output_format = task_config.get("output_format")
        
        # Prepare inputs
        try:
            image_path, text_inputs, original_content, chart_inputs = self.prepare_inputs(
                chart_id=chart_id,
                task_type=task_type,
                runner_supports_vision=runner.supports_vision,
                runner_model_name=runner.model_name,
            )
        except ValueError as e:
            # Model doesn't support required input type
            return self._create_error_result(
                task_config=task_config,
                chart_id=chart_id,
                error=str(e),
                start_time=task_start_time,
            )
        
        # Generate response
        model_output = ""
        metadata: dict[str, Any] = {}
        rendered_image_path = None
        processing_steps = None
        
        try:
            model_output, metadata = self.generate_response(
                runner=runner,
                prompt=prompt,
                task_type=task_type,
                output_format=output_format,
                image_path=image_path,
                text_inputs=text_inputs,
            )
            
            # For raster output format, render annotations onto the image
            if task_type == "annotation" and output_format == "raster" and image_path:
                rendered_image, rendered_path, parsed_json = render_annotations_from_text(
                    image_path, model_output
                )
                if rendered_path:
                    rendered_image_path = rendered_path
                    # Update original_content to be the original image for CV evaluation
                    original_content = image_path
            
        except Exception as e:
            self._log_error(f"Error generating response: {e}")
            traceback.print_exc()
            model_output = f"Error: {str(e)}"
            metadata = {"error": str(e)}
        
        # Evaluate response
        try:
            evaluation = self.evaluate_response(
                task_config=task_config,
                task_type=task_type,
                model_output=model_output,
                original_content=original_content,
                output_format=output_format,
                rendered_image_path=rendered_image_path,
            )
            
            # Extract processing steps for annotation tasks
            if task_type == "annotation" and "processing_steps" in evaluation:
                processing_steps = evaluation.pop("processing_steps", None)
                if processing_steps:
                    metadata["processing_steps"] = processing_steps
                    
        except Exception as e:
            self._log_error(f"Error evaluating response: {e}")
            traceback.print_exc()
            evaluation = {
                "correct": False,
                "score": 0,
                "explanation": f"Evaluation error: {str(e)}",
                "error": str(e),
            }
        
        # Calculate duration
        task_duration = time.time() - task_start_time
        
        # Include detailed task info if configured
        if self.config.save_detailed:
            metadata["task_full"] = task_config
        
        # Build TaskResult
        task_result = TaskResult(
            task_id=task_id,
            task_type=task_type,
            chart_id=chart_id,
            prompt=prompt,
            model_output=model_output,
            expected_answers=task_config.get("expected_answers") if task_type != "annotation" else None,
            expected_annotations=task_config.get("expected_annotations") if task_type == "annotation" else None,
            evaluation=evaluation,
            duration_seconds=task_duration,
            metadata=metadata,
        )
        
        return TaskExecutionResult(
            task_result=task_result,
            processing_steps=processing_steps,
            rendered_image_path=rendered_image_path,
        )
    
    def _create_error_result(
        self,
        task_config: dict[str, Any],
        chart_id: str,
        error: str,
        start_time: float,
    ) -> TaskExecutionResult:
        """Create an error result when task execution fails early."""
        task_duration = time.time() - start_time
        task_type = task_config.get("task_type", "qa")
        
        task_result = TaskResult(
            task_id=task_config.get("task_id", ""),
            task_type=task_type,
            chart_id=chart_id,
            prompt=task_config.get("prompt", ""),
            model_output="",
            expected_answers=task_config.get("expected_answers") if task_type != "annotation" else None,
            expected_annotations=task_config.get("expected_annotations") if task_type == "annotation" else None,
            evaluation={
                "correct": False,
                "score": 0,
                "explanation": f"Execution error: {error}",
                "error": error,
            },
            duration_seconds=task_duration,
            metadata={"error": error},
        )
        
        return TaskExecutionResult(task_result=task_result)

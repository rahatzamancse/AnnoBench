"""
Task execution logic shared between CLI and API.

This module provides the TaskExecutor class which handles:
- Preparing chart inputs for the model
- Running tasks with the LLM runner
- Evaluating model responses
- Creating TaskResult objects
"""

import asyncio
import base64
import tempfile
import time
import traceback
from dataclasses import dataclass
from typing import Any, Callable, Coroutine, TypeVar

from .dataset_manager import DatasetManager, INPUT_TYPE_FILES
from .evaluators import EvaluatorFactory
from .renderers import RendererFactory, RendererError
from .result_manager import TaskResult

T = TypeVar("T")


def run_async(coro: Coroutine[Any, Any, T]) -> T:
    """
    Run an async coroutine from sync code, handling both cases:
    - When called from outside any event loop (uses asyncio.run)
    - When called from inside a running event loop (creates new loop in thread)
    """
    try:
        # Check if there's already a running event loop
        asyncio.get_running_loop()
    except RuntimeError:
        # No running loop, safe to use asyncio.run()
        return asyncio.run(coro)
    
    # There's a running loop - we need to run in a separate thread
    import concurrent.futures
    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as executor:
        future = executor.submit(asyncio.run, coro)
        return future.result()


# Mapping from input types to renderer formats
INPUT_TYPE_TO_RENDERER: dict[str, str] = {
    "svg": "svg",
    "vegalite": "vegalite",
    "vega": "vega",
    "d3": "d3",
    "ggplot2": "ggplot2",
}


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
    
    # Which prompt level to use from the prompts array
    prompt_level: str = "detailed"
    
    # Which chart_description levels to include (None/empty = don't include)
    # When multiple levels are selected, descriptions are concatenated sorted by
    # the optional "order" field in each entry, then by original array index.
    chart_description_levels: list[str] | None = None
    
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


def select_prompt_text(prompts: list[dict], level: str) -> str:
    """Select the prompt text matching the requested level, falling back to first entry."""
    for p in prompts:
        if p.get("level") == level:
            return p.get("text", "")
    return prompts[0].get("text", "") if prompts else ""


def build_chart_description(
    chart_descriptions: list[dict],
    levels: list[str],
) -> str | None:
    """Build a concatenated chart description from multiple levels.

    Entries matching the requested *levels* are sorted by the optional
    ``order`` field first, then by their original position in the array.
    Their ``text`` values are joined with double-newlines.

    Returns ``None`` when no matching entries are found.
    """
    if not levels or not chart_descriptions:
        return None

    level_set = set(levels)
    matched: list[tuple[int, int, str]] = []
    for idx, entry in enumerate(chart_descriptions):
        if entry.get("level") in level_set:
            order = entry.get("order")
            sort_key = order if order is not None else idx
            matched.append((sort_key, idx, entry.get("text", "")))

    if not matched:
        return None

    matched.sort(key=lambda t: (t[0], t[1]))
    return "\n\n".join(text for _, _, text in matched)


class TaskExecutor:
    """
    Executes benchmark tasks with an LLM runner.
    
    This class encapsulates the common logic for running tasks that is shared
    between the CLI (annobench.py) and API (api.py).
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
    
    def _render_code_to_raster(self, input_type: str, content: str) -> str | None:
        """
        Render code content to a raster image file.
        
        Args:
            input_type: Type of input (svg, vegalite, vega, d3, ggplot2).
            content: The code content to render.
        
        Returns:
            Path to the rendered PNG file, or None if rendering fails.
        """
        # Get the renderer format for this input type
        renderer_format = INPUT_TYPE_TO_RENDERER.get(input_type)
        if not renderer_format:
            self._log_warning(f"No renderer available for input type: {input_type}")
            return None
        
        try:
            # Check if renderer is available
            if not RendererFactory.is_available(renderer_format):
                self._log_warning(
                    f"Renderer '{renderer_format}' is not available. "
                    f"Required dependencies may not be installed."
                )
                return None
            
            renderer = RendererFactory.get_renderer(renderer_format)
            
            # Render the code (async call, use helper that handles running loop)
            result = run_async(renderer.render(content))
            
            if not result.success or not result.image_data:
                self._log_warning(f"Failed to render {input_type}: {result.error}")
                return None
            
            # Save the PNG to a temp file
            with tempfile.NamedTemporaryFile(
                suffix=".png", 
                delete=False,
                prefix=f"annobench_original_{input_type}_"
            ) as f:
                f.write(result.image_data)
                return f.name
                
        except RendererError as e:
            self._log_warning(f"Renderer error for {input_type}: {e}")
            return None
        except Exception as e:
            self._log_warning(f"Error rendering {input_type} to raster: {e}")
            return None
    
    def prepare_inputs(
        self,
        chart_id: str,
        task_type: str,
        runner_supports_vision: bool,
        runner_model_name: str,
        output_format: str | None = None,
        runner_supports_image_generation: bool = False,
    ) -> tuple[str | None, list[dict[str, str]], str | None, dict[str, Any]]:
        """
        Prepare inputs for a task.
        
        Args:
            chart_id: Chart identifier.
            task_type: Type of task (qa, annotation, etc.).
            runner_supports_vision: Whether the runner supports vision.
            runner_model_name: Name of the model (for error messages).
            output_format: Expected output format (for validation).
            runner_supports_image_generation: Whether the runner supports image generation.
        
        Returns:
            Tuple of (image_path, text_inputs, original_content, chart_inputs).
        
        Raises:
            ValueError: If task requires vision but model doesn't support it,
                       or if task requires image output but model can't generate images.
        """
        # Validate output format requirements
        if output_format == "raster":
            if not runner_supports_vision:
                raise ValueError(
                    f"Task requires raster (image) output but model '{runner_model_name}' "
                    f"does not support vision. Only vision-capable models can run tasks "
                    f"with raster input/output."
                )
            if not runner_supports_image_generation:
                raise ValueError(
                    f"Task requires raster (image) output but model '{runner_model_name}' "
                    f"does not support image generation. This task expects the model to "
                    f"generate an annotated image as output. Enable 'supports_image_generation' "
                    f"if your model can generate images, or use tasks with text-based output formats."
                )
        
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
        
        # Handle text-based inputs (svg, vegalite, vega, d3, ggplot2)
        for input_type in ["svg", "vegalite", "vega", "d3", "ggplot2"]:
            if input_type in chart_inputs:
                try:
                    content = self.dataset.get_chart_file_content(chart_id, input_type)
                    # Text-based inputs should always be strings
                    if isinstance(content, bytes):
                        content = content.decode("utf-8")
                    text_inputs.append({
                        "type": input_type,
                        "content": content,
                    })
                except Exception as e:
                    self._log_warning(f"Could not read {input_type} file: {e}")
        
        # Handle original_content based on output_format
        # original_content is only needed for raster output format (for image comparison)
        if output_format != "raster":
            # Non-raster output formats don't need original_content for comparison
            original_content = None
        elif "raster" in chart_inputs:
            # If output is raster and we have raster input, use it directly
            original_content = image_path
        elif text_inputs:
            # If output is raster but input is code, render the first code input to raster
            first_input = text_inputs[0]
            rendered_path = self._render_code_to_raster(
                first_input["type"],
                first_input["content"]
            )
            if rendered_path:
                original_content = rendered_path
            else:
                self._log_warning(
                    f"Could not render {first_input['type']} to raster for original_content. "
                    f"Annotation evaluation may not work correctly."
                )
        
        return image_path, text_inputs, original_content, chart_inputs
    
    def generate_response(
        self,
        runner: Any,
        prompt: str,
        task_type: str,
        output_format: str | None,
        image_path: str | None,
        text_inputs: list[dict[str, str]],
        chart_description: str | None = None,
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
            chart_description: Optional chart description to include in prompt.
        
        Returns:
            Tuple of (model_output, metadata).
        """
        response = runner.generate(
            prompt=prompt,
            image_path=image_path,
            text_inputs=text_inputs,
            system_prompt=self.config.system_prompt,
            output_format=output_format,
            chart_description=chart_description,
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
        
        prompts_list = task_config.get("prompts", [])
        prompt = select_prompt_text(prompts_list, self.config.prompt_level)
        task_type = task_config.get("task_type", "qa")
        task_id = task_config.get("task_id", "")
        output_format = task_config.get("output_format")
        
        # Load chart description if configured
        chart_description: str | None = None
        if self.config.chart_description_levels:
            try:
                chart_info = self.dataset.get_chart(chart_id)
                chart_description = build_chart_description(
                    chart_info.chart_descriptions, self.config.chart_description_levels
                )
            except Exception:
                pass
        
        # Prepare inputs with output format validation
        try:
            image_path, text_inputs, original_content, chart_inputs = self.prepare_inputs(
                chart_id=chart_id,
                task_type=task_type,
                runner_supports_vision=runner.supports_vision,
                runner_model_name=runner.model_name,
                output_format=output_format,
                runner_supports_image_generation=getattr(runner, 'supports_image_generation', False),
            )
        except ValueError as e:
            # Model doesn't support required input/output type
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
                chart_description=chart_description,
            )
            
            # Validate output format matches expected format
            format_error = self._validate_output_format(model_output, output_format, metadata)
            if format_error:
                return self._create_bad_format_result(
                    task_config=task_config,
                    chart_id=chart_id,
                    model_output=model_output,
                    format_error=format_error,
                    start_time=task_start_time,
                    metadata=metadata,
                )
            
            # For raster output format, the model should have returned an image
            # Check if we have an image in the response metadata
            # Note: original_content is already set correctly in prepare_inputs
            if output_format == "raster":
                # Check if model returned an image (would be in metadata from runner)
                if "output_image_path" in metadata:
                    rendered_image_path = metadata["output_image_path"]
                elif "output_image_base64" in metadata:
                    # Save the base64 image to a temp file
                    img_data = base64.b64decode(metadata["output_image_base64"])
                    with tempfile.NamedTemporaryFile(
                        suffix=".png", 
                        delete=False,
                        prefix="annobench_model_output_"
                    ) as f:
                        f.write(img_data)
                        rendered_image_path = f.name
                else:
                    # Model didn't return an image when expected
                    return self._create_bad_format_result(
                        task_config=task_config,
                        chart_id=chart_id,
                        model_output=model_output,
                        format_error="Task expects raster (image) output but model returned text. "
                                    "The model must generate an annotated image, not text/JSON.",
                        start_time=task_start_time,
                        metadata=metadata,
                    )
            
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
        
        # Build metadata, including task_full if save_detailed is enabled
        metadata: dict[str, Any] = {"error": error}
        if self.config.save_detailed:
            metadata["task_full"] = task_config
        
        prompts_list = task_config.get("prompts", [])
        prompt = select_prompt_text(prompts_list, self.config.prompt_level)
        
        task_result = TaskResult(
            task_id=task_config.get("task_id", ""),
            task_type=task_type,
            chart_id=chart_id,
            prompt=prompt,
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
            metadata=metadata,
        )
        
        return TaskExecutionResult(task_result=task_result)
    
    def _validate_output_format(
        self,
        model_output: str,
        expected_format: str | None,
        metadata: dict[str, Any],
    ) -> str | None:
        """
        Validate that the model output matches the expected format.
        
        Args:
            model_output: The model's response text.
            expected_format: Expected output format (e.g., "vegalite", "svg", "raster").
            metadata: Response metadata (may contain image data for raster output).
        
        Returns:
            Error message if format doesn't match, None if valid.
        """
        if not expected_format:
            return None
        
        # For raster output, check if model returned an image
        # This is checked separately in run_task since we need to inspect metadata
        if expected_format == "raster":
            return None  # Handled in run_task
        
        # For text-based formats, validate the output contains appropriate content
        if expected_format == "vegalite":
            # Check if output contains JSON-like structure with vegalite markers
            if not self._looks_like_vegalite(model_output):
                return (
                    "Expected Vega-Lite specification output but got different format. "
                    "Output should be a valid JSON Vega-Lite spec."
                )
        
        elif expected_format == "vega":
            # Check if output contains Vega spec markers
            if not self._looks_like_vega(model_output):
                return (
                    "Expected Vega specification output but got different format. "
                    "Output should be a valid JSON Vega spec."
                )
        
        elif expected_format == "svg":
            # Check if output contains SVG markup
            if not self._looks_like_svg(model_output):
                return (
                    "Expected SVG output but got different format. "
                    "Output should be valid SVG markup."
                )
        
        elif expected_format == "d3":
            # Check if output contains D3/JavaScript code
            if not self._looks_like_d3(model_output):
                return (
                    "Expected D3.js code output but got different format. "
                    "Output should be valid JavaScript/D3 code."
                )
        
        return None
    
    def _looks_like_vegalite(self, text: str) -> bool:
        """Check if text looks like a Vega-Lite specification."""
        # Look for common Vega-Lite markers
        markers = ['"$schema"', '"mark"', '"encoding"', '"data"', 'vega-lite']
        text_lower = text.lower()
        return any(marker.lower() in text_lower for marker in markers)
    
    def _looks_like_vega(self, text: str) -> bool:
        """Check if text looks like a Vega specification."""
        # Look for common Vega markers
        markers = ['"$schema"', '"marks"', '"signals"', '"data"', 'vega.github.io/schema/vega']
        text_lower = text.lower()
        return any(marker.lower() in text_lower for marker in markers)
    
    def _looks_like_svg(self, text: str) -> bool:
        """Check if text looks like SVG markup."""
        return '<svg' in text.lower() or '</svg>' in text.lower()
    
    def _looks_like_d3(self, text: str) -> bool:
        """Check if text looks like D3.js code."""
        # Look for common D3 patterns
        markers = ['d3.', 'svg.', '.append(', '.attr(', '.select(', 'const svg', 'let svg']
        text_lower = text.lower()
        return any(marker.lower() in text_lower for marker in markers)
    
    def _create_bad_format_result(
        self,
        task_config: dict[str, Any],
        chart_id: str,
        model_output: str,
        format_error: str,
        start_time: float,
        metadata: dict[str, Any],
    ) -> TaskExecutionResult:
        """Create a result when output format doesn't match expected format."""
        task_duration = time.time() - start_time
        task_type = task_config.get("task_type", "qa")
        
        # Build metadata
        if self.config.save_detailed:
            metadata["task_full"] = task_config
        metadata["format_error"] = format_error
        
        prompts_list = task_config.get("prompts", [])
        prompt = select_prompt_text(prompts_list, self.config.prompt_level)
        
        task_result = TaskResult(
            task_id=task_config.get("task_id", ""),
            task_type=task_type,
            chart_id=chart_id,
            prompt=prompt,
            model_output=model_output,
            expected_answers=task_config.get("expected_answers") if task_type != "annotation" else None,
            expected_annotations=task_config.get("expected_annotations") if task_type == "annotation" else None,
            evaluation={
                "correct": False,
                "score": 0,
                "explanation": f"Bad format: {format_error}",
                "error": f"bad_format: {format_error}",
            },
            duration_seconds=task_duration,
            metadata=metadata,
        )
        
        return TaskExecutionResult(task_result=task_result)

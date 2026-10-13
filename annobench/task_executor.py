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
import logging
import re
import tempfile
import time
import traceback
from dataclasses import dataclass
from typing import Any, Callable, Coroutine, TypeVar

from .dataset_manager import DatasetManager, INPUT_TYPE_FILES
from .evaluators import EvaluatorFactory
from .models import ProviderAccountError
from .renderers import RendererFactory, RendererError
from .result_manager import TaskResult

logger = logging.getLogger(__name__)

T = TypeVar("T")

_CODE_FENCE_RE = re.compile(
    r"```(?:[\w-]+)?\s*\n?(.*?)```",
    re.DOTALL,
)


def extract_code_from_response(text: str) -> str:
    """Extract code from a model response that may contain markdown fences.

    Prefers the largest fenced code block, with later blocks winning ties.
    Falls back to the raw text if no fences are found.
    """
    matches = _CODE_FENCE_RE.findall(text)
    if matches:
        block, _ = max(
            ((match.strip(), idx) for idx, match in enumerate(matches)),
            key=lambda item: (len(item[0]), item[1]),
        )
        return block
    return text.strip()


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
    
    # Output type for visualization tasks (vegalite, vega, svg, d3, raster)
    # Only applies when a task has output_format="visualization".
    # Tasks with output_format="text" ignore this setting.
    output_type: str = "d3"
    
    # Whether to save detailed task info in metadata
    save_detailed: bool = True
    
    # System prompt to use
    system_prompt: str | None = None
    
    # Which prompt level to use from the prompts array
    prompt_level: str = "Execution"
    
    # Which chart_description levels to include (None/empty = don't include)
    # When multiple levels are selected, descriptions are concatenated sorted by
    # the optional "order" field in each entry, then by original array index.
    chart_description_levels: list[str] | None = None
    
    # Previous failed attempt context for error-feed reruns.
    # When set, the model_output and error are appended to the prompt sent
    # to the LLM but NOT stored in the saved ``prompt`` field.
    # Stored separately as ``previous_attempt`` in result metadata.
    error_context: dict[str, str] | None = None
    
    # Callback for logging/progress updates
    on_warning: Callable[[str], None] | None = None
    on_error: Callable[[str], None] | None = None

    # When set, use this as the task instruction instead of prompts[].prompt_level
    playground_user_prompt: str | None = None


@dataclass
class TaskExecutionResult:
    """Result of executing a single task."""
    
    task_result: TaskResult
    
    # Rendered raster of the model's output (code rendered to PNG, or direct raster)
    rendered_output_raster_path: str | None = None

    # Rendered rasters of input code, keyed by input type (e.g. {"vegalite": "/tmp/...", "svg": "/tmp/..."})
    rendered_input_raster_paths: dict[str, str] | None = None


@dataclass
class _PreparedTask:
    prompt: str
    task_type: str
    output_type: str | None
    chart_description: str | None
    raster_path: str | None
    text_inputs: list[dict[str, str]]
    original_content: str | None
    rendered_input_rasters: dict[str, str]
    input_render_errors: dict[str, str]


# Metadata produced by rendering/evaluation, recomputed by rerender_task.
_RENDER_DERIVED_METADATA = frozenset({
    "output_render_error", "input_render_errors", "annotation_rasters", "format_error",
    "reused", "tags", "chart_description", "manual_evaluation_params", "_vlm_evaluations",
})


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
    
    This class encapsulates the common logic for running benchmark tasks,
    used by the API server (api.py) and the webapp frontend.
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
            logger.warning(message)
    
    def _log_error(self, message: str) -> None:
        """Log an error message."""
        if self.config.on_error:
            self.config.on_error(message)
        else:
            logger.error(message)
    
    def _render_code_to_raster(
        self,
        input_type: str,
        content: str,
        base_dir: str | None = None,
        data_root: str | None = None,
    ) -> tuple[str | None, str | None]:
        """
        Render code content to a raster (PNG) file.
        
        Args:
            input_type: Type of input (svg, vegalite, vega, d3, ggplot2).
            content: The code content to render.
            base_dir: Directory relative data paths in the code resolve against.
            data_root: Directory served to browser-based renderers; must contain base_dir.
        
        Returns:
            Tuple of (path_to_png | None, error_message | None).
        """
        renderer_format = INPUT_TYPE_TO_RENDERER.get(input_type)
        if not renderer_format:
            return None, f"No renderer available for input type: {input_type}"
        
        try:
            if not RendererFactory.is_available(renderer_format):
                return None, (
                    f"Renderer '{renderer_format}' is not available. "
                    f"Required dependencies may not be installed."
                )
            
            renderer = RendererFactory.get_renderer(renderer_format)
            result = run_async(renderer.render(content, base_dir=base_dir, data_root=data_root))
            
            if not result.success or not result.raster_data:
                return None, f"Failed to render {input_type}: {result.error}"
            
            with tempfile.NamedTemporaryFile(
                suffix=".png", 
                delete=False,
                prefix=f"annobench_{input_type}_"
            ) as f:
                f.write(result.raster_data)
                return f.name, None
                
        except RendererError as e:
            return None, f"Renderer error for {input_type}: {e}"
        except Exception as e:
            return None, f"Error rendering {input_type}: {e}"
    
    def prepare_inputs(
        self,
        chart_id: str,
        task_type: str,
        runner_supports_vision: bool,
        runner_model_name: str,
        output_type: str | None = None,
        runner_supports_raster_generation: bool = False,
    ) -> tuple[str | None, list[dict[str, str]], str | None, dict[str, str], dict[str, str], dict[str, Any]]:
        """
        Prepare inputs for a task.
        
        Args:
            chart_id: Chart identifier.
            task_type: Type of task (qa, annotation, etc.).
            runner_supports_vision: Whether the runner supports vision.
            runner_model_name: Name of the model (for error messages).
            output_type: Effective output type (vegalite, vega, svg, d3, raster, or None for text tasks).
            runner_supports_raster_generation: Whether the runner supports raster generation.
        
        Returns:
            Tuple of (raster_path, text_inputs, original_content, rendered_input_rasters, input_render_errors, chart_inputs).
        
        Raises:
            ValueError: If task requires vision but model doesn't support it,
                       or if task requires raster output but model can't generate rasters.
        """
        # Validate output type requirements for raster output
        if output_type == "raster":
            if not runner_supports_vision:
                raise ValueError(
                    f"Output type 'raster' requires vision support but model '{runner_model_name}' "
                    f"does not support vision. Use a vision-capable model or select "
                    f"a code-based output type (vegalite, vega, svg, d3)."
                )
            if not runner_supports_raster_generation:
                raise ValueError(
                    f"Output type 'raster' requires raster generation but model '{runner_model_name}' "
                    f"does not support it. Enable 'supports_raster_generation' "
                    f"or select a code-based output type (vegalite, vega, svg, d3)."
                )
        
        # Get available chart inputs
        chart_inputs = self.dataset.get_chart_inputs(chart_id, self.config.input_types)
        
        raster_path = None
        text_inputs: list[dict[str, str]] = []
        original_content = None
        rendered_input_rasters: dict[str, str] = {}

        # Check if we have inputs available
        if not chart_inputs:
            configured_types = self.config.input_types or list(INPUT_TYPE_FILES.keys())
            self._log_warning(
                f"No inputs matching configured types found for chart {chart_id}. "
                f"Configured input types: {', '.join(configured_types)}"
            )
        
        # Handle vision inputs (chart rasters)
        if "raster" in chart_inputs:
            if not runner_supports_vision:
                raise ValueError(
                    f"Task requires raster input but model '{runner_model_name}' "
                    f"does not support vision. Either use a vision-capable model or "
                    f"exclude 'raster' from input_types."
                )
            raster_path = str(chart_inputs["raster"])
        
        # Handle text-based inputs (svg, vegalite, vega, d3, ggplot2)
        for input_type in ["svg", "vegalite", "vega", "d3", "ggplot2"]:
            if input_type in chart_inputs:
                try:
                    content = self.dataset.get_chart_file_content(chart_id, input_type)
                    if isinstance(content, bytes):
                        content = content.decode("utf-8")
                    text_inputs.append({
                        "type": input_type,
                        "content": content,
                    })
                except Exception as e:
                    self._log_warning(f"Could not read {input_type} file: {e}")
        
        # Render each text input to a raster for display
        chart_dir = str(self.dataset.charts_dir / chart_id)
        input_render_errors: dict[str, str] = {}
        for text_input in text_inputs:
            rendered_path, render_err = self._render_code_to_raster(
                text_input["type"],
                text_input["content"],
                base_dir=chart_dir,
                data_root=str(self.dataset.datasets_dir),
            )
            if rendered_path:
                rendered_input_rasters[text_input["type"]] = rendered_path
            elif render_err:
                input_render_errors[text_input["type"]] = render_err
                self._log_warning(render_err)
        
        # original_content picks the first available rendered input for evaluation diffing
        if not output_type:
            original_content = None
        elif "raster" in chart_inputs:
            original_content = raster_path
        elif rendered_input_rasters:
            original_content = next(iter(rendered_input_rasters.values()))

        return raster_path, text_inputs, original_content, rendered_input_rasters, input_render_errors, chart_inputs
    
    def generate_response(
        self,
        runner: Any,
        prompt: str,
        task_type: str,
        output_type: str | None,
        raster_path: str | None,
        text_inputs: list[dict[str, str]],
        chart_description: str | None = None,
    ) -> tuple[str, dict[str, Any]]:
        """
        Generate a response from the model.

        Args:
            runner: Model runner instance.
            prompt: Task prompt.
            task_type: Type of task.
            output_type: Effective output type (vegalite, vega, svg, d3, raster, or None for text).
            raster_path: Path to chart raster if using vision.
            text_inputs: List of text inputs.
            chart_description: Optional chart description to include in prompt.

        Returns:
            Tuple of (model_output, metadata).
        """
        response = runner.generate(
            prompt=prompt,
            raster_path=raster_path,
            text_inputs=text_inputs,
            system_prompt=self.config.system_prompt,
            output_type=output_type,
            chart_description=chart_description,
        )

        model_output = response["response"]
        metadata = response["metadata"]
        metadata["output_type"] = output_type or "text"

        inputs_used = []
        if raster_path:
            inputs_used.append("raster")
        inputs_used.extend([t["type"] for t in text_inputs])
        metadata["inputs_used"] = inputs_used
        
        return model_output, metadata
    
    def evaluate_response(
        self,
        task_config: dict[str, Any],
        task_type: str,
        model_output: str,
        original_content: str | None,
        output_type: str | None = None,
        rendered_raster_path: str | None = None,
    ) -> dict[str, Any]:
        """
        Evaluate a model response.

        Args:
            task_config: Full task configuration dict.
            task_type: Type of task.
            model_output: The model's response.
            original_content: Original content for annotation comparison.
            output_type: Effective output type for visualization tasks.
            rendered_raster_path: Path to rendered annotation raster.

        Returns:
            Evaluation result dictionary.
        """
        evaluator = EvaluatorFactory.create_evaluator(task_config)

        if task_type == "annotation":
            if rendered_raster_path:
                evaluation = evaluator.evaluate(rendered_raster_path, original_content)
            else:
                evaluation = evaluator.evaluate(model_output, original_content)
        else:
            expected_answers = task_config.get("expected_answers")
            evaluation = evaluator.evaluate(model_output, expected_answers)
        
        return evaluation

    def _task_prompt(self, task_config: dict[str, Any]) -> str:
        if self.config.playground_user_prompt is not None:
            return self.config.playground_user_prompt
        prompts_list = task_config.get("prompts", [])
        return select_prompt_text(prompts_list, self.config.prompt_level)

    def _prepare_task(
        self,
        task_config: dict[str, Any],
        chart_id: str,
        *,
        supports_vision: bool,
        model_name: str,
        supports_raster_generation: bool,
        start_time: float,
    ) -> "_PreparedTask | TaskExecutionResult":
        """Resolve prompt, output type and chart inputs; an early error result on failure."""
        output_format = task_config.get("output_format")

        # Derive effective output type:
        # - "visualization" tasks use the configured output_type (vegalite, vega, svg, d3, raster)
        # - "text" tasks (or no output_format) produce plain text answers
        effective_output_type: str | None = None
        if output_format == "visualization":
            effective_output_type = self.config.output_type

        chart_description: str | None = None
        if self.config.chart_description_levels:
            try:
                chart_info = self.dataset.get_chart(chart_id)
                chart_description = build_chart_description(
                    chart_info.chart_descriptions, self.config.chart_description_levels
                )
            except Exception:
                pass

        task_type = task_config.get("task_type", "qa")
        try:
            raster_path, text_inputs, original_content, rendered_input_rasters, input_render_errors, _ = self.prepare_inputs(
                chart_id=chart_id,
                task_type=task_type,
                runner_supports_vision=supports_vision,
                runner_model_name=model_name,
                output_type=effective_output_type,
                runner_supports_raster_generation=supports_raster_generation,
            )
        except ValueError as e:
            return self._create_error_result(
                task_config=task_config,
                chart_id=chart_id,
                error=str(e),
                start_time=start_time,
            )

        return _PreparedTask(
            prompt=self._task_prompt(task_config),
            task_type=task_type,
            output_type=effective_output_type,
            chart_description=chart_description,
            raster_path=raster_path,
            text_inputs=text_inputs,
            original_content=original_content,
            rendered_input_rasters=rendered_input_rasters,
            input_render_errors=input_render_errors,
        )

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
        prepared = self._prepare_task(
            task_config,
            chart_id,
            supports_vision=runner.supports_vision,
            model_name=runner.model_name,
            supports_raster_generation=getattr(runner, "supports_raster_generation", False),
            start_time=task_start_time,
        )
        if isinstance(prepared, TaskExecutionResult):
            return prepared

        generation_prompt = prepared.prompt
        if self.config.error_context:
            ec = self.config.error_context
            generation_prompt = (
                prepared.prompt
                + "\n\n--- Previous Attempt (Failed) ---\n"
                  "Your previous response:\n```\n"
                + ec.get("model_output", "")
                + "\n```\n\n"
                  "This produced the following error:\n"
                + ec.get("error", "")
                + "\n\nPlease provide a corrected response that fixes this error."
            )

        try:
            model_output, metadata = self.generate_response(
                runner=runner,
                prompt=generation_prompt,
                task_type=prepared.task_type,
                output_type=prepared.output_type,
                raster_path=prepared.raster_path,
                text_inputs=prepared.text_inputs,
                chart_description=prepared.chart_description,
            )
        except ProviderAccountError:
            raise
        except Exception as e:
            self._log_error(f"Error generating response: {e}")
            return self._create_error_result(
                task_config=task_config,
                chart_id=chart_id,
                error=str(e),
                start_time=task_start_time,
            )

        return self._finish_task(task_config, chart_id, prepared, model_output, metadata, task_start_time)

    def rerender_task(
        self,
        task_config: dict[str, Any],
        chart_id: str,
        previous: TaskResult,
        *,
        supports_vision: bool,
        model_name: str,
    ) -> TaskExecutionResult:
        """Re-render inputs and a stored model output without calling the model.

        For results whose only problem was the rendering environment.
        """
        start_time = time.time()
        prepared = self._prepare_task(
            task_config,
            chart_id,
            supports_vision=supports_vision,
            model_name=model_name,
            supports_raster_generation=False,
            start_time=start_time,
        )
        if isinstance(prepared, TaskExecutionResult):
            return prepared

        metadata = {
            k: v for k, v in previous.metadata.items()
            if k not in _RENDER_DERIVED_METADATA
        }
        metadata["full_prompt"] = previous.full_prompt
        result = self._finish_task(task_config, chart_id, prepared, previous.model_output, metadata, start_time)
        result.task_result.duration_seconds = previous.duration_seconds
        return result

    def _finish_task(
        self,
        task_config: dict[str, Any],
        chart_id: str,
        prepared: "_PreparedTask",
        model_output: str,
        metadata: dict[str, Any],
        start_time: float,
    ) -> TaskExecutionResult:
        """Validate, render and evaluate a model response."""
        effective_output_type = prepared.output_type
        rendered_input_rasters = prepared.rendered_input_rasters
        if prepared.input_render_errors:
            metadata["input_render_errors"] = prepared.input_render_errors

        if metadata.get("truncated"):
            return self._create_failed_output_result(
                task_config=task_config,
                model_output=model_output,
                error=f"truncated: output reached max_tokens ({metadata.get('max_tokens')})",
                start_time=start_time,
                metadata=metadata,
                rendered_input_rasters=rendered_input_rasters,
            )

        format_error = self._validate_output_format(model_output, effective_output_type, metadata)
        if format_error:
            metadata["format_error"] = format_error
            return self._create_failed_output_result(
                task_config=task_config,
                model_output=model_output,
                error=f"bad_format: {format_error}",
                start_time=start_time,
                metadata=metadata,
                rendered_input_rasters=rendered_input_rasters,
            )

        rendered_output_raster = None
        if effective_output_type == "raster":
            if "output_raster_path" in metadata:
                rendered_output_raster = metadata["output_raster_path"]
            elif "output_raster_base64" in metadata:
                img_data = base64.b64decode(metadata["output_raster_base64"])
                with tempfile.NamedTemporaryFile(
                    suffix=".png",
                    delete=False,
                    prefix="annobench_model_output_"
                ) as f:
                    f.write(img_data)
                    rendered_output_raster = f.name
            else:
                format_error = (
                    "Output type 'raster' but model returned text instead of a raster. "
                    "Select a code-based output type or enable raster generation."
                )
                metadata["format_error"] = format_error
                return self._create_failed_output_result(
                    task_config=task_config,
                    model_output=model_output,
                    error=f"bad_format: {format_error}",
                    start_time=start_time,
                    metadata=metadata,
                    rendered_input_rasters=rendered_input_rasters,
                )
        elif effective_output_type and effective_output_type in INPUT_TYPE_TO_RENDERER:
            raw_code = extract_code_from_response(model_output)
            rendered_path, render_err = self._render_code_to_raster(
                effective_output_type,
                raw_code,
                base_dir=str(self.dataset.charts_dir / chart_id),
                data_root=str(self.dataset.datasets_dir),
            )
            if rendered_path:
                rendered_output_raster = rendered_path
            elif render_err:
                metadata["output_render_error"] = render_err

        try:
            evaluation = self.evaluate_response(
                task_config=task_config,
                task_type=prepared.task_type,
                model_output=model_output,
                original_content=prepared.original_content,
                output_type=effective_output_type,
                rendered_raster_path=rendered_output_raster,
            )
        except Exception as e:
            self._log_error(f"Error evaluating response: {e}")
            traceback.print_exc()
            evaluation = {
                "correct": False,
                "score": 0,
                "explanation": f"Evaluation error: {str(e)}",
                "error": str(e),
            }

        task_duration = time.time() - start_time
        full_prompt = metadata.pop("full_prompt", "")

        tags = task_config.get("tags", [])
        if tags:
            metadata["tags"] = tags
        eval_params = task_config.get("evaluation_params", {})
        if eval_params:
            metadata["manual_evaluation_params"] = eval_params
        if self.config.error_context:
            metadata["previous_attempt"] = self.config.error_context

        task_result = TaskResult(
            task_id=task_config.get("task_id", ""),
            task_type=prepared.task_type,
            prompt=prepared.prompt,
            full_prompt=full_prompt,
            model_output=model_output,
            expected_answers=task_config.get("expected_answers") if prepared.task_type != "annotation" else None,
            expected_annotations=task_config.get("expected_annotations") if prepared.task_type == "annotation" else None,
            evaluation=evaluation,
            duration_seconds=task_duration,
            metadata=metadata,
        )

        return TaskExecutionResult(
            task_result=task_result,
            rendered_output_raster_path=rendered_output_raster,
            rendered_input_raster_paths=rendered_input_rasters or None,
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
        
        metadata: dict[str, Any] = {"error": error}
        tags = task_config.get("tags", [])
        if tags:
            metadata["tags"] = tags

        prompt = self._task_prompt(task_config)

        task_result = TaskResult(
            task_id=task_config.get("task_id", ""),
            task_type=task_type,
            prompt=prompt,
            full_prompt="",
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
        expected_type: str | None,
        metadata: dict[str, Any],
    ) -> str | None:
        """
        Validate that the model output matches the expected output type.
        
        Args:
            model_output: The model's response text.
            expected_type: Expected output type (e.g., "vegalite", "svg", "raster", or None).
            metadata: Response metadata (may contain raster bytes/paths for raster output).
        
        Returns:
            Error message if format doesn't match, None if valid.
        """
        if not expected_type:
            return None
        
        # Raster output validation is handled separately in run_task
        if expected_type == "raster":
            return None
        
        if expected_type == "vegalite":
            if not self._looks_like_vegalite(model_output):
                return (
                    "Expected Vega-Lite specification output but got different format. "
                    "Output should be a valid JSON Vega-Lite spec."
                )
        
        elif expected_type == "vega":
            if not self._looks_like_vega(model_output):
                return (
                    "Expected Vega specification output but got different format. "
                    "Output should be a valid JSON Vega spec."
                )
        
        elif expected_type == "svg":
            if not self._looks_like_svg(model_output):
                return (
                    "Expected SVG output but got different format. "
                    "Output should be valid SVG markup."
                )
        
        elif expected_type == "d3":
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
    
    def _create_failed_output_result(
        self,
        task_config: dict[str, Any],
        model_output: str,
        error: str,
        start_time: float,
        metadata: dict[str, Any],
        rendered_input_rasters: dict[str, str],
    ) -> TaskExecutionResult:
        """Create a result for a model response that cannot be evaluated."""
        task_duration = time.time() - start_time
        task_type = task_config.get("task_type", "qa")

        full_prompt = metadata.pop("full_prompt", "")
        tags = task_config.get("tags", [])
        if tags:
            metadata["tags"] = tags

        prompt = self._task_prompt(task_config)

        task_result = TaskResult(
            task_id=task_config.get("task_id", ""),
            task_type=task_type,
            prompt=prompt,
            full_prompt=full_prompt,
            model_output=model_output,
            expected_answers=task_config.get("expected_answers") if task_type != "annotation" else None,
            expected_annotations=task_config.get("expected_annotations") if task_type == "annotation" else None,
            evaluation={
                "correct": False,
                "score": 0,
                "explanation": error,
                "error": error,
            },
            duration_seconds=task_duration,
            metadata=metadata,
        )

        return TaskExecutionResult(
            task_result=task_result,
            rendered_input_raster_paths=rendered_input_rasters or None,
        )

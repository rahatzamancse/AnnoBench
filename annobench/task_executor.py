"""
Task execution logic shared between CLI and API.

This module provides the TaskExecutor class which handles:
- Preparing all task inputs for batch submission
- Evaluating model responses as batch results arrive
- Creating TaskResult objects
"""

import asyncio
import base64
import re
import tempfile
import time
import traceback
from dataclasses import dataclass, field
from typing import Any, Callable, Coroutine, TypeVar

from .dataset_manager import DatasetManager, INPUT_TYPE_FILES
from .evaluators import EvaluatorFactory
from .models.base import BatchRequest
from .renderers import RendererFactory, RendererError
from .result_manager import TaskResult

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
        asyncio.get_running_loop()
    except RuntimeError:
        return asyncio.run(coro)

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
    input_types: list[str] | None = None
    output_type: str = "d3"
    allow_partial_credit: bool = True
    save_detailed: bool = True
    system_prompt: str | None = None
    prompt_level: str = "detailed"
    chart_description_levels: list[str] | None = None
    on_warning: Callable[[str], None] | None = None
    on_error: Callable[[str], None] | None = None


@dataclass
class TaskExecutionResult:
    """Result of executing a single task."""
    task_result: TaskResult
    rendered_output_image_path: str | None = None
    rendered_input_image_paths: dict[str, str] | None = None


@dataclass
class PreparedTask:
    """All data needed to submit and later evaluate a single task."""
    custom_id: str
    chart_id: str
    task_id: str
    task_config: dict[str, Any]
    task_type: str
    prompt: str
    full_prompt: str
    batch_request: BatchRequest
    original_content: str | None
    rendered_input_images: dict[str, str] = field(default_factory=dict)
    input_render_errors: dict[str, str] = field(default_factory=dict)
    chart_inputs: dict[str, Any] = field(default_factory=dict)
    image_path: str | None = None
    text_inputs: list[dict[str, str]] = field(default_factory=list)
    effective_output_type: str | None = None
    chart_description: str | None = None
    prepare_error: str | None = None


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
    """Build a concatenated chart description from multiple levels."""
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
    Prepares benchmark tasks for batch submission and evaluates results.
    """

    def __init__(
        self,
        dataset: DatasetManager,
        config: TaskExecutorConfig | None = None,
    ):
        self.dataset = dataset
        self.config = config or TaskExecutorConfig()

    def _log_warning(self, message: str) -> None:
        if self.config.on_warning:
            self.config.on_warning(message)
        else:
            print(f"Warning: {message}")

    def _log_error(self, message: str) -> None:
        if self.config.on_error:
            self.config.on_error(message)
        else:
            print(f"Error: {message}")

    def _render_code_to_raster(self, input_type: str, content: str) -> tuple[str | None, str | None]:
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
            result = run_async(renderer.render(content))

            if not result.success or not result.image_data:
                return None, f"Failed to render {input_type}: {result.error}"

            with tempfile.NamedTemporaryFile(
                suffix=".png",
                delete=False,
                prefix=f"annobench_{input_type}_"
            ) as f:
                f.write(result.image_data)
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
        runner_supports_image_generation: bool = False,
    ) -> tuple[str | None, list[dict[str, str]], str | None, dict[str, str], dict[str, str], dict[str, Any]]:
        """Prepare inputs for a task. Returns (image_path, text_inputs, original_content,
        rendered_input_images, input_render_errors, chart_inputs)."""
        if output_type == "raster":
            if not runner_supports_vision:
                raise ValueError(
                    f"Output type 'raster' requires vision support but model '{runner_model_name}' "
                    f"does not support vision."
                )
            if not runner_supports_image_generation:
                raise ValueError(
                    f"Output type 'raster' requires image generation but model '{runner_model_name}' "
                    f"does not support it."
                )

        chart_inputs = self.dataset.get_chart_inputs(chart_id, self.config.input_types)

        image_path = None
        text_inputs: list[dict[str, str]] = []
        original_content = None
        rendered_input_images: dict[str, str] = {}

        if not chart_inputs:
            configured_types = self.config.input_types or list(INPUT_TYPE_FILES.keys())
            self._log_warning(
                f"No inputs matching configured types found for chart {chart_id}. "
                f"Configured input types: {', '.join(configured_types)}"
            )

        if "raster" in chart_inputs:
            if not runner_supports_vision:
                raise ValueError(
                    f"Task requires image (raster) input but model '{runner_model_name}' "
                    f"does not support vision."
                )
            image_path = str(chart_inputs["raster"])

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

        input_render_errors: dict[str, str] = {}
        for text_input in text_inputs:
            rendered_path, render_err = self._render_code_to_raster(
                text_input["type"],
                text_input["content"]
            )
            if rendered_path:
                rendered_input_images[text_input["type"]] = rendered_path
            elif render_err:
                input_render_errors[text_input["type"]] = render_err
                self._log_warning(render_err)

        if not output_type:
            original_content = None
        elif "raster" in chart_inputs:
            original_content = image_path
        elif rendered_input_images:
            original_content = next(iter(rendered_input_images.values()))

        return image_path, text_inputs, original_content, rendered_input_images, input_render_errors, chart_inputs

    # -- Batch-oriented methods ----------------------------------------------

    def prepare_all_tasks(
        self,
        runner: Any,
        tasks_by_chart: dict[str, list[Any]],
        charts_info: dict[str, Any],
    ) -> list[PreparedTask]:
        """Prepare all tasks for batch submission.

        For each chart/task pair: loads inputs, builds the BatchRequest, and
        stores all data needed for later evaluation in a PreparedTask.
        """
        prepared: list[PreparedTask] = []

        for chart_id, tasks in tasks_by_chart.items():
            chart_info = charts_info[chart_id]

            chart_description: str | None = None
            if self.config.chart_description_levels:
                try:
                    chart_description = build_chart_description(
                        chart_info.chart_descriptions, self.config.chart_description_levels
                    )
                except Exception:
                    pass

            for task in tasks:
                task_config = task.raw_config
                prompts_list = task_config.get("prompts", [])
                prompt = select_prompt_text(prompts_list, self.config.prompt_level)
                task_type = task_config.get("task_type", "qa")
                task_id = task_config.get("task_id", "")
                output_format = task_config.get("output_format")

                effective_output_type: str | None = None
                if output_format == "visualization":
                    effective_output_type = self.config.output_type

                custom_id = f"{chart_id}/{task_id}"

                try:
                    image_path, text_inputs, original_content, rendered_input_images, input_render_errors, chart_inputs = self.prepare_inputs(
                        chart_id=chart_id,
                        task_type=task_type,
                        runner_supports_vision=runner.supports_vision,
                        runner_model_name=runner.model_name,
                        output_type=effective_output_type,
                        runner_supports_image_generation=getattr(runner, 'supports_image_generation', False),
                    )
                except ValueError as e:
                    prepared.append(PreparedTask(
                        custom_id=custom_id,
                        chart_id=chart_id,
                        task_id=task_id,
                        task_config=task_config,
                        task_type=task_type,
                        prompt=prompt,
                        full_prompt="",
                        batch_request=BatchRequest(custom_id=custom_id, prompt=""),
                        original_content=None,
                        effective_output_type=effective_output_type,
                        chart_description=chart_description,
                        prepare_error=str(e),
                    ))
                    continue

                batch_req = runner.build_batch_request(
                    custom_id=custom_id,
                    prompt=prompt,
                    image_path=image_path,
                    text_inputs=text_inputs,
                    system_prompt=self.config.system_prompt,
                    output_type=effective_output_type,
                    chart_description=chart_description,
                )

                from .runners.llm_runner import LLMRunner
                full_prompt = LLMRunner.format_full_prompt(
                    user_prompt=batch_req.prompt,
                    system_prompt=batch_req.system_prompt,
                    image_paths=batch_req.images,
                )

                prepared.append(PreparedTask(
                    custom_id=custom_id,
                    chart_id=chart_id,
                    task_id=task_id,
                    task_config=task_config,
                    task_type=task_type,
                    prompt=prompt,
                    full_prompt=full_prompt,
                    batch_request=batch_req,
                    original_content=original_content,
                    rendered_input_images=rendered_input_images,
                    input_render_errors=input_render_errors,
                    chart_inputs=chart_inputs,
                    image_path=image_path,
                    text_inputs=text_inputs,
                    effective_output_type=effective_output_type,
                    chart_description=chart_description,
                ))

        return prepared

    def evaluate_completed_task(
        self,
        prepared: PreparedTask,
        model_output: str,
        metadata: dict[str, Any],
    ) -> TaskExecutionResult:
        """Evaluate a completed batch result against its prepared task data.

        Takes the model's text output (and metadata with optional image data)
        and runs post-processing + evaluation.
        """
        if prepared.prepare_error:
            return self._create_error_result_from_prepared(prepared, prepared.prepare_error)

        rendered_output_image: str | None = None

        try:
            format_error = self._validate_output_format(
                model_output, prepared.effective_output_type, metadata,
            )
            if format_error:
                return self._create_bad_format_result_from_prepared(
                    prepared, model_output, format_error, metadata,
                )

            if prepared.effective_output_type == "raster":
                if "output_image_path" in metadata:
                    rendered_output_image = metadata["output_image_path"]
                elif "output_image_base64" in metadata:
                    img_data = base64.b64decode(metadata["output_image_base64"])
                    with tempfile.NamedTemporaryFile(
                        suffix=".png",
                        delete=False,
                        prefix="annobench_model_output_"
                    ) as f:
                        f.write(img_data)
                        rendered_output_image = f.name
                else:
                    return self._create_bad_format_result_from_prepared(
                        prepared, model_output,
                        "Output type is 'raster' but model returned text instead of an image.",
                        metadata,
                    )
            elif prepared.effective_output_type and prepared.effective_output_type in INPUT_TYPE_TO_RENDERER:
                raw_code = extract_code_from_response(model_output)
                rendered_path, render_err = self._render_code_to_raster(
                    prepared.effective_output_type, raw_code,
                )
                if rendered_path:
                    rendered_output_image = rendered_path
                elif render_err:
                    metadata["output_render_error"] = render_err
        except Exception as e:
            self._log_error(f"Error processing output: {e}")
            traceback.print_exc()
            model_output = f"Error: {str(e)}"
            metadata = {"error": str(e)}

        try:
            evaluation = self.evaluate_response(
                task_config=prepared.task_config,
                task_type=prepared.task_type,
                model_output=model_output,
                original_content=prepared.original_content,
                output_type=prepared.effective_output_type,
                rendered_image_path=rendered_output_image,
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

        full_prompt = metadata.pop("full_prompt", prepared.full_prompt)

        tags = prepared.task_config.get("tags", [])
        if tags:
            metadata["tags"] = tags
        eval_params = prepared.task_config.get("evaluation_params", {})
        if eval_params:
            metadata["manual_evaluation_params"] = eval_params
        points = prepared.task_config.get("points")
        if points is not None:
            metadata["points"] = points
        if prepared.input_render_errors:
            metadata["input_render_errors"] = prepared.input_render_errors

        inputs_used: list[str] = []
        if prepared.image_path:
            inputs_used.append("image")
        inputs_used.extend(t["type"] for t in prepared.text_inputs)
        metadata["inputs_used"] = inputs_used
        metadata["output_type"] = prepared.effective_output_type or "text"

        task_result = TaskResult(
            task_id=prepared.task_id,
            task_type=prepared.task_type,
            prompt=prepared.prompt,
            full_prompt=full_prompt,
            model_output=model_output,
            expected_answers=prepared.task_config.get("expected_answers") if prepared.task_type != "annotation" else None,
            expected_annotations=prepared.task_config.get("expected_annotations") if prepared.task_type == "annotation" else None,
            evaluation=evaluation,
            duration_seconds=0,
            metadata=metadata,
        )

        return TaskExecutionResult(
            task_result=task_result,
            rendered_output_image_path=rendered_output_image,
            rendered_input_image_paths=prepared.rendered_input_images or None,
        )

    def evaluate_response(
        self,
        task_config: dict[str, Any],
        task_type: str,
        model_output: str,
        original_content: str | None,
        output_type: str | None = None,
        rendered_image_path: str | None = None,
    ) -> dict[str, Any]:
        evaluator = EvaluatorFactory.create_evaluator(task_config)

        if task_type == "annotation":
            if rendered_image_path:
                evaluation = evaluator.evaluate(rendered_image_path, original_content)
            else:
                evaluation = evaluator.evaluate(model_output, original_content)
        else:
            expected_answers = task_config.get("expected_answers")
            evaluation = evaluator.evaluate(model_output, expected_answers)

        if not self.config.allow_partial_credit:
            if not evaluation.get("correct", False):
                evaluation["score"] = 0
            else:
                evaluation["score"] = evaluation.get(
                    "max_score", task_config.get("points", 100)
                )

        return evaluation

    # -- private helpers -----------------------------------------------------

    def _create_error_result_from_prepared(
        self, prepared: PreparedTask, error: str,
    ) -> TaskExecutionResult:
        metadata: dict[str, Any] = {"error": error}
        tags = prepared.task_config.get("tags", [])
        if tags:
            metadata["tags"] = tags

        task_result = TaskResult(
            task_id=prepared.task_id,
            task_type=prepared.task_type,
            prompt=prepared.prompt,
            full_prompt="",
            model_output="",
            expected_answers=prepared.task_config.get("expected_answers") if prepared.task_type != "annotation" else None,
            expected_annotations=prepared.task_config.get("expected_annotations") if prepared.task_type == "annotation" else None,
            evaluation={
                "correct": False,
                "score": 0,
                "explanation": f"Execution error: {error}",
                "error": error,
            },
            duration_seconds=0,
            metadata=metadata,
        )
        return TaskExecutionResult(task_result=task_result)

    def _create_bad_format_result_from_prepared(
        self,
        prepared: PreparedTask,
        model_output: str,
        format_error: str,
        metadata: dict[str, Any],
    ) -> TaskExecutionResult:
        full_prompt = metadata.pop("full_prompt", prepared.full_prompt)
        metadata["format_error"] = format_error
        tags = prepared.task_config.get("tags", [])
        if tags:
            metadata["tags"] = tags

        task_result = TaskResult(
            task_id=prepared.task_id,
            task_type=prepared.task_type,
            prompt=prepared.prompt,
            full_prompt=full_prompt,
            model_output=model_output,
            expected_answers=prepared.task_config.get("expected_answers") if prepared.task_type != "annotation" else None,
            expected_annotations=prepared.task_config.get("expected_annotations") if prepared.task_type == "annotation" else None,
            evaluation={
                "correct": False,
                "score": 0,
                "explanation": f"Bad format: {format_error}",
                "error": f"bad_format: {format_error}",
            },
            duration_seconds=0,
            metadata=metadata,
        )
        return TaskExecutionResult(task_result=task_result)

    def _validate_output_format(
        self,
        model_output: str,
        expected_type: str | None,
        metadata: dict[str, Any],
    ) -> str | None:
        if not expected_type:
            return None
        if expected_type == "raster":
            return None
        if expected_type == "vegalite":
            if not self._looks_like_vegalite(model_output):
                return "Expected Vega-Lite specification output but got different format."
        elif expected_type == "vega":
            if not self._looks_like_vega(model_output):
                return "Expected Vega specification output but got different format."
        elif expected_type == "svg":
            if not self._looks_like_svg(model_output):
                return "Expected SVG output but got different format."
        elif expected_type == "d3":
            if not self._looks_like_d3(model_output):
                return "Expected D3.js code output but got different format."
        return None

    def _looks_like_vegalite(self, text: str) -> bool:
        markers = ['"$schema"', '"mark"', '"encoding"', '"data"', 'vega-lite']
        text_lower = text.lower()
        return any(marker.lower() in text_lower for marker in markers)

    def _looks_like_vega(self, text: str) -> bool:
        markers = ['"$schema"', '"marks"', '"signals"', '"data"', 'vega.github.io/schema/vega']
        text_lower = text.lower()
        return any(marker.lower() in text_lower for marker in markers)

    def _looks_like_svg(self, text: str) -> bool:
        return '<svg' in text.lower() or '</svg>' in text.lower()

    def _looks_like_d3(self, text: str) -> bool:
        markers = ['d3.', 'svg.', '.append(', '.attr(', '.select(', 'const svg', 'let svg']
        text_lower = text.lower()
        return any(marker.lower() in text_lower for marker in markers)

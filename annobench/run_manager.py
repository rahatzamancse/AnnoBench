"""
Background Run Manager for AnnoBench.

Manages benchmark runs in background threads, enabling multiple concurrent runs
that persist independently of browser connections. Each run executes in its own
daemon thread with thread-safe state management and cancellation support.
"""

import os
import shutil
import tempfile
import threading
import traceback
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

from annobench.dataset_manager import DatasetManager
from annobench.evaluators import ManualEvaluator
from annobench.evaluators.diff_processor import DiffProcessor, sanitize_for_json
from annobench.result_manager import (
    ChartResult,
    ResultManager,
    TaskResult as TaskResultData,
)
from annobench.runners import LLMRunner
from annobench.task_executor import (
    TaskExecutionResult,
    TaskExecutor,
    TaskExecutorConfig,
    build_chart_description,
    select_prompt_text,
)


@dataclass
class ActiveRunInfo:
    """Lightweight summary of an active run for listing."""
    run_id: str
    status: str
    progress: float
    current_task: dict[str, str] | None
    total_tasks: int
    completed_count: int
    model_name: str
    model_info: dict[str, Any] | None
    config: dict[str, Any]
    start_time: str
    error: str | None


@dataclass
class ActiveRunDetail(ActiveRunInfo):
    """Full detail of an active run including completed results."""
    results: list[dict[str, Any]] = field(default_factory=list)
    summary: dict[str, Any] | None = None


class _ActiveRun:
    """Internal state for a single active benchmark run."""

    def __init__(
        self,
        run_id: str,
        config: dict[str, Any],
        model_name: str,
    ):
        self.run_id = run_id
        self.config = config
        self.model_name = model_name
        self.status = "starting"
        self.progress: float = 0.0
        self.current_task: dict[str, str] | None = None
        self.total_tasks: int = 0
        self.completed_count: int = 0
        self.model_info: dict[str, Any] | None = None
        self.error: str | None = None
        self.start_time = datetime.now()
        self.results: list[dict[str, Any]] = []
        self.summary: dict[str, Any] | None = None
        self.cancel_event = threading.Event()
        self.thread: threading.Thread | None = None
        self.lock = threading.Lock()

    def get_info(self) -> ActiveRunInfo:
        with self.lock:
            return ActiveRunInfo(
                run_id=self.run_id,
                status=self.status,
                progress=self.progress,
                current_task=self.current_task,
                total_tasks=self.total_tasks,
                completed_count=self.completed_count,
                model_name=self.model_name,
                model_info=self.model_info,
                config=self.config,
                start_time=self.start_time.isoformat(),
                error=self.error,
            )

    def get_detail(self) -> ActiveRunDetail:
        with self.lock:
            return ActiveRunDetail(
                run_id=self.run_id,
                status=self.status,
                progress=self.progress,
                current_task=self.current_task,
                total_tasks=self.total_tasks,
                completed_count=self.completed_count,
                model_name=self.model_name,
                model_info=self.model_info,
                config=self.config,
                start_time=self.start_time.isoformat(),
                error=self.error,
                results=list(self.results),
                summary=self.summary,
            )


def _create_manual_evaluator(metadata: dict, evaluation: dict | None = None, task_type: str = "qa") -> ManualEvaluator:
    return ManualEvaluator({
        "evaluation_method": "manual",
        "evaluation_params": metadata.get("manual_evaluation_params", {}),
        "points": metadata.get("points", evaluation.get("max_score", 100) if evaluation else 100),
        "task_type": task_type,
    })


def _sanitize_metadata(metadata: dict) -> dict:
    if not metadata:
        return metadata
    for k in [
        k for k, v in metadata.items()
        if k.endswith('_base64') or k == 'base64'
        or (isinstance(v, str) and v.startswith('/tmp/'))
    ]:
        del metadata[k]
    return metadata


def _build_input_code_entries(dm: DatasetManager, chart_id: str, inputs_used: list[str]) -> list[dict[str, str]] | None:
    input_code_entries: list[dict[str, str]] = []
    for input_type in inputs_used:
        if input_type == "image":
            continue
        try:
            content = dm.get_chart_file_content(chart_id, input_type)
            if isinstance(content, bytes):
                content = content.decode("utf-8")
            input_code_entries.append({"type": input_type, "content": content})
        except Exception:
            continue
    return input_code_entries or None


def _resolve_api_key(llm_config: dict[str, Any]) -> str | None:
    api_key = llm_config.get("api_key")
    if not api_key:
        env_keys = {
            "openai": "OPENAI_API_KEY",
            "claude": "ANTHROPIC_API_KEY",
            "google": "GEMINI_API_KEY",
        }
        env_var = env_keys.get(llm_config.get("provider", ""))
        if env_var:
            api_key = os.environ.get(env_var, "")
    return api_key or None


def process_task_result_after_run(
    exec_result: TaskExecutionResult,
    run_dir: Path,
    chart_id: str,
    task_id: str,
    chart_dir: Path,
    chart_descriptions: list[dict[str, Any]],
    inputs_used: list[str],
    chart_description_text: str | None,
    old_task_result: TaskResultData | None,
) -> TaskResultData:
    """
    Copy images for a task run into run_dir, attach annotation_images and chart_description
    to task metadata, preserve manual_evaluation from old_task_result, and return the task result.
    Shared by full benchmark runs and single-task reruns.
    """
    task_result = exec_result.task_result
    if old_task_result is not None:
        task_result.manual_evaluation = old_task_result.manual_evaluation

    annotation_images: dict[str, Any] = {}
    images_task_dir = run_dir / "images" / chart_id / task_id

    if exec_result.rendered_output_image_path:
        out_src = Path(exec_result.rendered_output_image_path)
        if out_src.exists():
            images_task_dir.mkdir(parents=True, exist_ok=True)
            annotated_rel = f"images/{chart_id}/{task_id}/annotated.png"
            shutil.copy2(out_src, run_dir / annotated_rel)
            annotation_images["annotated"] = annotated_rel

    original_saved_path: Path | None = None
    if "image" in inputs_used:
        raster_path = chart_dir / "render.png"
        if raster_path.exists():
            images_task_dir.mkdir(parents=True, exist_ok=True)
            original_rel = f"images/{chart_id}/{task_id}/original.png"
            shutil.copy2(raster_path, run_dir / original_rel)
            annotation_images["original"] = original_rel
            original_saved_path = raster_path

    input_images: dict[str, str] = {}
    if exec_result.rendered_input_image_paths:
        for input_type_key, img_path in exec_result.rendered_input_image_paths.items():
            inp_src = Path(img_path)
            if inp_src.exists():
                images_task_dir.mkdir(parents=True, exist_ok=True)
                rel = f"images/{chart_id}/{task_id}/input_{input_type_key}.png"
                shutil.copy2(inp_src, run_dir / rel)
                input_images[input_type_key] = rel
                if original_saved_path is None:
                    original_saved_path = inp_src
    if input_images:
        annotation_images["input_images"] = input_images

    if annotation_images.get("annotated") and original_saved_path is not None:
        try:
            diff_proc = DiffProcessor({})
            out_path_for_diff = run_dir / annotation_images["annotated"]
            diff_result = diff_proc.pixel_diff(
                str(original_saved_path),
                str(out_path_for_diff),
            )
            if diff_result.diff_image is not None:
                import cv2
                diff_rel = f"images/{chart_id}/{task_id}/diff.png"
                cv2.imwrite(str(run_dir / diff_rel), diff_result.diff_image)
                annotation_images["diff"] = diff_rel
        except Exception as e:
            print(f"Failed to compute diff for {chart_id}/{task_id}: {e}")

    tmp_paths_to_clean = [exec_result.rendered_output_image_path]
    if exec_result.rendered_input_image_paths:
        tmp_paths_to_clean.extend(exec_result.rendered_input_image_paths.values())
    for tmp_path in tmp_paths_to_clean:
        if tmp_path and tmp_path.startswith(tempfile.gettempdir()):
            try:
                Path(tmp_path).unlink(missing_ok=True)
            except Exception:
                pass

    if annotation_images:
        task_result.metadata["annotation_images"] = annotation_images
    if chart_description_text:
        task_result.metadata["chart_description"] = chart_description_text
    _sanitize_metadata(task_result.metadata)
    return task_result


def _run_benchmark_thread(
    active_run: _ActiveRun,
    dm: DatasetManager,
    result_manager: ResultManager,
    runner_config: dict[str, Any],
    benchmark_config: dict[str, Any],
    request_config: dict[str, Any],
) -> None:
    """Execute a benchmark run in a background thread."""
    start_time = active_run.start_time
    run_id = active_run.run_id

    try:
        # Create runner
        try:
            runner = LLMRunner.from_config(runner_config)
            if not runner.is_available():
                with active_run.lock:
                    active_run.status = "error"
                    active_run.error = "Model/service is not available"
                return
        except Exception as e:
            with active_run.lock:
                active_run.status = "error"
                active_run.error = f"Failed to create runner: {e}"
            return

        model_info = runner.get_model_info()
        with active_run.lock:
            active_run.model_info = model_info

        # Discover charts and tasks
        charts = dm.list_charts()
        chart_ids_filter = request_config.get("chart_ids")
        task_ids_filter = request_config.get("task_ids")
        if chart_ids_filter:
            charts = [c for c in charts if c.chart_id in chart_ids_filter]

        total_tasks = 0
        tasks_by_chart: dict[str, Any] = {}
        charts_info: dict[str, Any] = {}

        for chart in charts:
            chart_tasks = dm.list_tasks(chart.chart_id)
            if task_ids_filter:
                chart_tasks = [t for t in chart_tasks if t.task_id in task_ids_filter]
            if chart_tasks:
                tasks_by_chart[chart.chart_id] = chart_tasks
                charts_info[chart.chart_id] = chart
                total_tasks += len(chart_tasks)

        with active_run.lock:
            active_run.status = "running"
            active_run.total_tasks = total_tasks

        # Set up run directory and executor
        run_dir = result_manager._get_run_dir(run_id)
        run_dir.mkdir(parents=True, exist_ok=True)

        input_types = request_config.get("input_types", ["vegalite"])
        output_type = request_config.get("output_type", "d3")
        prompt_level = request_config.get("prompt_level", "detailed")
        chart_description_levels = request_config.get("chart_description_levels")

        executor_config = TaskExecutorConfig(
            input_types=input_types if input_types else None,
            output_type=output_type,
            allow_partial_credit=True,
            save_detailed=True,
            system_prompt=None,
            prompt_level=prompt_level,
            chart_description_levels=chart_description_levels,
        )
        task_executor = TaskExecutor(dm, executor_config)

        completed = 0
        chart_results: list[ChartResult] = []
        flat_results: list[dict[str, Any]] = []
        cancelled = False

        for chart_id, tasks in tasks_by_chart.items():
            if active_run.cancel_event.is_set():
                cancelled = True
                break

            chart_info = charts_info[chart_id]
            task_results: list[TaskResultData] = []

            chart_description_text: str | None = None
            if chart_description_levels:
                chart_description_text = build_chart_description(
                    chart_info.chart_descriptions, chart_description_levels
                )

            for task in tasks:
                if active_run.cancel_event.is_set():
                    cancelled = True
                    break

                task_id = task.task_id
                task_type = task.task_type
                selected_prompt = select_prompt_text(task.prompts, prompt_level)

                with active_run.lock:
                    active_run.current_task = {"chart_id": chart_id, "task_id": task_id}
                    active_run.progress = completed / total_tasks if total_tasks > 0 else 0

                exec_result = task_executor.run_task(runner, task.raw_config, chart_id)
                inputs_used = exec_result.task_result.metadata.get("inputs_used", [])
                task_result = process_task_result_after_run(
                    exec_result,
                    run_dir,
                    chart_id,
                    task_id,
                    chart_info.chart_dir,
                    chart_info.chart_descriptions,
                    inputs_used,
                    chart_description_text,
                    None,
                )
                task_results.append(task_result)

                evaluation = task_result.evaluation
                has_error = "error" in evaluation
                input_code_entries = _build_input_code_entries(dm, chart_id, inputs_used)
                annotation_images = task_result.metadata.get("annotation_images") or {}

                manual_evaluator = _create_manual_evaluator(task_result.metadata, evaluation, task_type)
                manual_questions = manual_evaluator.get_questions()

                if has_error:
                    error_msg = evaluation.get("error", "Unknown error")
                    effective_score, effective_max, score_source = 0, 0, "none"
                else:
                    error_msg = None
                    effective_score, effective_max, score_source = task_result.get_effective_score()

                result_dict = sanitize_for_json({
                    "chart_id": chart_id,
                    "task_id": task_id,
                    "task_type": task_type,
                    "chart_description": chart_description_text,
                    "prompt": selected_prompt,
                    "full_prompt": task_result.full_prompt,
                    "model_output": task_result.model_output,
                    "input_code": input_code_entries,
                    "output_type": task_result.metadata.get("output_type"),
                    "evaluation": evaluation,
                    "inputs_used": inputs_used,
                    "status": "error" if has_error else "completed",
                    "error": error_msg,
                    "duration_seconds": task_result.duration_seconds,
                    "annotation_images": annotation_images or None,
                    "output_render_error": task_result.metadata.get("output_render_error"),
                    "input_render_errors": task_result.metadata.get("input_render_errors"),
                    "manual_evaluation": None if has_error else task_result.manual_evaluation,
                    "manual_evaluation_questions": manual_questions,
                    "effective_score": effective_score,
                    "effective_max_score": effective_max,
                    "score_source": score_source,
                })
                flat_results.append(result_dict)

                completed += 1
                with active_run.lock:
                    active_run.results = list(flat_results)
                    active_run.completed_count = completed
                    active_run.progress = completed / total_tasks if total_tasks > 0 else 1

            if not cancelled:
                chart_results.append(ChartResult(
                    chart_id=chart_id,
                    chart_type=chart_info.chart_type,
                    task_results=task_results,
                    description=chart_info.description,
                    chart_descriptions=chart_info.chart_descriptions,
                ))

        # Save results
        end_time = datetime.now()

        if chart_results:
            benchmark_run = result_manager.create_run(
                model_info=model_info,
                benchmark_config=benchmark_config,
                chart_results=chart_results,
                start_time=start_time,
                end_time=end_time,
                run_id=run_id,
            )
            result_manager.save_run(benchmark_run)

            with active_run.lock:
                active_run.summary = {
                    "total_tasks": benchmark_run.summary.total_tasks,
                    "completed": benchmark_run.summary.total_tasks - benchmark_run.summary.errors,
                    "errors": benchmark_run.summary.errors,
                    "correct": benchmark_run.summary.total_correct,
                    "accuracy": benchmark_run.summary.accuracy,
                    "total_score": benchmark_run.summary.total_score,
                    "max_score": benchmark_run.summary.max_possible_score,
                    "score_percentage": benchmark_run.summary.score_percentage,
                    "qa_tasks": benchmark_run.summary.qa_tasks,
                    "annotation_tasks": benchmark_run.summary.annotation_tasks,
                }

        final_status = "stopped" if cancelled else "completed"
        with active_run.lock:
            active_run.status = final_status
            active_run.current_task = None
            active_run.progress = 1.0 if not cancelled else active_run.progress

    except Exception as e:
        traceback.print_exc()
        with active_run.lock:
            active_run.status = "error"
            active_run.error = str(e)
            active_run.current_task = None


class RunManager:
    """Manages background benchmark runs with thread-safe state tracking."""

    def __init__(self) -> None:
        self._active_runs: dict[str, _ActiveRun] = {}
        self._lock = threading.Lock()

    def start_run(
        self,
        llm_config: dict[str, Any],
        dataset_id: str,
        dm: DatasetManager,
        result_manager: ResultManager,
        chart_ids: list[str] | None = None,
        task_ids: list[str] | None = None,
        input_types: list[str] | None = None,
        output_type: str = "d3",
        prompt_level: str = "detailed",
        chart_description_levels: list[str] | None = None,
    ) -> str:
        """Start a benchmark run in a background thread. Returns the run_id."""
        self._cleanup_completed()

        api_key = _resolve_api_key(llm_config)

        runner_config = {
            "type": llm_config["provider"],
            "model_name": llm_config["model_name"],
            "supports_vision": llm_config.get("supports_vision", False),
            "supports_image_generation": llm_config.get("supports_image_generation", False),
            "image_generation_model": llm_config.get("image_generation_model", "gpt-image-1.5"),
            "image_generation_quality": llm_config.get("image_generation_quality", "high"),
            "temperature": llm_config.get("temperature", 0.1),
            "max_tokens": llm_config.get("max_tokens", 16384),
            "timeout": llm_config.get("timeout", 1800),
        }
        if api_key:
            runner_config["api_key"] = api_key
        if llm_config.get("base_url"):
            runner_config["base_url"] = llm_config["base_url"]

        start_time = datetime.now()
        run_id = result_manager._generate_run_id(llm_config["model_name"], start_time)

        benchmark_config = {
            "dataset_id": dataset_id,
            "input_types": input_types or ["vegalite"],
            "output_type": output_type,
            "chart_ids": chart_ids,
            "task_ids": task_ids,
            "prompt_level": prompt_level,
            "chart_description_levels": chart_description_levels,
        }

        request_config = {
            "chart_ids": chart_ids,
            "task_ids": task_ids,
            "input_types": input_types or ["vegalite"],
            "output_type": output_type,
            "prompt_level": prompt_level,
            "chart_description_levels": chart_description_levels,
        }

        active_run = _ActiveRun(
            run_id=run_id,
            config=benchmark_config,
            model_name=llm_config["model_name"],
        )
        active_run.start_time = start_time

        thread = threading.Thread(
            target=_run_benchmark_thread,
            args=(active_run, dm, result_manager, runner_config, benchmark_config, request_config),
            daemon=True,
            name=f"benchmark-{run_id}",
        )
        active_run.thread = thread

        with self._lock:
            self._active_runs[run_id] = active_run

        thread.start()
        return run_id

    def get_active_runs(self) -> list[ActiveRunInfo]:
        """Return lightweight info for all non-terminal runs."""
        self._cleanup_completed()
        with self._lock:
            runs = list(self._active_runs.values())
        return [r.get_info() for r in runs]

    def get_active_run_detail(self, run_id: str) -> ActiveRunDetail | None:
        """Return full detail for a specific active run, or None if not found."""
        with self._lock:
            active_run = self._active_runs.get(run_id)
        if active_run is None:
            return None
        return active_run.get_detail()

    def stop_run(self, run_id: str) -> bool:
        """Signal a run to stop. Returns True if the run was found."""
        with self._lock:
            active_run = self._active_runs.get(run_id)
        if active_run is None:
            return False
        active_run.cancel_event.set()
        with active_run.lock:
            if active_run.status == "running":
                active_run.status = "stopping"
        return True

    def is_active(self, run_id: str) -> bool:
        """Check if a run_id is currently managed as an active run."""
        with self._lock:
            return run_id in self._active_runs

    def _cleanup_completed(self) -> None:
        """Remove runs that have been in a terminal state for over 60 seconds."""
        with self._lock:
            to_remove = []
            for run_id, run in self._active_runs.items():
                with run.lock:
                    if run.status in ("completed", "stopped", "error"):
                        if run.thread is not None and not run.thread.is_alive():
                            to_remove.append(run_id)
            for run_id in to_remove:
                del self._active_runs[run_id]

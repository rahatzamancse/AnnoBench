"""
Background Run Manager for AnnoBench.

Manages benchmark runs in background threads, enabling multiple concurrent runs
that persist independently of browser connections. Each run executes in its own
daemon thread with thread-safe state management and cancellation support.
"""

import logging
import os
import shutil
import tempfile
import threading
import traceback
import uuid
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

from annobench.dataset_manager import DatasetManager
from annobench.evaluators.diff_processor import DiffProcessor, sanitize_for_json
from annobench.result_manager import (
    BenchmarkSummary,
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

logger = logging.getLogger(__name__)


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
        self.batch_run_id: str | None = None
        self.batch_model_index: int | None = None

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


def _sanitize_metadata(metadata: dict) -> dict:
    if not metadata:
        return metadata
    return {
        k: v for k, v in metadata.items()
        if not (k.endswith('_base64') or k == 'base64'
                or (isinstance(v, str) and v.startswith('/tmp/')))
    }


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
    task_dir: Path,
    chart_id: str,
    task_id: str,
    chart_dir: Path,
    chart_descriptions: list[dict[str, Any]],
    inputs_used: list[str],
    chart_description_text: str | None,
    old_task_result: TaskResultData | None,
) -> TaskResultData:
    """
    Copy images into task_dir/<images_id>/, attach annotation_images and
    chart_description to task metadata, preserve manual_evaluations from
    old_task_result, and return the task result.

    Image paths stored in annotation_images are relative to task_dir,
    e.g. "<images_id>/annotated.png".  The images_id is a random token
    so the same folder can be shared across runs with identical config.
    """
    task_result = exec_result.task_result
    if old_task_result is not None:
        task_result.manual_evaluations = old_task_result.manual_evaluations

    images_id = uuid.uuid4().hex[:12]
    annotation_images: dict[str, Any] = {}
    images_dir = task_dir / images_id

    if exec_result.rendered_output_image_path:
        out_src = Path(exec_result.rendered_output_image_path)
        if out_src.exists():
            images_dir.mkdir(parents=True, exist_ok=True)
            annotated_rel = f"{images_id}/annotated.png"
            shutil.copy2(out_src, task_dir / annotated_rel)
            annotation_images["annotated"] = annotated_rel

    original_saved_path: Path | None = None
    if "image" in inputs_used:
        raster_path = chart_dir / "render.png"
        if raster_path.exists():
            images_dir.mkdir(parents=True, exist_ok=True)
            original_rel = f"{images_id}/original.png"
            shutil.copy2(raster_path, task_dir / original_rel)
            annotation_images["original"] = original_rel
            original_saved_path = raster_path

    input_images: dict[str, str] = {}
    if exec_result.rendered_input_image_paths:
        for input_type_key, img_path in exec_result.rendered_input_image_paths.items():
            inp_src = Path(img_path)
            if inp_src.exists():
                images_dir.mkdir(parents=True, exist_ok=True)
                rel = f"{images_id}/input_{input_type_key}.png"
                shutil.copy2(inp_src, task_dir / rel)
                input_images[input_type_key] = rel
                if original_saved_path is None:
                    original_saved_path = inp_src
    if input_images:
        annotation_images["input_images"] = input_images

    if annotation_images.get("annotated") and original_saved_path is not None:
        try:
            diff_proc = DiffProcessor({})
            out_path_for_diff = task_dir / annotation_images["annotated"]
            diff_result = diff_proc.pixel_diff(
                str(original_saved_path),
                str(out_path_for_diff),
            )
            if diff_result.diff_image is not None:
                import cv2
                diff_rel = f"{images_id}/diff.png"
                cv2.imwrite(str(task_dir / diff_rel), diff_result.diff_image)
                annotation_images["diff"] = diff_rel
        except Exception as e:
            logger.warning("Failed to compute diff for %s/%s: %s", chart_id, task_id, e)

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
    datasets: list[tuple[str, DatasetManager]],
    result_manager: ResultManager,
    runner_config: dict[str, Any],
    benchmark_config: dict[str, Any],
    request_config: dict[str, Any],
) -> None:
    """Execute a benchmark run in a background thread across multiple datasets."""
    start_time = active_run.start_time
    run_id = active_run.run_id
    raw_task_ids_by_dataset: dict[str, list[list[str]]] | None = request_config.get("task_ids_by_dataset")
    batch_run_id: str | None = active_run.batch_run_id
    batch_model_index: int | None = active_run.batch_model_index
    chart_results: list[ChartResult] = []

    def _fallback_model_info() -> dict[str, Any]:
        return {
            "model_name": runner_config.get("model_name", "unknown"),
            "model_type": runner_config.get("type", "unknown"),
            "config": {
                "temperature": runner_config.get("temperature"),
                "image_generation_model": runner_config.get("image_generation_model", ""),
            },
        }

    def _finalize_batch_slice(mi: dict[str, Any], crs: list[ChartResult], dur: float, st: str) -> None:
        if batch_run_id is None or batch_model_index is None:
            return
        summ = (
            result_manager.compute_summary(crs)
            if crs
            else BenchmarkSummary(total_tasks=0, total_charts=0, qa_tasks=0, annotation_tasks=0, errors=0)
        )
        result_manager.finalize_batch_sub_run(batch_run_id, batch_model_index, mi, summ, dur, st)

    if active_run.cancel_event.is_set():
        with active_run.lock:
            active_run.status = "stopped"
            active_run.current_task = None
        _finalize_batch_slice(_fallback_model_info(), [], 0.0, "stopped")
        return

    try:
        try:
            runner = LLMRunner.from_config(runner_config)
            if not runner.is_available():
                with active_run.lock:
                    active_run.status = "error"
                    active_run.error = "Model/service is not available"
                _finalize_batch_slice(_fallback_model_info(), [], 0.0, "error")
                return
        except Exception as e:
            with active_run.lock:
                active_run.status = "error"
                active_run.error = f"Failed to create runner: {e}"
            _finalize_batch_slice(_fallback_model_info(), [], 0.0, "error")
            return

        model_info = runner.get_model_info()
        with active_run.lock:
            active_run.model_info = model_info

        if batch_run_id is not None and batch_model_index is not None:
            result_manager.register_batch_sub_model_info(batch_run_id, batch_model_index, model_info)

        input_types = request_config.get("input_types", ["vegalite"])
        output_type = request_config.get("output_type", "d3")
        prompt_level = request_config.get("prompt_level", "Execution")
        chart_description_levels = request_config.get("chart_description_levels")

        executor_config = TaskExecutorConfig(
            input_types=input_types if input_types else None,
            output_type=output_type,
            save_detailed=True,
            system_prompt=None,
            prompt_level=prompt_level,
            chart_description_levels=chart_description_levels,
        )

        # Build combined task list across all datasets
        # Each entry: (dataset_id, dm, task_executor, chart_id, chart_info, tasks)
        work_items: list[tuple[str, DatasetManager, TaskExecutor, str, Any, list]] = []
        total_tasks = 0

        for dataset_id, dm in datasets:
            task_executor = TaskExecutor(dm, executor_config)
            allowed_pairs: set[tuple[str, str]] | None = None
            if raw_task_ids_by_dataset is not None:
                raw_pairs = raw_task_ids_by_dataset.get(dataset_id)
                allowed_pairs = {(p[0], p[1]) for p in raw_pairs} if raw_pairs else set()
            charts = dm.list_charts()

            for chart in charts:
                chart_inputs = dm.get_chart_inputs(chart.chart_id, input_types if input_types else None)
                if not chart_inputs:
                    continue

                chart_tasks = dm.list_tasks(chart.chart_id)
                if allowed_pairs is not None:
                    chart_tasks = [t for t in chart_tasks if (chart.chart_id, t.task_id) in allowed_pairs]
                if prompt_level:
                    chart_tasks = [
                        t for t in chart_tasks
                        if any(p.get("level") == prompt_level for p in t.prompts)
                    ]
                if chart_tasks:
                    work_items.append((dataset_id, dm, task_executor, chart.chart_id, chart, chart_tasks))
                    total_tasks += len(chart_tasks)

        timestamp = start_time.isoformat()

        with active_run.lock:
            active_run.status = "running"
            active_run.total_tasks = total_tasks

        if batch_run_id is None:
            result_manager.init_run_index(run_id, timestamp, model_info, benchmark_config)

        completed = 0
        flat_results: list[dict[str, Any]] = []
        cancelled = False

        for dataset_id, dm, task_executor, chart_id, chart_info, tasks in work_items:
            if active_run.cancel_event.is_set():
                cancelled = True
                break

            chart_task_results: list[TaskResultData] = []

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
                    active_run.current_task = {"dataset_id": dataset_id, "chart_id": chart_id, "task_id": task_id}
                    active_run.progress = completed / total_tasks if total_tasks > 0 else 0

                existing = result_manager.find_matching_task_result(
                    dataset_id, chart_id, task_id, model_info, benchmark_config,
                )

                reused = existing is not None
                if existing is not None:
                    result_dict = dict(existing.get("result", {}))
                    old_images = existing.get("images", {})
                    if old_images:
                        md = dict(result_dict.get("metadata", {}))
                        md["annotation_images"] = old_images
                        result_dict["metadata"] = md
                    task_result = TaskResultData.from_dict(result_dict)
                    task_result.metadata["reused"] = True
                    old_vlm_evals = existing.get("vlm_evaluations", [])
                    if old_vlm_evals:
                        task_result.metadata["_vlm_evaluations"] = old_vlm_evals
                    inputs_used = task_result.metadata.get("inputs_used", [])
                else:
                    exec_result = task_executor.run_task(runner, task.raw_config, chart_id)
                    inputs_used = exec_result.task_result.metadata.get("inputs_used", [])

                    task_dir = result_manager.get_task_dir(dataset_id, chart_id, task_id)
                    task_result = process_task_result_after_run(
                        exec_result,
                        task_dir,
                        chart_id,
                        task_id,
                        chart_info.chart_dir,
                        chart_info.chart_descriptions,
                        inputs_used,
                        chart_description_text,
                        None,
                    )

                vlm_evals_from_entry = task_result.metadata.get("_vlm_evaluations", [])

                if batch_run_id is not None:
                    sub_rid = (
                        f"{batch_run_id}_m{batch_model_index}"
                        if batch_model_index is not None
                        else None
                    )
                    result_manager.save_task_incremental_for_batch(
                        batch_run_id,
                        model_info,
                        benchmark_config,
                        dataset_id,
                        chart_id,
                        task_result,
                        sub_run_id=sub_rid,
                    )
                else:
                    result_manager.save_task_incremental(
                        model_info, benchmark_config,
                        run_id, dataset_id, chart_id, task_result,
                    )

                chart_task_results.append(task_result)

                evaluation = task_result.evaluation
                has_error = "error" in evaluation
                input_code_entries = _build_input_code_entries(dm, chart_id, inputs_used)
                annotation_images = task_result.metadata.get("annotation_images") or {}

                task_data = result_manager._load_task_results_file(dataset_id, chart_id, task_id)
                manual_questions = task_data.get("manual_evaluation_questions", [])

                if has_error:
                    error_msg = evaluation.get("error", "Unknown error")
                    effective_rubric_scores, score_source = {}, "none"
                else:
                    error_msg = None
                    effective_rubric_scores, score_source = task_result.get_effective_rubric_scores()

                result_dict = sanitize_for_json({
                    "chart_id": chart_id,
                    "task_id": task_id,
                    "task_type": task_type,
                    "dataset_id": dataset_id,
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
                    "manual_evaluations": {} if has_error else (task_result.manual_evaluations or {}),
                    "manual_evaluation_questions": manual_questions,
                    "effective_rubric_scores": effective_rubric_scores,
                    "score_source": score_source,
                    "reused": reused,
                    "vlm_evaluations": vlm_evals_from_entry,
                })
                flat_results.append(result_dict)

                completed += 1
                with active_run.lock:
                    active_run.results = list(flat_results)
                    active_run.completed_count = completed
                    active_run.progress = completed / total_tasks if total_tasks > 0 else 1

            if chart_task_results:
                chart_results.append(ChartResult(
                    chart_id=chart_id,
                    chart_type=chart_info.chart_type,
                    task_results=chart_task_results,
                    dataset_id=dataset_id,
                    description=chart_info.description,
                    chart_descriptions=chart_info.chart_descriptions,
                ))

        end_time = datetime.now()
        duration = (end_time - start_time).total_seconds()
        final_status = "stopped" if cancelled else "completed"

        summary = result_manager.compute_summary(chart_results)
        if batch_run_id is not None:
            _finalize_batch_slice(model_info, chart_results, duration, final_status)
        else:
            result_manager.finalize_run(run_id, summary, duration, final_status)

        with active_run.lock:
            active_run.summary = {
                "total_tasks": summary.total_tasks,
                "completed": summary.total_tasks - summary.errors,
                "errors": summary.errors,
                "qa_tasks": summary.qa_tasks,
                "annotation_tasks": summary.annotation_tasks,
                "rubric_averages": summary.rubric_averages,
                "rubric_counts": summary.rubric_counts,
            }
            active_run.status = final_status
            active_run.current_task = None
            active_run.progress = 1.0 if not cancelled else active_run.progress

    except Exception as e:
        traceback.print_exc()
        with active_run.lock:
            active_run.status = "error"
            active_run.error = str(e)
            active_run.current_task = None
        mi = active_run.model_info or _fallback_model_info()
        _finalize_batch_slice(mi, chart_results, 0.0, "error")


class RunManager:
    """Manages background benchmark runs with thread-safe state tracking."""

    def __init__(self) -> None:
        self._active_runs: dict[str, _ActiveRun] = {}
        self._lock = threading.Lock()

    def start_run(
        self,
        llm_config: dict[str, Any],
        datasets: list[tuple[str, DatasetManager]],
        result_manager: ResultManager,
        task_ids_by_dataset: dict[str, list[list[str]]] | None = None,
        input_types: list[str] | None = None,
        output_type: str = "d3",
        prompt_level: str = "Execution",
        chart_description_levels: list[str] | None = None,
        batch_run_id: str | None = None,
        batch_model_index: int | None = None,
        active_run_id: str | None = None,
    ) -> str:
        """Start a benchmark run in a background thread. Returns the active run_id."""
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
        if batch_run_id is not None:
            if batch_model_index is None:
                raise ValueError("batch_model_index required when batch_run_id is set")
            run_id = active_run_id or f"{batch_run_id}_m{batch_model_index}"
        else:
            run_id = result_manager._generate_run_id(llm_config["model_name"], start_time)

        dataset_ids = [ds_id for ds_id, _ in datasets]
        benchmark_config = {
            "dataset_ids": dataset_ids,
            "input_types": input_types or ["vegalite"],
            "output_type": output_type,
            "task_ids_by_dataset": task_ids_by_dataset,
            "prompt_level": prompt_level,
            "chart_description_levels": chart_description_levels,
        }

        request_config = {
            "task_ids_by_dataset": task_ids_by_dataset,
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
        if batch_run_id is not None:
            active_run.batch_run_id = batch_run_id
            active_run.batch_model_index = batch_model_index

        thread = threading.Thread(
            target=_run_benchmark_thread,
            args=(active_run, datasets, result_manager, runner_config, benchmark_config, request_config),
            daemon=True,
            name=f"benchmark-{run_id}",
        )
        active_run.thread = thread

        with self._lock:
            self._active_runs[run_id] = active_run

        thread.start()
        return run_id

    def get_active_runs(self) -> list[ActiveRunInfo]:
        self._cleanup_completed()
        with self._lock:
            runs = list(self._active_runs.values())
        return [r.get_info() for r in runs]

    def get_active_run_detail(self, run_id: str) -> ActiveRunDetail | None:
        with self._lock:
            active_run = self._active_runs.get(run_id)
        if active_run is None:
            return None
        return active_run.get_detail()

    def stop_run(self, run_id: str) -> list[str]:
        """Stop this run and every active slice that shares the same batch_run_id.

        Returns run_ids that received a cancel/stopping signal (empty if run_id unknown).
        """
        with self._lock:
            active_run = self._active_runs.get(run_id)
            if active_run is None:
                return []
            batch_id = active_run.batch_run_id
            if batch_id is not None:
                targets = [r for r in self._active_runs.values() if r.batch_run_id == batch_id]
            else:
                targets = [active_run]

        stopped: list[str] = []
        for ar in targets:
            ar.cancel_event.set()
            with ar.lock:
                if ar.status == "running":
                    ar.status = "stopping"
                elif ar.status in ("pending", "starting"):
                    ar.status = "stopping"
            stopped.append(ar.run_id)
        return stopped

    def is_active(self, run_id: str) -> bool:
        with self._lock:
            return run_id in self._active_runs

    def start_sequential_batch(
        self,
        llm_configs: list[dict[str, Any]],
        datasets: list[tuple[str, DatasetManager]],
        result_manager: ResultManager,
        task_ids_by_dataset: dict[str, list[list[str]]] | None = None,
        input_types: list[str] | None = None,
        output_type: str = "d3",
        prompt_level: str = "Execution",
        chart_description_levels: list[str] | None = None,
        batch_run_id: str | None = None,
    ) -> list[str]:
        """Start multiple benchmark runs sequentially. Returns all active run_ids immediately."""
        self._cleanup_completed()
        start_time = datetime.now()

        dataset_ids = [ds_id for ds_id, _ in datasets]
        benchmark_config = {
            "dataset_ids": dataset_ids,
            "input_types": input_types or ["vegalite"],
            "output_type": output_type,
            "task_ids_by_dataset": task_ids_by_dataset,
            "prompt_level": prompt_level,
            "chart_description_levels": chart_description_levels,
        }

        request_config = {
            "task_ids_by_dataset": task_ids_by_dataset,
            "input_types": input_types or ["vegalite"],
            "output_type": output_type,
            "prompt_level": prompt_level,
            "chart_description_levels": chart_description_levels,
        }

        run_entries: list[tuple[str, _ActiveRun, dict[str, Any]]] = []

        for i, llm_config in enumerate(llm_configs):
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

            if batch_run_id is not None:
                run_id = f"{batch_run_id}_m{i}"
            else:
                run_id = result_manager._generate_run_id(llm_config["model_name"], start_time)
            active_run = _ActiveRun(
                run_id=run_id,
                config=benchmark_config,
                model_name=llm_config["model_name"],
            )
            active_run.start_time = start_time
            active_run.status = "pending"
            if batch_run_id is not None:
                active_run.batch_run_id = batch_run_id
                active_run.batch_model_index = i

            with self._lock:
                self._active_runs[run_id] = active_run

            run_entries.append((run_id, active_run, runner_config))

        coordinator = threading.Thread(
            target=self._sequential_coordinator,
            args=(run_entries, datasets, result_manager, benchmark_config, request_config),
            daemon=True,
            name="sequential-batch",
        )
        coordinator.start()

        return [run_id for run_id, _, _ in run_entries]

    def _sequential_coordinator(
        self,
        run_entries: list[tuple[str, "_ActiveRun", dict[str, Any]]],
        datasets: list[tuple[str, DatasetManager]],
        result_manager: ResultManager,
        benchmark_config: dict[str, Any],
        request_config: dict[str, Any],
    ) -> None:
        """Run benchmark threads one at a time in sequence."""
        for _run_id, active_run, runner_config in run_entries:
            thread = threading.Thread(
                target=_run_benchmark_thread,
                args=(active_run, datasets, result_manager, runner_config, benchmark_config, request_config),
                daemon=True,
                name=f"benchmark-{active_run.run_id}",
            )
            active_run.thread = thread
            thread.start()
            thread.join()

    def _cleanup_completed(self) -> None:
        with self._lock:
            to_remove = []
            for run_id, run in self._active_runs.items():
                with run.lock:
                    if run.status in ("completed", "stopped", "error"):
                        if run.thread is not None and not run.thread.is_alive():
                            to_remove.append(run_id)
            for run_id in to_remove:
                del self._active_runs[run_id]

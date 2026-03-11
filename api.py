#!/usr/bin/env -S uv run --script
"""
AnnoBench API Server
FastAPI backend for the annotation benchmark visualization webapp.
"""

import asyncio
import base64
import json
import os
import shutil
import tempfile
import traceback
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from PIL import Image
from pydantic import BaseModel

# Import AnnoBench components
from annobench.evaluators import (
    EvaluatorFactory,
    ManualEvaluator,
    VLMJudge,
)
from annobench.scoring_rubrics import SCORING_RUBRICS
from annobench.models import ModelFactory
from annobench.runners import LLMRunner
from annobench.dataset_manager import (
    ChartNotFoundError,
    DatasetNotFoundError,
    MultiDatasetManager,
)
from annobench.result_manager import (
    ResultManager,
    BenchmarkRun,
    ChartResult,
    TaskResult as TaskResultData,
    RunNotFoundError,
)
from annobench.task_executor import TaskExecutor, TaskExecutorConfig, PreparedTask, select_prompt_text, build_chart_description
from annobench.evaluators.diff_processor import DiffProcessor, sanitize_for_json
from annobench.renderers import RendererFactory, RendererError
from annobench.revisit_exporter import export_revisit_study, RevisitExportError, RevisitStudyMetadata

app = FastAPI(
    title="AnnoBench API",
    description="API for chart annotation benchmark visualization",
    version="1.0.0",
)

# CORS middleware for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize managers (populated in main or on import)
datasets: MultiDatasetManager = MultiDatasetManager()
result_manager = ResultManager()

# In-memory state for active batch runs
active_batches: dict[str, asyncio.Task] = {}

# Create API router (nginx handles /api prefix stripping)
router = APIRouter()


def _get_dataset_manager(dataset_id: str):
    """Resolve a dataset_id to its DatasetManager, or raise 404."""
    try:
        return datasets.get_manager(dataset_id)
    except DatasetNotFoundError:
        raise HTTPException(status_code=404, detail=f"Dataset not found: {dataset_id}")


# =============================================================================
# Pydantic Models
# =============================================================================

class ChartDescriptionEntry(BaseModel):
    text: str
    level: str
    order: Optional[int] = None


class ChartInfoResponse(BaseModel):
    chart_id: str
    chart_type: str
    description: str
    chart_dir: str
    available_formats: List[str]
    metadata: Dict[str, Any]
    chart_descriptions: List[ChartDescriptionEntry] = []


class PromptEntry(BaseModel):
    text: str
    level: str


class TaskInfoResponse(BaseModel):
    task_id: str
    task_type: str
    tags: List[str] = []
    description: str
    prompts: List[PromptEntry]
    evaluation_method: str
    points: int
    output_format: Optional[str] = None
    expected_annotations: Optional[Any] = None
    expected_answers: Optional[List[str]] = None


class LLMConfig(BaseModel):
    provider: str
    model_name: str
    api_key: Optional[str] = None
    base_url: Optional[str] = None
    supports_vision: bool = False
    supports_image_generation: bool = False
    image_generation_model: str = "gpt-image-1.5"
    image_generation_quality: str = "high"
    temperature: float = 0.1
    max_tokens: int = 16384
    timeout: int = 600


class BenchmarkRequest(BaseModel):
    dataset_id: str
    llm_config: LLMConfig
    chart_ids: Optional[List[str]] = None
    task_ids: Optional[List[str]] = None
    input_types: List[str] = ["vegalite"]
    output_type: str = "d3"
    prompt_level: str = "detailed"
    chart_description_levels: Optional[List[str]] = None


class ManualEvaluationSubmission(BaseModel):
    responses: List[Dict[str, Any]]
    evaluator_id: Optional[str] = None
    notes: Optional[str] = None


class RevisitStudyRequest(BaseModel):
    study_name: str
    title: Optional[str] = None
    authors: Optional[List[str]] = None
    description: Optional[str] = None
    organizations: Optional[List[str]] = None
    contact_email: Optional[str] = None


class VLMJudgeRequest(BaseModel):
    vlm_config: LLMConfig


class CostEstimateResponse(BaseModel):
    total_charts: int
    total_tasks: int
    tasks_with_image_input: int
    tasks_with_image_output: int
    estimated_prompt_tokens: int
    estimated_completion_tokens: int
    image_output_size_counts: Dict[str, int]
    task_type_counts: Dict[str, int]
    input_type_counts: Dict[str, int]


# =============================================================================
# Helper Functions
# =============================================================================

def _sanitize_data_dict(data: dict) -> dict:
    if not data:
        return data
    sanitized = {}
    for k, v in data.items():
        if k.endswith('_base64') or k == 'base64':
            continue
        if isinstance(v, str) and v.startswith('/'):
            sanitized[k] = f"[file: {Path(v).name}]"
        elif isinstance(v, dict):
            sanitized[k] = _sanitize_data_dict(v)
        elif isinstance(v, list):
            sanitized[k] = [
                _sanitize_data_dict(item) if isinstance(item, dict) else item
                for item in v
            ]
        else:
            sanitized[k] = v
    return sanitized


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


def _create_manual_evaluator(metadata: dict, evaluation: dict | None = None, task_type: str = "qa") -> ManualEvaluator:
    return ManualEvaluator({
        "evaluation_method": "manual",
        "evaluation_params": metadata.get("manual_evaluation_params", {}),
        "points": metadata.get("points", evaluation.get("max_score", 100) if evaluation else 100),
        "task_type": task_type,
    })


def _get_run_or_404(run_id: str) -> BenchmarkRun:
    try:
        return result_manager.get_run(run_id)
    except RunNotFoundError:
        raise HTTPException(status_code=404, detail=f"Run not found: {run_id}")


def _estimate_image_output_size_from_raster_path(raster_path: Path) -> str:
    size_buckets = {
        "1024x1024": (1024, 1024),
        "1536x1024": (1536, 1024),
        "1024x1536": (1024, 1536),
    }
    try:
        with Image.open(raster_path) as img:
            width, height = img.size
        input_ratio = width / height if height else 1.0
    except Exception:
        return "1024x1024"

    best_size = "1024x1024"
    best_diff = float("inf")
    for size_name, (sw, sh) in size_buckets.items():
        diff = abs(input_ratio - (sw / sh))
        if diff < best_diff:
            best_diff = diff
            best_size = size_name
    return best_size


def _build_input_code_entries(dm: Any, chart_id: str, inputs_used: list[str]) -> list[dict[str, str]] | None:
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


def _find_task_in_run(run: BenchmarkRun, chart_id: str, task_id: str):
    for cr in run.chart_results:
        if cr.chart_id == chart_id:
            for tr in cr.task_results:
                if tr.task_id == task_id:
                    return cr, tr
    raise HTTPException(
        status_code=404,
        detail=f"Task not found: {chart_id}/{task_id}",
    )


def _resolve_api_key(config: LLMConfig) -> str | None:
    api_key = config.api_key
    if not api_key:
        env_keys = {
            "openai": "OPENAI_API_KEY",
            "claude": "ANTHROPIC_API_KEY",
            "google": "GEMINI_API_KEY",
        }
        env_var = env_keys.get(config.provider)
        if env_var:
            api_key = os.environ.get(env_var, "") or None
    return api_key


def _build_runner_config(config: LLMConfig) -> dict[str, Any]:
    runner_config: dict[str, Any] = {
        "type": config.provider,
        "model_name": config.model_name,
        "supports_vision": config.supports_vision,
        "supports_image_generation": config.supports_image_generation,
        "image_generation_model": config.image_generation_model,
        "image_generation_quality": config.image_generation_quality,
        "temperature": config.temperature,
        "max_tokens": config.max_tokens,
        "timeout": config.timeout,
    }
    api_key = _resolve_api_key(config)
    if api_key:
        runner_config["api_key"] = api_key
    if config.base_url:
        runner_config["base_url"] = config.base_url
    return runner_config


def _process_exec_result(
    exec_result: Any,
    chart_id: str,
    task_id: str,
    chart_info: Any,
    chart_description_text: str | None,
    dm: Any,
    run_dir: Path,
) -> dict[str, Any]:
    """Process a TaskExecutionResult and save images to disk. Returns API-shaped result dict."""
    task_result = exec_result.task_result
    evaluation = task_result.evaluation
    has_error = "error" in evaluation
    inputs_used = task_result.metadata.get("inputs_used", [])
    input_code_entries = _build_input_code_entries(dm, chart_id, inputs_used)

    annotation_images: Dict[str, str] = {}
    images_task_dir = run_dir / "images" / chart_id / task_id

    if exec_result.rendered_output_image_path:
        out_src = Path(exec_result.rendered_output_image_path)
        if out_src.exists():
            images_task_dir.mkdir(parents=True, exist_ok=True)
            annotated_rel = f"images/{chart_id}/{task_id}/annotated.png"
            shutil.copy2(out_src, run_dir / annotated_rel)
            annotation_images["annotated"] = annotated_rel

    original_saved_path: Optional[Path] = None
    if "image" in inputs_used:
        raster_path = chart_info.chart_dir / "render.png"
        if raster_path.exists():
            images_task_dir.mkdir(parents=True, exist_ok=True)
            original_rel = f"images/{chart_id}/{task_id}/original.png"
            shutil.copy2(raster_path, run_dir / original_rel)
            annotation_images["original"] = original_rel
            original_saved_path = raster_path

    input_images: Dict[str, str] = {}
    if exec_result.rendered_input_image_paths:
        for input_type, img_path in exec_result.rendered_input_image_paths.items():
            inp_src = Path(img_path)
            if inp_src.exists():
                images_task_dir.mkdir(parents=True, exist_ok=True)
                rel = f"images/{chart_id}/{task_id}/input_{input_type}.png"
                shutil.copy2(inp_src, run_dir / rel)
                input_images[input_type] = rel
                if original_saved_path is None:
                    original_saved_path = inp_src
    if input_images:
        annotation_images["input_images"] = input_images

    if annotation_images.get("annotated") and original_saved_path:
        try:
            diff_proc = DiffProcessor({})
            out_path_for_diff = run_dir / annotation_images["annotated"]
            diff_result = diff_proc.pixel_diff(str(original_saved_path), str(out_path_for_diff))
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

    manual_evaluator = _create_manual_evaluator(task_result.metadata, evaluation, task_result.task_type)
    manual_questions = manual_evaluator.get_questions()

    if has_error:
        error_msg = evaluation.get("error", "Unknown error")
        effective_score, effective_max, score_source = 0, 0, "none"
    else:
        error_msg = None
        effective_score, effective_max, score_source = task_result.get_effective_score()

    return sanitize_for_json({
        "chart_id": chart_id,
        "task_id": task_id,
        "task_type": task_result.task_type,
        "chart_description": chart_description_text,
        "prompt": task_result.prompt,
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


# =============================================================================
# Dataset & Chart & Task Endpoints
# =============================================================================

@router.get("/")
async def root():
    return {"message": "AnnoBench API", "version": "1.0.0"}


@router.get("/datasets")
async def list_datasets():
    return [d.to_dict() for d in datasets.list_datasets()]


@router.get("/datasets/{dataset_id}/charts", response_model=List[ChartInfoResponse])
async def get_charts(dataset_id: str):
    dm = _get_dataset_manager(dataset_id)
    charts = dm.list_charts()
    return [
        ChartInfoResponse(
            chart_id=c.chart_id,
            chart_type=c.chart_type,
            description=c.description,
            chart_dir=str(c.chart_dir),
            available_formats=c.available_formats,
            metadata=c.metadata,
            chart_descriptions=[ChartDescriptionEntry(**d) for d in c.chart_descriptions],
        )
        for c in charts
    ]


@router.get("/datasets/{dataset_id}/charts/{chart_id}")
async def get_chart(dataset_id: str, chart_id: str):
    dm = _get_dataset_manager(dataset_id)
    try:
        chart_info = dm.get_chart(chart_id)
    except ChartNotFoundError:
        raise HTTPException(status_code=404, detail=f"Chart {chart_id} not found")

    formats = {}
    chart_inputs = dm.get_chart_inputs(chart_id)

    for format_type, file_path in chart_inputs.items():
        if format_type == "raster":
            formats[format_type] = {
                "type": "image",
                "path": str(file_path),
                "url": f"/datasets/{dataset_id}/charts/{chart_id}/file/{file_path.name}",
            }
        else:
            try:
                content = dm.get_chart_file_content(chart_id, format_type)
                formats[format_type] = {
                    "type": "text",
                    "content": content,
                    "path": str(file_path),
                }
            except Exception:
                formats[format_type] = {
                    "type": "binary",
                    "path": str(file_path),
                }

    return {
        "chart_id": chart_id,
        "metadata": chart_info.metadata,
        "formats": formats,
    }


@router.get("/datasets/{dataset_id}/charts/{chart_id}/file/{filename:path}")
async def get_chart_file(dataset_id: str, chart_id: str, filename: str):
    dm = _get_dataset_manager(dataset_id)
    try:
        file_path = dm.get_chart_file_path(chart_id, filename)
    except ChartNotFoundError:
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(file_path)


@router.get("/datasets/{dataset_id}/charts/{chart_id}/tasks", response_model=List[TaskInfoResponse])
async def get_chart_tasks(dataset_id: str, chart_id: str):
    dm = _get_dataset_manager(dataset_id)
    tasks = dm.list_tasks(chart_id)
    return [
        TaskInfoResponse(
            task_id=t.task_id,
            task_type=t.task_type,
            tags=t.tags,
            description=t.description,
            prompts=[PromptEntry(**p) for p in t.prompts],
            evaluation_method=t.evaluation_method,
            points=t.points,
            output_format=t.output_format,
            expected_annotations=t.expected_annotations,
            expected_answers=t.expected_answers,
        )
        for t in tasks
    ]


@router.get("/datasets/{dataset_id}/tasks")
async def get_all_tasks(dataset_id: str):
    dm = _get_dataset_manager(dataset_id)
    all_tasks = dm.get_all_tasks()
    return [
        {
            "chart_id": chart_id,
            "task_id": task.task_id,
            "task_type": task.task_type,
            "tags": task.tags,
            "description": task.description,
            "prompts": task.prompts,
            "evaluation_method": task.evaluation_method,
            "points": task.points,
            "output_format": task.output_format,
            "expected_annotations": task.expected_annotations,
            "expected_answers": task.expected_answers,
        }
        for chart_id, task in all_tasks
    ]


# =============================================================================
# Benchmark Cost Estimation
# =============================================================================

@router.post("/benchmark/estimate-cost", response_model=CostEstimateResponse)
async def estimate_benchmark_cost(request: BenchmarkRequest):
    dm = _get_dataset_manager(request.dataset_id)

    charts = dm.list_charts()
    if request.chart_ids:
        charts = [c for c in charts if c.chart_id in request.chart_ids]

    tasks_by_chart: Dict[str, list] = {}
    for chart in charts:
        chart_tasks = dm.list_tasks(chart.chart_id)
        if request.task_ids:
            chart_tasks = [t for t in chart_tasks if t.task_id in request.task_ids]
        if chart_tasks:
            tasks_by_chart[chart.chart_id] = chart_tasks

    total_tasks = sum(len(tasks) for tasks in tasks_by_chart.values())
    tasks_with_image_input = 0
    tasks_with_image_output = 0
    image_output_size_counts: Dict[str, int] = {}
    total_prompt_chars = 0
    task_type_counts: Dict[str, int] = {}
    input_type_counts: Dict[str, int] = {}

    effective_input_types = request.input_types if request.input_types else None

    for chart_id, tasks in tasks_by_chart.items():
        try:
            chart_inputs = dm.get_chart_inputs(chart_id, effective_input_types)
        except Exception:
            chart_inputs = {}

        for inp_type in chart_inputs:
            input_type_counts[inp_type] = input_type_counts.get(inp_type, 0) + 1

        text_input_chars = 0
        for inp_type in ["svg", "vegalite", "vega", "d3", "ggplot2"]:
            if inp_type in chart_inputs:
                try:
                    content = dm.get_chart_file_content(chart_id, inp_type)
                    if isinstance(content, bytes):
                        content = content.decode("utf-8", errors="replace")
                    text_input_chars += len(content)
                except Exception:
                    pass

        has_raster_input = "raster" in chart_inputs
        estimated_image_output_size = "1024x1024"
        if has_raster_input:
            try:
                raster_path = Path(chart_inputs["raster"])
                estimated_image_output_size = _estimate_image_output_size_from_raster_path(raster_path)
            except Exception:
                estimated_image_output_size = "1024x1024"

        chart_desc_chars = 0
        if request.chart_description_levels:
            try:
                chart_info = dm.get_chart(chart_id)
                desc = build_chart_description(chart_info.chart_descriptions, request.chart_description_levels)
                chart_desc_chars = len(desc) if desc else 0
            except Exception:
                pass

        for task in tasks:
            task_type_counts[task.task_type] = task_type_counts.get(task.task_type, 0) + 1
            if has_raster_input and request.llm_config.supports_vision:
                tasks_with_image_input += 1
            if task.output_format == "visualization" and request.output_type == "raster":
                tasks_with_image_output += 1
                image_output_size_counts[estimated_image_output_size] = (
                    image_output_size_counts.get(estimated_image_output_size, 0) + 1
                )
            prompt_text = select_prompt_text(task.prompts, request.prompt_level) if task.prompts else ""
            total_prompt_chars += len(prompt_text) + 300 + text_input_chars + chart_desc_chars

    estimated_prompt_tokens = total_prompt_chars // 4
    estimated_completion_tokens = request.llm_config.max_tokens * total_tasks

    return CostEstimateResponse(
        total_charts=len(tasks_by_chart),
        total_tasks=total_tasks,
        tasks_with_image_input=tasks_with_image_input,
        tasks_with_image_output=tasks_with_image_output,
        estimated_prompt_tokens=estimated_prompt_tokens,
        estimated_completion_tokens=estimated_completion_tokens,
        image_output_size_counts=image_output_size_counts,
        task_type_counts=task_type_counts,
        input_type_counts=input_type_counts,
    )


# =============================================================================
# Benchmark Run (Batch)
# =============================================================================

@router.post("/benchmark/run")
async def run_benchmark(request: BenchmarkRequest):
    """Submit a benchmark run via provider batch API. Returns immediately with run_id."""
    dm = _get_dataset_manager(request.dataset_id)
    start_time = datetime.now()

    runner_config = _build_runner_config(request.llm_config)

    try:
        runner = LLMRunner.from_config(runner_config)
        if not runner.is_available():
            raise HTTPException(status_code=503, detail="Model/service is not available")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to create runner: {str(e)}")

    model_info = runner.get_model_info()

    charts = dm.list_charts()
    if request.chart_ids:
        charts = [c for c in charts if c.chart_id in request.chart_ids]

    tasks_by_chart: Dict[str, Any] = {}
    charts_info: Dict[str, Any] = {}
    for chart in charts:
        chart_tasks = dm.list_tasks(chart.chart_id)
        if request.task_ids:
            chart_tasks = [t for t in chart_tasks if t.task_id in request.task_ids]
        if chart_tasks:
            tasks_by_chart[chart.chart_id] = chart_tasks
            charts_info[chart.chart_id] = chart

    total_tasks = sum(len(t) for t in tasks_by_chart.values())
    if total_tasks == 0:
        raise HTTPException(status_code=400, detail="No tasks found matching the request")

    run_id = result_manager._generate_run_id(runner.model_name, start_time)
    run_dir = result_manager._get_run_dir(run_id)
    run_dir.mkdir(parents=True, exist_ok=True)

    executor_config = TaskExecutorConfig(
        input_types=request.input_types if request.input_types else None,
        output_type=request.output_type,
        allow_partial_credit=True,
        save_detailed=True,
        system_prompt=None,
        prompt_level=request.prompt_level,
        chart_description_levels=request.chart_description_levels,
    )
    task_executor = TaskExecutor(dm, executor_config)

    prepared_tasks = task_executor.prepare_all_tasks(runner, tasks_by_chart, charts_info)

    submittable = [pt for pt in prepared_tasks if not pt.prepare_error]
    batch_requests = [pt.batch_request for pt in submittable]

    batch_id: str | None = None
    if batch_requests:
        try:
            batch_id = runner.submit_batch(batch_requests)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to submit batch: {str(e)}")

    batch_state = {
        "batch_id": batch_id,
        "provider": request.llm_config.provider,
        "status": "submitted" if batch_id else "completed",
        "total_tasks": total_tasks,
        "completed_task_ids": [],
        "failed_task_ids": [],
        "results": {},
        "start_time": start_time.isoformat(),
        "model_info": model_info,
        "benchmark_config": {
            "dataset_id": request.dataset_id,
            "input_types": request.input_types,
            "output_type": request.output_type,
            "chart_ids": request.chart_ids,
            "task_ids": request.task_ids,
            "chart_description_levels": request.chart_description_levels,
        },
    }

    # Process tasks that had prepare errors immediately
    for pt in prepared_tasks:
        if pt.prepare_error:
            exec_result = task_executor.evaluate_completed_task(pt, "", {})
            result_dict = _process_exec_result(
                exec_result, pt.chart_id, pt.task_id,
                charts_info.get(pt.chart_id), pt.chart_description,
                dm, run_dir,
            )
            batch_state["results"][pt.custom_id] = result_dict
            batch_state["failed_task_ids"].append(pt.custom_id)

    state_path = run_dir / "batch_state.json"
    state_path.write_text(json.dumps(batch_state, default=str))

    if batch_id:
        bg_task = asyncio.create_task(
            _batch_worker(
                run_id=run_id,
                runner=runner,
                task_executor=task_executor,
                prepared_tasks=prepared_tasks,
                charts_info=charts_info,
                dm=dm,
                batch_id=batch_id,
                batch_state=batch_state,
                start_time=start_time,
                request=request,
                model_info=model_info,
            )
        )
        active_batches[run_id] = bg_task
    else:
        batch_state["status"] = "completed"
        _finalize_run(run_id, batch_state, prepared_tasks, charts_info, start_time, request, model_info)
        state_path.write_text(json.dumps(batch_state, default=str))

    task_list = []
    for pt in prepared_tasks:
        status = "pending"
        if pt.custom_id in batch_state["results"]:
            status = batch_state["results"][pt.custom_id].get("status", "error")
        task_list.append({
            "chart_id": pt.chart_id,
            "task_id": pt.task_id,
            "status": status,
        })

    return {
        "run_id": run_id,
        "total_tasks": total_tasks,
        "model_info": model_info,
        "tasks": task_list,
    }


async def _batch_worker(
    run_id: str,
    runner: LLMRunner,
    task_executor: TaskExecutor,
    prepared_tasks: list[PreparedTask],
    charts_info: dict[str, Any],
    dm: Any,
    batch_id: str,
    batch_state: dict[str, Any],
    start_time: datetime,
    request: BenchmarkRequest,
    model_info: dict[str, Any],
):
    """Background worker that polls the provider, evaluates results, and saves state."""
    run_dir = result_manager._get_run_dir(run_id)
    state_path = run_dir / "batch_state.json"
    task_map = {pt.custom_id: pt for pt in prepared_tasks if not pt.prepare_error}
    processed_ids: set[str] = set()

    try:
        while True:
            await asyncio.sleep(15)

            try:
                status = runner.get_batch_status(batch_id)
            except Exception as e:
                print(f"Error polling batch status for {run_id}: {e}")
                continue

            batch_state["status"] = status.status

            if status.status in ("completed", "failed", "expired"):
                try:
                    results = runner.get_batch_results(batch_id)
                except Exception as e:
                    print(f"Error fetching batch results for {run_id}: {e}")
                    batch_state["status"] = "failed"
                    state_path.write_text(json.dumps(batch_state, default=str))
                    break

                for item in results:
                    if item.custom_id in processed_ids:
                        continue
                    processed_ids.add(item.custom_id)

                    pt = task_map.get(item.custom_id)
                    if not pt:
                        continue

                    model_output = ""
                    metadata: dict[str, Any] = {}

                    if item.error:
                        metadata["error"] = item.error
                    elif item.response:
                        model_output = item.response.text
                        if item.response.usage:
                            metadata["input_tokens"] = item.response.usage.input_tokens
                            metadata["output_tokens"] = item.response.usage.output_tokens
                            metadata["total_tokens"] = item.response.usage.total_tokens
                        metadata["full_prompt"] = pt.full_prompt

                    if item.image_response and item.image_response.image_data:
                        with tempfile.NamedTemporaryFile(suffix=".png", delete=False, prefix="annobench_batch_") as f:
                            f.write(item.image_response.image_data)
                            metadata["output_image_path"] = f.name
                        model_output = "[IMAGE_OUTPUT]"

                    chart_info = charts_info.get(pt.chart_id)
                    exec_result = task_executor.evaluate_completed_task(pt, model_output, metadata)
                    result_dict = _process_exec_result(
                        exec_result, pt.chart_id, pt.task_id,
                        chart_info, pt.chart_description, dm, run_dir,
                    )
                    batch_state["results"][pt.custom_id] = result_dict

                    if result_dict.get("status") == "error":
                        batch_state["failed_task_ids"].append(pt.custom_id)
                    else:
                        batch_state["completed_task_ids"].append(pt.custom_id)

                # Mark unprocessed tasks as failed
                for cid, pt in task_map.items():
                    if cid not in processed_ids:
                        batch_state["results"][cid] = {
                            "chart_id": pt.chart_id,
                            "task_id": pt.task_id,
                            "task_type": pt.task_type,
                            "status": "error",
                            "error": f"Batch {status.status}: request not completed",
                        }
                        batch_state["failed_task_ids"].append(cid)

                batch_state["status"] = "completed"
                _finalize_run(run_id, batch_state, prepared_tasks, charts_info, start_time, request, model_info)
                state_path.write_text(json.dumps(batch_state, default=str))
                break
            else:
                # Batch still processing, check for partial results
                try:
                    results = runner.get_batch_results(batch_id)
                    for item in results:
                        if item.custom_id in processed_ids:
                            continue
                        processed_ids.add(item.custom_id)
                        pt = task_map.get(item.custom_id)
                        if not pt:
                            continue

                        model_output = ""
                        metadata: dict[str, Any] = {}
                        if item.error:
                            metadata["error"] = item.error
                        elif item.response:
                            model_output = item.response.text
                            if item.response.usage:
                                metadata["input_tokens"] = item.response.usage.input_tokens
                                metadata["output_tokens"] = item.response.usage.output_tokens
                                metadata["total_tokens"] = item.response.usage.total_tokens
                            metadata["full_prompt"] = pt.full_prompt

                        if item.image_response and item.image_response.image_data:
                            with tempfile.NamedTemporaryFile(suffix=".png", delete=False, prefix="annobench_batch_") as f:
                                f.write(item.image_response.image_data)
                                metadata["output_image_path"] = f.name
                            model_output = "[IMAGE_OUTPUT]"

                        chart_info = charts_info.get(pt.chart_id)
                        exec_result = task_executor.evaluate_completed_task(pt, model_output, metadata)
                        result_dict = _process_exec_result(
                            exec_result, pt.chart_id, pt.task_id,
                            chart_info, pt.chart_description, dm, run_dir,
                        )
                        batch_state["results"][pt.custom_id] = result_dict
                        if result_dict.get("status") == "error":
                            batch_state["failed_task_ids"].append(pt.custom_id)
                        else:
                            batch_state["completed_task_ids"].append(pt.custom_id)
                except Exception:
                    pass

                state_path.write_text(json.dumps(batch_state, default=str))

    except Exception as e:
        traceback.print_exc()
        batch_state["status"] = "failed"
        batch_state["error"] = str(e)
        state_path.write_text(json.dumps(batch_state, default=str))
    finally:
        active_batches.pop(run_id, None)


def _finalize_run(
    run_id: str,
    batch_state: dict[str, Any],
    prepared_tasks: list[PreparedTask],
    charts_info: dict[str, Any],
    start_time: datetime,
    request: BenchmarkRequest,
    model_info: dict[str, Any],
):
    """Build BenchmarkRun from batch results and save via ResultManager."""
    end_time = datetime.now()

    chart_task_results: dict[str, list[TaskResultData]] = {}
    for pt in prepared_tasks:
        result_data = batch_state["results"].get(pt.custom_id, {})
        task_result = TaskResultData(
            task_id=pt.task_id,
            task_type=pt.task_type,
            prompt=result_data.get("prompt", pt.prompt),
            full_prompt=result_data.get("full_prompt", pt.full_prompt),
            model_output=result_data.get("model_output", ""),
            expected_answers=pt.task_config.get("expected_answers") if pt.task_type != "annotation" else None,
            expected_annotations=pt.task_config.get("expected_annotations") if pt.task_type == "annotation" else None,
            evaluation=result_data.get("evaluation", {"correct": False, "score": 0, "error": "no result"}),
            duration_seconds=result_data.get("duration_seconds", 0),
            metadata={
                k: v for k, v in result_data.items()
                if k not in ("chart_id", "task_id", "task_type", "prompt", "full_prompt",
                             "model_output", "evaluation", "duration_seconds", "status", "error",
                             "effective_score", "effective_max_score", "score_source",
                             "manual_evaluation", "manual_evaluation_questions")
            },
        )
        chart_task_results.setdefault(pt.chart_id, []).append(task_result)

    chart_results: list[ChartResult] = []
    for chart_id, task_results in chart_task_results.items():
        ci = charts_info.get(chart_id)
        chart_results.append(ChartResult(
            chart_id=chart_id,
            chart_type=ci.chart_type if ci else "",
            task_results=task_results,
            description=ci.description if ci else "",
            chart_descriptions=ci.chart_descriptions if ci else [],
        ))

    benchmark_run = result_manager.create_run(
        model_info=model_info,
        benchmark_config=batch_state.get("benchmark_config", {}),
        chart_results=chart_results,
        start_time=start_time,
        end_time=end_time,
        run_id=run_id,
    )

    result_manager.save_run(benchmark_run)

    batch_state["summary"] = {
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
    batch_state["duration_seconds"] = (end_time - start_time).total_seconds()


# =============================================================================
# Batch Status Polling
# =============================================================================

@router.get("/benchmark/runs/{run_id}/status")
async def get_batch_status(run_id: str):
    """Poll for batch run status. Returns current state of all tasks."""
    run_dir = result_manager._get_run_dir(run_id)
    state_path = run_dir / "batch_state.json"

    if not state_path.exists():
        try:
            run = result_manager.get_run(run_id)
            return {
                "run_id": run_id,
                "status": "completed",
                "total_tasks": run.summary.total_tasks,
                "completed_tasks": run.summary.total_tasks - run.summary.errors,
                "failed_tasks": run.summary.errors,
                "tasks": [],
                "summary": _format_benchmark_run_response(run).get("summary"),
                "duration_seconds": run.duration_seconds,
            }
        except RunNotFoundError:
            raise HTTPException(status_code=404, detail=f"Run not found: {run_id}")

    batch_state = json.loads(state_path.read_text())

    tasks = []
    for cid, result_data in batch_state.get("results", {}).items():
        tasks.append(result_data)

    total = batch_state.get("total_tasks", 0)
    completed_count = len(batch_state.get("completed_task_ids", []))
    failed_count = len(batch_state.get("failed_task_ids", []))
    results_count = len(batch_state.get("results", {}))
    pending_count = total - results_count

    response: dict[str, Any] = {
        "run_id": run_id,
        "status": batch_state.get("status", "submitted"),
        "total_tasks": total,
        "completed_tasks": completed_count,
        "failed_tasks": failed_count,
        "pending_tasks": pending_count,
        "tasks": tasks,
        "model_info": batch_state.get("model_info"),
    }

    if batch_state.get("status") == "completed":
        response["summary"] = batch_state.get("summary")
        response["duration_seconds"] = batch_state.get("duration_seconds")

    if batch_state.get("error"):
        response["error"] = batch_state["error"]

    return response


# =============================================================================
# Benchmark Runs API
# =============================================================================

@router.get("/benchmark/runs")
async def list_benchmark_runs(
    model_name: Optional[str] = Query(None, description="Filter by model name"),
    min_accuracy: Optional[float] = Query(None, description="Minimum accuracy threshold"),
    limit: Optional[int] = Query(None, description="Maximum number of runs"),
):
    runs = result_manager.list_runs(
        model_name=model_name,
        min_accuracy=min_accuracy,
        limit=limit,
    )
    return {"runs": [r.to_dict() for r in runs], "total": len(runs)}


@router.get("/benchmark/runs/by-chart")
async def get_runs_by_chart(
    chart_id: str = Query(..., description="Chart ID to find runs for"),
    dataset_id: Optional[str] = Query(None, description="Filter by dataset ID"),
    limit: int = Query(50, ge=1, le=200, description="Maximum number of runs to return"),
):
    raw_runs = result_manager.get_runs_for_chart(chart_id=chart_id, dataset_id=dataset_id, limit=limit)
    runs = []
    for r in raw_runs:
        task_results = _format_task_results_from_chart_result(r["chart_result"])
        runs.append({
            "run_id": r["run_id"],
            "model_info": r["model_info"],
            "timestamp": r["timestamp"],
            "duration_seconds": r["duration_seconds"],
            "task_results": task_results,
        })
    return {"runs": runs}


@router.get("/benchmark/runs/latest")
async def get_latest_benchmark_run():
    run = result_manager.get_latest_run()
    if run is None:
        return {"run": None, "message": "No benchmark runs found"}
    return _format_benchmark_run_response(run)


@router.get("/benchmark/runs/{run_id}")
async def get_benchmark_run(run_id: str):
    return _format_benchmark_run_response(_get_run_or_404(run_id))


@router.delete("/benchmark/runs/{run_id}")
async def delete_benchmark_run(run_id: str):
    if result_manager.delete_run(run_id):
        return {"status": "deleted", "run_id": run_id}
    raise HTTPException(status_code=404, detail=f"Run not found: {run_id}")


@router.post("/benchmark/runs/{run_id}/tasks/{chart_id}/{task_id}/manual-evaluation")
async def submit_manual_evaluation(
    run_id: str,
    chart_id: str,
    task_id: str,
    submission: ManualEvaluationSubmission,
):
    run = _get_run_or_404(run_id)
    _, task_result = _find_task_in_run(run, chart_id, task_id)

    manual_evaluator = _create_manual_evaluator(task_result.metadata, task_result.evaluation, task_result.task_type)

    evaluation_result = manual_evaluator.evaluate_with_responses(
        responses=submission.responses,
        evaluator_id=submission.evaluator_id,
        notes=submission.notes,
    )

    if evaluation_result.get("validation_errors"):
        raise HTTPException(
            status_code=400,
            detail={
                "message": "Invalid evaluation responses",
                "errors": evaluation_result["validation_errors"],
            },
        )

    task_result.manual_evaluation = evaluation_result
    result_manager.save_run(run)

    return {
        "status": "success",
        "run_id": run_id,
        "chart_id": chart_id,
        "task_id": task_id,
        "manual_evaluation": evaluation_result,
    }


@router.get("/benchmark/runs/{run_id}/tasks/{chart_id}/{task_id}/manual-evaluation/questions")
async def get_manual_evaluation_questions(run_id: str, chart_id: str, task_id: str):
    run = _get_run_or_404(run_id)
    _, task_result = _find_task_in_run(run, chart_id, task_id)
    manual_evaluator = _create_manual_evaluator(task_result.metadata, task_result.evaluation, task_result.task_type)
    return {
        "questions": manual_evaluator.get_questions(),
        "has_existing_evaluation": task_result.manual_evaluation is not None,
        "existing_evaluation": task_result.manual_evaluation,
    }


@router.get("/benchmark/runs/{run_id}/images/{image_path:path}")
async def get_benchmark_run_image(run_id: str, image_path: str):
    run_dir = result_manager._get_run_dir(run_id)
    full_path = run_dir / image_path
    if not full_path.exists():
        raise HTTPException(status_code=404, detail=f"Image not found: {image_path}")
    try:
        full_path.resolve().relative_to(run_dir.resolve())
    except ValueError:
        raise HTTPException(status_code=403, detail="Access denied")
    return FileResponse(full_path)


@router.post("/benchmark/runs/{run_id}/revisit-study")
async def post_revisit_study(run_id: str, request: RevisitStudyRequest):
    run = _get_run_or_404(run_id)
    run_dir = result_manager._get_run_dir(run_id)

    metadata = RevisitStudyMetadata(
        study_name=request.study_name,
        title=request.title,
        authors=request.authors,
        description=request.description,
        organizations=request.organizations,
        contact_email=request.contact_email,
    )

    try:
        zip_bytes = export_revisit_study(run, run_dir, metadata)
    except RevisitExportError as e:
        detail: Any = {"message": str(e)}
        if e.missing_images:
            detail["missing"] = e.missing_images
        raise HTTPException(status_code=400, detail=detail)

    return Response(
        content=zip_bytes,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{request.study_name}.zip"'},
    )


# =============================================================================
# VLM Judge API (Batch)
# =============================================================================

@router.post("/benchmark/runs/{run_id}/vlm-judge")
async def run_vlm_judge(run_id: str, request: VLMJudgeRequest):
    """Submit VLM judge batch for all tasks in a benchmark run."""
    run = _get_run_or_404(run_id)
    run_dir_path = result_manager._get_run_dir(run_id)
    run_dir = str(run_dir_path)

    api_key = _resolve_api_key(request.vlm_config)
    vlm_config = {
        "type": request.vlm_config.provider,
        "model_name": request.vlm_config.model_name,
        "api_key": api_key,
        "base_url": request.vlm_config.base_url or None,
        "temperature": request.vlm_config.temperature,
        "max_tokens": request.vlm_config.max_tokens,
    }
    judge = VLMJudge(vlm_config)

    all_task_data: list[dict[str, Any]] = []
    for chart_result in run.chart_results:
        for task_result in chart_result.task_results:
            all_task_data.append({
                "task_id": task_result.task_id,
                "chart_id": chart_result.chart_id,
                "task_type": task_result.task_type,
                "prompt": task_result.prompt,
                "model_output": task_result.model_output,
                "expected_answers": task_result.expected_answers,
                "expected_annotations": task_result.expected_annotations,
                "annotation_images": task_result.metadata.get("annotation_images"),
            })

    batch_requests = judge.build_batch_requests(all_task_data, run_dir)

    batch_id: str | None = None
    if batch_requests:
        try:
            batch_id = judge.submit_batch(batch_requests)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to submit VLM judge batch: {str(e)}")

    vlm_batch_state = {
        "batch_id": batch_id,
        "status": "submitted" if batch_id else "completed",
        "total_tasks": len(all_task_data),
        "completed_tasks": 0,
        "results": [],
        "judge_config": vlm_config,
    }

    vlm_state_path = run_dir_path / "vlm_judge_batch_state.json"
    vlm_state_path.write_text(json.dumps(vlm_batch_state, default=str))

    if batch_id:
        bg_task = asyncio.create_task(
            _vlm_judge_worker(
                run_id=run_id,
                judge=judge,
                all_task_data=all_task_data,
                batch_id=batch_id,
                vlm_batch_state=vlm_batch_state,
                vlm_config=vlm_config,
                request=request,
            )
        )
        active_batches[f"vlm_{run_id}"] = bg_task

    task_list = [
        {"chart_id": td["chart_id"], "task_id": td["task_id"], "status": "pending"}
        for td in all_task_data
    ]

    return {
        "run_id": run_id,
        "total_tasks": len(all_task_data),
        "judge_model": vlm_config["model_name"],
        "tasks": task_list,
    }


async def _vlm_judge_worker(
    run_id: str,
    judge: VLMJudge,
    all_task_data: list[dict[str, Any]],
    batch_id: str,
    vlm_batch_state: dict[str, Any],
    vlm_config: dict[str, Any],
    request: VLMJudgeRequest,
):
    run_dir_path = result_manager._get_run_dir(run_id)
    vlm_state_path = run_dir_path / "vlm_judge_batch_state.json"

    try:
        while True:
            await asyncio.sleep(15)

            try:
                status = judge.get_batch_status(batch_id)
            except Exception as e:
                print(f"Error polling VLM judge batch for {run_id}: {e}")
                continue

            vlm_batch_state["status"] = status.status

            if status.status in ("completed", "failed", "expired"):
                try:
                    batch_results = judge.get_batch_results(batch_id)
                except Exception as e:
                    print(f"Error fetching VLM judge results for {run_id}: {e}")
                    vlm_batch_state["status"] = "failed"
                    vlm_state_path.write_text(json.dumps(vlm_batch_state, default=str))
                    break

                task_scores = judge.process_batch_results(all_task_data, batch_results)

                # Build summary
                scores_by_type: dict[str, list[float]] = {}
                for ts in task_scores:
                    tt = ts.get("task_type", "unknown")
                    scores_by_type.setdefault(tt, []).append(ts.get("weighted_score", 0.0))

                avg_by_type = {
                    t: sum(s) / len(s) if s else 0.0
                    for t, s in scores_by_type.items()
                }
                all_weighted = [ts.get("weighted_score", 0.0) for ts in task_scores]

                judge_results = {
                    "judge_model": {
                        "provider": request.vlm_config.provider,
                        "model_name": request.vlm_config.model_name,
                        "timestamp": datetime.now().isoformat(),
                    },
                    "run_id": run_id,
                    "tasks": task_scores,
                    "summary": {
                        "total_tasks": len(all_task_data),
                        "average_score": sum(all_weighted) / len(all_weighted) if all_weighted else 0.0,
                        "scores_by_type": avg_by_type,
                    },
                }

                ts_str = datetime.now().strftime("%Y-%m-%dT%H-%M-%S")
                model_slug = request.vlm_config.model_name.replace("/", "-")
                filename = f"vlm_judge_{model_slug}_{ts_str}.json"
                save_path = run_dir_path / filename
                with open(save_path, "w") as f:
                    json.dump(judge_results, f, indent=2)

                vlm_batch_state["status"] = "completed"
                vlm_batch_state["results"] = task_scores
                vlm_batch_state["completed_tasks"] = len(task_scores)
                vlm_batch_state["summary"] = judge_results["summary"]
                vlm_batch_state["judge_model"] = judge_results["judge_model"]
                vlm_state_path.write_text(json.dumps(vlm_batch_state, default=str))
                break
            else:
                vlm_state_path.write_text(json.dumps(vlm_batch_state, default=str))

    except Exception as e:
        traceback.print_exc()
        vlm_batch_state["status"] = "failed"
        vlm_batch_state["error"] = str(e)
        vlm_state_path.write_text(json.dumps(vlm_batch_state, default=str))
    finally:
        active_batches.pop(f"vlm_{run_id}", None)


@router.get("/benchmark/runs/{run_id}/vlm-judge/status")
async def get_vlm_judge_status(run_id: str):
    """Poll for VLM judge batch status."""
    run_dir = result_manager._get_run_dir(run_id)
    state_path = run_dir / "vlm_judge_batch_state.json"

    if not state_path.exists():
        raise HTTPException(status_code=404, detail="No active VLM judge batch for this run")

    state = json.loads(state_path.read_text())
    return state


@router.get("/benchmark/runs/{run_id}/vlm-judge")
async def list_vlm_judge_results(run_id: str):
    _get_run_or_404(run_id)
    run_dir = result_manager._get_run_dir(run_id)

    results = []
    for path in sorted(run_dir.glob("vlm_judge_*.json"), reverse=True):
        if path.name == "vlm_judge_batch_state.json":
            continue
        try:
            data = json.loads(path.read_text())
            results.append({
                "filename": path.name,
                "judge_model": data.get("judge_model", {}),
                "summary": data.get("summary", {}),
            })
        except (json.JSONDecodeError, OSError):
            continue

    return {"results": results, "total": len(results)}


@router.get("/benchmark/runs/{run_id}/vlm-judge/{filename}")
async def get_vlm_judge_result(run_id: str, filename: str):
    _get_run_or_404(run_id)
    run_dir = result_manager._get_run_dir(run_id)
    file_path = run_dir / filename

    if not file_path.exists() or not filename.startswith("vlm_judge_"):
        raise HTTPException(status_code=404, detail=f"VLM judge result not found: {filename}")

    try:
        file_path.resolve().relative_to(run_dir.resolve())
    except ValueError:
        raise HTTPException(status_code=403, detail="Access denied")

    return json.loads(file_path.read_text())


# =============================================================================
# Scoring Rubrics API
# =============================================================================

@router.get("/scoring-rubrics")
async def get_scoring_rubrics():
    return SCORING_RUBRICS


def _format_task_results_from_chart_result(chart_result_data: Dict[str, Any]) -> List[Dict[str, Any]]:
    chart_id = chart_result_data.get("chart_id", "")
    task_results = []
    for task_data in chart_result_data.get("task_results", []):
        task = TaskResultData.from_dict(task_data)
        effective_score, effective_max, score_source = task.get_effective_score()
        manual_evaluator = _create_manual_evaluator(task.metadata, task.evaluation, task.task_type)
        task_results.append({
            "chart_id": chart_id,
            "task_id": task.task_id,
            "task_type": task.task_type,
            "chart_description": task.metadata.get("chart_description"),
            "prompt": task.prompt,
            "full_prompt": task.full_prompt,
            "model_output": task.model_output,
            "input_code": task.metadata.get("input_code"),
            "output_type": task.metadata.get("output_type"),
            "evaluation": task.evaluation,
            "inputs_used": task.metadata.get("inputs_used", []),
            "status": "error" if task.evaluation.get("error") else "completed",
            "error": task.evaluation.get("error"),
            "duration_seconds": task.duration_seconds,
            "annotation_images": task.metadata.get("annotation_images"),
            "output_render_error": task.metadata.get("output_render_error"),
            "input_render_errors": task.metadata.get("input_render_errors"),
            "manual_evaluation": task.manual_evaluation,
            "manual_evaluation_questions": manual_evaluator.get_questions(),
            "effective_score": effective_score,
            "effective_max_score": effective_max,
            "score_source": score_source,
        })
    return task_results


def _format_benchmark_run_response(run: BenchmarkRun) -> Dict[str, Any]:
    task_results = []
    for chart_result in run.chart_results:
        task_results.extend(_format_task_results_from_chart_result(chart_result.to_dict()))

    total_score = 0.0
    max_possible_score = 0.0
    total_correct = 0
    tasks_counted = 0

    for tr in task_results:
        if tr["score_source"] != "none":
            tasks_counted += 1
            total_score += tr["effective_score"]
            max_possible_score += tr["effective_max_score"]
            if tr["effective_max_score"] > 0 and tr["effective_score"] / tr["effective_max_score"] >= 0.6:
                total_correct += 1

    return {
        "run_id": run.run_id,
        "results": task_results,
        "summary": {
            "total_tasks": run.summary.total_tasks,
            "completed": run.summary.total_tasks - run.summary.errors,
            "errors": run.summary.errors,
            "correct": total_correct,
            "accuracy": total_correct / tasks_counted if tasks_counted > 0 else 0.0,
            "total_score": total_score,
            "max_score": max_possible_score,
            "score_percentage": (total_score / max_possible_score * 100) if max_possible_score > 0 else 0.0,
            "qa_tasks": run.summary.qa_tasks,
            "annotation_tasks": run.summary.annotation_tasks,
            "tasks_with_scores": tasks_counted,
            "tasks_pending_manual": sum(1 for tr in task_results if tr["score_source"] == "none"),
        },
        "model_info": run.model_info,
        "timestamp": run.timestamp,
        "duration_seconds": run.duration_seconds,
        "benchmark_config": run.benchmark_config,
    }


# =============================================================================
# Discovery & Rendering Endpoints
# =============================================================================

@router.get("/evaluators")
async def get_evaluators():
    return {"evaluators": list(EvaluatorFactory._evaluators.keys())}


@router.get("/runners")
async def get_runners():
    return {"runners": ModelFactory.list_available()}


@router.get("/renderers")
async def get_renderers():
    return {"renderers": RendererFactory.list_available()}


@router.get("/datasets/{dataset_id}/charts/{chart_id}/render/{format_name}")
async def render_chart_by_id(
    dataset_id: str,
    chart_id: str,
    format_name: str,
    width: int = Query(default=800, ge=100, le=4000),
    height: int = Query(default=600, ge=100, le=4000),
):
    dm = _get_dataset_manager(dataset_id)
    try:
        chart_info = dm.get_chart(chart_id)
    except ChartNotFoundError:
        raise HTTPException(status_code=404, detail=f"Chart not found: {chart_id}")

    if format_name not in chart_info.available_formats:
        raise HTTPException(
            status_code=404,
            detail=f"Format '{format_name}' not available for chart '{chart_id}'. "
                   f"Available: {', '.join(chart_info.available_formats)}"
        )

    try:
        renderer = RendererFactory.get_renderer(format_name)
    except RendererError as e:
        raise HTTPException(status_code=404, detail=str(e))

    if not renderer.is_available():
        raise HTTPException(status_code=503, detail=f"Renderer '{format_name}' is not available.")

    try:
        code = dm.get_chart_file_content(chart_id, format_name)
        if isinstance(code, bytes):
            code = code.decode("utf-8")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to read chart code: {str(e)}")

    result = await renderer.render(code=code, width=width, height=height)

    if not result.success:
        raise HTTPException(status_code=400, detail=result.error or "Rendering failed")

    return Response(
        content=result.image_data,
        media_type="image/png",
        headers={"Cache-Control": "max-age=3600"},
    )


# Include the router
app.include_router(router)


if __name__ == "__main__":
    import argparse
    import uvicorn

    parser = argparse.ArgumentParser(description="AnnoBench API Server")
    parser.add_argument(
        "--dataset",
        action="append",
        dest="dataset_paths",
        metavar="PATH",
        help="Path to a dataset directory (repeatable).",
    )
    parser.add_argument("--host", default="0.0.0.0", help="Host to bind to (default: 0.0.0.0)")
    parser.add_argument("--port", type=int, default=8000, help="Port to bind to (default: 8000)")

    args = parser.parse_args()

    if args.dataset_paths:
        datasets = MultiDatasetManager(dataset_paths=[Path(p) for p in args.dataset_paths])

    uvicorn.run(app, host=args.host, port=args.port)

#!/usr/bin/env -S uv run --script
"""
AnnoBench API Server
FastAPI backend for the annotation benchmark visualization webapp.
"""

import asyncio
import json
import os
import shutil
import tempfile
import threading
import traceback
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import BackgroundTasks, APIRouter, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from PIL import Image
from pydantic import BaseModel
from sse_starlette.sse import EventSourceResponse

from annobench.run_manager import RunManager, _resolve_api_key, process_task_result_after_run
from annobench.runners import LLMRunner

from annobench.evaluators import (
    EvaluatorFactory,
    ManualEvaluator,
    VLMJudge,
)
from annobench.scoring_rubrics import SCORING_RUBRICS
from annobench.models import ModelFactory, ProviderRegistry
from annobench.dataset_manager import (
    ChartNotFoundError,
    DatasetNotFoundError,
    MultiDatasetManager,
    TaskNotFoundError,
)
from annobench.result_manager import (
    ResultManager,
    BenchmarkRun,
    ChartResult,
    TaskResult as TaskResultData,
    RunNotFoundError,
    _merge_root_into_result,
)
from annobench.task_executor import TaskExecutor, TaskExecutorConfig, build_chart_description, select_prompt_text
from annobench.renderers import RendererFactory, RendererError
from annobench.revisit_exporter import export_revisit_study, RevisitExportError, RevisitStudyMetadata

app = FastAPI(
    title="AnnoBench API",
    description="API for chart annotation benchmark visualization",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

datasets: MultiDatasetManager = MultiDatasetManager()
result_manager = ResultManager()
run_manager = RunManager()

_pending_reruns: Dict[str, set] = {}
_pending_reruns_lock = threading.Lock()

router = APIRouter()


def _get_dataset_manager(dataset_id: str):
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
    timeout: int = 1800


class BenchmarkRequest(BaseModel):
    dataset_ids: List[str]
    llm_config: LLMConfig
    task_ids_by_dataset: Optional[Dict[str, List[List[str]]]] = None
    input_types: List[str] = ["vegalite"]
    output_type: str = "d3"
    prompt_level: str = "detailed"
    chart_description_levels: Optional[List[str]] = None


class ManualEvaluationSubmission(BaseModel):
    responses: List[Dict[str, Any]]
    evaluator_id: Optional[str] = None
    notes: Optional[str] = None


class RunSelection(BaseModel):
    run_id: str
    task_keys: Optional[List[str]] = None


class RevisitStudyRequest(BaseModel):
    runs: List[RunSelection]
    study_name: str
    title: Optional[str] = None
    authors: Optional[List[str]] = None
    description: Optional[str] = None
    organizations: Optional[List[str]] = None
    contact_email: Optional[str] = None
    chunk_studies: bool = False
    charts_per_study: Optional[int] = None


class VLMJudgeRequest(BaseModel):
    vlm_config: LLMConfig


class RerunTaskRequest(BaseModel):
    api_key: Optional[str] = None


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


def _runner_config_from_run(run: BenchmarkRun, api_key: Optional[str] = None) -> dict:
    mi = run.model_info
    config = mi.get("config", {})
    provider = config["type"]
    llm_config = {
        "type": provider,
        "provider": provider,
        "model_name": mi["model_name"],
        "supports_vision": mi.get("supports_vision", False),
        "supports_image_generation": mi.get("supports_image_generation", False),
        "temperature": config.get("temperature", 0.1),
        "max_tokens": config.get("max_tokens", 16384),
        "timeout": config.get("timeout", 1800),
        "image_generation_model": config.get("image_generation_model", "gpt-image-1.5"),
        "image_generation_quality": config.get("image_generation_quality", "high"),
    }
    if config.get("base_url"):
        llm_config["base_url"] = config["base_url"]
    if api_key is not None:
        llm_config["api_key"] = api_key
    else:
        llm_config["api_key"] = _resolve_api_key(llm_config) or ""
    return llm_config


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


@router.get("/datasets/{dataset_id}/stats")
async def get_dataset_stats(dataset_id: str):
    dm = _get_dataset_manager(dataset_id)
    charts = dm.list_charts()
    all_tasks = dm.get_all_tasks()

    total_charts = len(charts)
    total_tasks = len(all_tasks)

    known_formats = {"raster", "svg", "d3", "vega", "vegalite", "ggplot2"}
    format_counts: Dict[str, int] = {f: 0 for f in known_formats}
    format_counts["other"] = 0
    for c in charts:
        for f in c.available_formats:
            if f in known_formats:
                format_counts[f] += 1
            else:
                format_counts["other"] += 1

    tag_counts: Dict[str, int] = {}
    prompt_level_counts: Dict[str, int] = {"basic": 0, "simple": 0, "detailed": 0}
    chart_type_counts: Dict[str, int] = {}

    for _chart_id, task in all_tasks:
        for tag in task.tags or []:
            tag_counts[tag] = tag_counts.get(tag, 0) + 1
        levels_in_task = set()
        for p in task.prompts or []:
            level = (p.get("level") or "detailed").lower()
            if level in ("basic", "simple", "detailed"):
                levels_in_task.add(level)
            elif "basic" in level:
                levels_in_task.add("basic")
            elif "simple" in level:
                levels_in_task.add("simple")
            else:
                levels_in_task.add("detailed")
        for lev in levels_in_task:
            prompt_level_counts[lev] += 1

    for c in charts:
        ct = c.chart_type or "unknown"
        chart_type_counts[ct] = chart_type_counts.get(ct, 0) + 1

    return {
        "total_charts": total_charts,
        "total_tasks": total_tasks,
        "format_counts": format_counts,
        "tag_counts": tag_counts,
        "prompt_level_counts": prompt_level_counts,
        "chart_type_counts": chart_type_counts,
    }


# =============================================================================
# Benchmark Cost Estimation
# =============================================================================

@router.post("/benchmark/estimate-cost", response_model=CostEstimateResponse)
async def estimate_benchmark_cost(request: BenchmarkRequest):
    total_tasks = 0
    total_charts = 0
    tasks_with_image_input = 0
    tasks_with_image_output = 0
    image_output_size_counts: Dict[str, int] = {}
    total_prompt_chars = 0
    task_type_counts: Dict[str, int] = {}
    input_type_counts: Dict[str, int] = {}

    effective_input_types = request.input_types if request.input_types else None

    for dataset_id in request.dataset_ids:
        dm = _get_dataset_manager(dataset_id)
        raw_pairs = (request.task_ids_by_dataset or {}).get(dataset_id)
        allowed_pairs: set[tuple[str, str]] | None = None
        if raw_pairs is not None:
            allowed_pairs = {(p[0], p[1]) for p in raw_pairs}

        charts = dm.list_charts()
        tasks_by_chart: Dict[str, list] = {}
        for chart in charts:
            chart_tasks = dm.list_tasks(chart.chart_id)
            if allowed_pairs is not None:
                chart_tasks = [t for t in chart_tasks if (chart.chart_id, t.task_id) in allowed_pairs]
            if chart_tasks:
                tasks_by_chart[chart.chart_id] = chart_tasks

        total_charts += len(tasks_by_chart)
        total_tasks += sum(len(tasks) for tasks in tasks_by_chart.values())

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
        total_charts=total_charts,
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
# Benchmark Task Preview
# =============================================================================

class PreviewTasksRequest(BaseModel):
    dataset_ids: List[str]
    input_types: List[str] = ["vegalite"]
    prompt_level: str = "detailed"
    chart_description_levels: Optional[List[str]] = None


class PreviewTaskItem(BaseModel):
    dataset_id: str
    chart_id: str
    task_id: str
    task_type: str
    description: str
    chart_type: str
    tags: List[str] = []


@router.post("/benchmark/preview-tasks")
async def preview_tasks(request: PreviewTasksRequest):
    items: List[Dict[str, Any]] = []
    for dataset_id in request.dataset_ids:
        dm = _get_dataset_manager(dataset_id)
        charts = dm.list_charts()
        for chart in charts:
            chart_tasks = dm.list_tasks(chart.chart_id)
            for task in chart_tasks:
                items.append({
                    "dataset_id": dataset_id,
                    "chart_id": chart.chart_id,
                    "task_id": task.task_id,
                    "task_type": task.task_type,
                    "description": task.description,
                    "chart_type": chart.chart_type,
                    "tags": task.tags or [],
                })
    return items


# =============================================================================
# Benchmark Run (Background Thread)
# =============================================================================

class ModelCheckResponse(BaseModel):
    available: bool
    error: Optional[str] = None


@router.post("/benchmark/check-model", response_model=ModelCheckResponse)
async def check_model_availability(llm_config: LLMConfig):
    cfg = llm_config.model_dump()
    api_key = _resolve_api_key(cfg)
    runner_config = {
        "type": cfg["provider"],
        "model_name": cfg["model_name"],
        "supports_vision": cfg.get("supports_vision", False),
        "supports_image_generation": cfg.get("supports_image_generation", False),
        "image_generation_model": cfg.get("image_generation_model", "gpt-image-1.5"),
        "image_generation_quality": cfg.get("image_generation_quality", "high"),
        "temperature": cfg.get("temperature", 0.1),
        "max_tokens": cfg.get("max_tokens", 16384),
        "timeout": cfg.get("timeout", 1800),
    }
    if api_key:
        runner_config["api_key"] = api_key
    if cfg.get("base_url"):
        runner_config["base_url"] = cfg["base_url"]
    try:
        runner = LLMRunner.from_config(runner_config)
        if runner.is_available():
            return ModelCheckResponse(available=True)
        return ModelCheckResponse(available=False, error="Model or service is not reachable")
    except Exception as e:
        return ModelCheckResponse(available=False, error=str(e))


@router.post("/benchmark/start")
async def start_benchmark(request: BenchmarkRequest):
    ds_list: list[tuple[str, Any]] = []
    for ds_id in request.dataset_ids:
        dm = _get_dataset_manager(ds_id)
        ds_list.append((ds_id, dm))

    llm_config = request.llm_config.model_dump()

    run_id = run_manager.start_run(
        llm_config=llm_config,
        datasets=ds_list,
        result_manager=result_manager,
        task_ids_by_dataset=request.task_ids_by_dataset,
        input_types=request.input_types,
        output_type=request.output_type,
        prompt_level=request.prompt_level,
        chart_description_levels=request.chart_description_levels,
    )
    return {"run_id": run_id, "status": "starting"}


@router.get("/benchmark/active-runs")
async def list_active_runs():
    runs = run_manager.get_active_runs()
    return {
        "runs": [
            {
                "run_id": r.run_id,
                "status": r.status,
                "progress": r.progress,
                "current_task": r.current_task,
                "total_tasks": r.total_tasks,
                "completed_count": r.completed_count,
                "model_name": r.model_name,
                "model_info": r.model_info,
                "config": r.config,
                "start_time": r.start_time,
                "error": r.error,
            }
            for r in runs
        ],
    }


@router.get("/benchmark/active-runs/{run_id}")
async def get_active_run(run_id: str):
    detail = run_manager.get_active_run_detail(run_id)
    if detail is None:
        raise HTTPException(status_code=404, detail=f"Active run not found: {run_id}")
    return {
        "run_id": detail.run_id,
        "status": detail.status,
        "progress": detail.progress,
        "current_task": detail.current_task,
        "total_tasks": detail.total_tasks,
        "completed_count": detail.completed_count,
        "model_name": detail.model_name,
        "model_info": detail.model_info,
        "config": detail.config,
        "start_time": detail.start_time,
        "error": detail.error,
        "results": detail.results,
        "summary": detail.summary,
    }


@router.post("/benchmark/active-runs/{run_id}/stop")
async def stop_active_run(run_id: str):
    if not run_manager.stop_run(run_id):
        raise HTTPException(status_code=404, detail=f"Active run not found: {run_id}")
    return {"status": "stopping", "run_id": run_id}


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
        task_results = _format_task_results_from_chart_result(
            r["chart_result"],
            dataset_id=r.get("dataset_id"),
        )
        runs.append({
            "run_id": r["run_id"],
            "model_info": r["model_info"],
            "timestamp": r["timestamp"],
            "duration_seconds": r["duration_seconds"],
            "dataset_id": r.get("dataset_id"),
            "task_results": task_results,
        })
    return {"runs": runs}


@router.get("/benchmark/results/by-chart")
async def get_chart_results_direct(
    dataset_id: str = Query(..., description="Dataset ID"),
    chart_id: str = Query(..., description="Chart ID"),
):
    """Get all task results for a chart directly from results.json files (independent of runs)."""
    all_task_data = result_manager.get_chart_task_data(dataset_id, chart_id)
    results: List[Dict[str, Any]] = []
    for task_data in all_task_data:
        results.extend(_format_entries_from_task_data(task_data, dataset_id))
    return {"results": results}


@router.get("/benchmark/runs/latest")
async def get_latest_benchmark_run():
    run = result_manager.get_latest_run()
    if run is None:
        return {"run": None, "message": "No benchmark runs found"}
    return _format_benchmark_run_response(run)


@router.get("/benchmark/runs/{run_id}")
async def get_benchmark_run(run_id: str):
    return _format_benchmark_run_response(_get_run_or_404(run_id))


@router.post("/benchmark/runs/{run_id}/tasks/{chart_id}/{task_id}/manual-evaluation")
async def submit_manual_evaluation(
    run_id: str,
    chart_id: str,
    task_id: str,
    submission: ManualEvaluationSubmission,
):
    run = _get_run_or_404(run_id)
    _, task_result = _find_task_in_run(run, chart_id, task_id)

    manual_evaluator = ManualEvaluator.from_task_metadata(task_result.metadata, task_result.evaluation, task_result.task_type)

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
    chart_result_obj = next((cr for cr in run.chart_results if cr.chart_id == chart_id), None)
    dataset_id = chart_result_obj.dataset_id if chart_result_obj else "unknown"
    result_manager.save_task_result(run, dataset_id, chart_id, task_result)

    return {
        "status": "success",
        "run_id": run_id,
        "chart_id": chart_id,
        "task_id": task_id,
        "manual_evaluation": evaluation_result,
    }


@router.get("/benchmark/runs/{run_id}/tasks/{chart_id}/{task_id}/manual-evaluation/questions")
async def get_manual_evaluation_questions(
    run_id: str,
    chart_id: str,
    task_id: str,
):
    run = _get_run_or_404(run_id)
    _, task_result = _find_task_in_run(run, chart_id, task_id)

    manual_evaluator = ManualEvaluator.from_task_metadata(task_result.metadata, task_result.evaluation, task_result.task_type)

    return {
        "questions": manual_evaluator.get_questions(),
        "has_existing_evaluation": task_result.manual_evaluation is not None,
        "existing_evaluation": task_result.manual_evaluation,
    }


@router.get("/benchmark/results/{dataset_id}/{chart_id}/{task_id}/images/{image_path:path}")
async def get_task_image(dataset_id: str, chart_id: str, task_id: str, image_path: str):
    """Serve an image from a task result folder."""
    task_dir = result_manager.get_task_dir(dataset_id, chart_id, task_id)
    full_path = task_dir / image_path

    if not full_path.exists():
        raise HTTPException(status_code=404, detail=f"Image not found: {image_path}")

    try:
        full_path.resolve().relative_to(task_dir.resolve())
    except ValueError:
        raise HTTPException(status_code=403, detail="Access denied")

    return FileResponse(full_path)


@router.get("/benchmark/runs/{run_id}/tasks")
async def get_run_tasks(run_id: str):
    run = _get_run_or_404(run_id)
    tasks = []
    for cr in run.chart_results:
        for tr in cr.task_results:
            tasks.append({
                "chart_id": cr.chart_id,
                "task_id": tr.task_id,
                "task_type": tr.task_type,
            })
    return tasks


def _execute_rerun_sync(
    run_id: str,
    chart_id: str,
    task_id: str,
    runner_config: dict,
    benchmark_config: dict,
    dataset_id: str,
    chart_dir: str,
    chart_descriptions: list,
    task_raw_config: dict,
) -> None:
    """Run a single task rerun and save to disk."""
    try:
        run = result_manager.get_run(run_id)
    except RunNotFoundError:
        with _pending_reruns_lock:
            _pending_reruns.get(run_id, set()).discard((chart_id, task_id))
        return
    _, old_task_result = _find_task_in_run(run, chart_id, task_id)

    try:
        dm = datasets.get_manager(dataset_id)
    except DatasetNotFoundError:
        with _pending_reruns_lock:
            _pending_reruns.get(run_id, set()).discard((chart_id, task_id))
        return
    try:
        task_info = dm.get_task(chart_id, task_id)
    except TaskNotFoundError:
        with _pending_reruns_lock:
            _pending_reruns.get(run_id, set()).discard((chart_id, task_id))
        return
    try:
        chart_dir_path = Path(chart_dir)
        chart_description_levels = benchmark_config.get("chart_description_levels")
        input_types = benchmark_config.get("input_types") or ["vegalite"]
        output_type = benchmark_config.get("output_type") or "d3"
        prompt_level = benchmark_config.get("prompt_level") or "detailed"

        runner = LLMRunner.from_config(runner_config)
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
        exec_result = task_executor.run_task(runner, task_raw_config, chart_id)

        inputs_used = exec_result.task_result.metadata.get("inputs_used", [])
        chart_description_text = None
        if chart_description_levels and chart_descriptions:
            try:
                chart_description_text = build_chart_description(
                    chart_descriptions,
                    chart_description_levels,
                )
            except Exception:
                pass

        task_dir = result_manager.get_task_dir(dataset_id, chart_id, task_id)
        new_task_result = process_task_result_after_run(
            exec_result,
            task_dir,
            chart_id,
            task_id,
            chart_dir_path,
            chart_descriptions,
            inputs_used,
            chart_description_text,
            old_task_result,
        )

        new_chart_results = []
        for cr in run.chart_results:
            if cr.chart_id == chart_id:
                new_task_results = [
                    new_task_result if tr.task_id == task_id else tr
                    for tr in cr.task_results
                ]
                new_chart_results.append(
                    ChartResult(
                        chart_id=cr.chart_id,
                        chart_type=cr.chart_type,
                        task_results=new_task_results,
                        dataset_id=cr.dataset_id,
                        description=cr.description,
                        chart_descriptions=cr.chart_descriptions,
                    )
                )
            else:
                new_chart_results.append(cr)

        new_summary = result_manager.compute_summary(new_chart_results)
        new_run = BenchmarkRun(
            run_id=run.run_id,
            timestamp=run.timestamp,
            duration_seconds=run.duration_seconds,
            model_info=run.model_info,
            benchmark_config=run.benchmark_config,
            summary=new_summary,
            chart_results=new_chart_results,
        )
        result_manager.save_run(new_run)
    finally:
        with _pending_reruns_lock:
            _pending_reruns.get(run_id, set()).discard((chart_id, task_id))


@router.post("/benchmark/runs/{run_id}/tasks/{chart_id}/{task_id}/rerun")
async def rerun_single_task(
    run_id: str,
    chart_id: str,
    task_id: str,
    background_tasks: BackgroundTasks,
    body: Optional[RerunTaskRequest] = None,
):
    run = _get_run_or_404(run_id)
    chart_result, old_task_result = _find_task_in_run(run, chart_id, task_id)

    dataset_id = chart_result.dataset_id
    if not dataset_id:
        raise HTTPException(status_code=400, detail="Chart result has no dataset_id")
    try:
        dm = _get_dataset_manager(dataset_id)
    except HTTPException:
        raise
    try:
        task_info = dm.get_task(chart_id, task_id)
    except TaskNotFoundError:
        raise HTTPException(status_code=404, detail=f"Task not found: {chart_id}/{task_id}")
    try:
        chart_info = dm.get_chart(chart_id)
    except ChartNotFoundError:
        raise HTTPException(status_code=404, detail=f"Chart not found: {chart_id}")

    api_key = body.api_key if body and body.api_key else None
    runner_config = _runner_config_from_run(run, api_key)
    if not runner_config.get("api_key"):
        raise HTTPException(
            status_code=401,
            detail="API key required for this model. Provide api_key in the request body or set the appropriate env var.",
        )
    try:
        runner = LLMRunner.from_config(runner_config)
        if not runner.is_available():
            raise HTTPException(
                status_code=401,
                detail="API key required for this model or model unavailable. Provide api_key in the request body.",
            )
    except Exception as e:
        err = str(e).lower()
        if "api" in err and "key" in err or "auth" in err or "401" in err or "403" in err:
            raise HTTPException(
                status_code=401,
                detail="API key required for this model. Provide api_key in the request body.",
            )
        raise HTTPException(status_code=500, detail=str(e))

    chart_dir_str = str(chart_info.chart_dir)
    chart_descriptions = getattr(chart_info, "chart_descriptions", []) or []

    with _pending_reruns_lock:
        pending = _pending_reruns.setdefault(run_id, set())
        if (chart_id, task_id) in pending:
            raise HTTPException(
                status_code=409,
                detail="A rerun for this task is already in progress.",
            )
        pending.add((chart_id, task_id))

    background_tasks.add_task(
        _execute_rerun_sync,
        run_id,
        chart_id,
        task_id,
        runner_config,
        run.benchmark_config,
        dataset_id,
        chart_dir_str,
        chart_descriptions,
        task_info.raw_config,
    )
    return Response(
        status_code=202,
        content=json.dumps({"status": "accepted", "message": "Rerun started in background"}),
        media_type="application/json",
    )


@router.post("/benchmark/revisit-study")
async def post_revisit_study(request: RevisitStudyRequest):
    if not request.runs:
        raise HTTPException(status_code=400, detail="No runs selected")

    runs_data: list[tuple] = []
    for sel in request.runs:
        run = _get_run_or_404(sel.run_id)
        dataset_ids = run.benchmark_config.get("dataset_ids", [])
        dataset_id = dataset_ids[0] if dataset_ids else "unknown"
        runs_data.append((run, result_manager, dataset_id, sel.task_keys))

    metadata = RevisitStudyMetadata(
        study_name=request.study_name,
        title=request.title,
        authors=request.authors,
        description=request.description,
        organizations=request.organizations,
        contact_email=request.contact_email,
    )

    chunk_size = (
        request.charts_per_study
        if request.chunk_studies and request.charts_per_study is not None and request.charts_per_study > 0
        else None
    )

    try:
        zip_bytes = export_revisit_study(runs_data, metadata, chunk_size=chunk_size)
    except RevisitExportError as e:
        detail: Any = {"message": str(e)}
        if e.missing_images:
            detail["missing"] = e.missing_images
        raise HTTPException(status_code=400, detail=detail)

    return Response(
        content=zip_bytes,
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="{request.study_name}.zip"',
        },
    )


# =============================================================================
# VLM Judge API
# =============================================================================

@router.post("/benchmark/runs/{run_id}/tasks/{chart_id}/{task_id}/vlm-judge")
async def run_vlm_judge_for_task(
    run_id: str,
    chart_id: str,
    task_id: str,
    request: VLMJudgeRequest,
):
    """Run VLM judge on a single task and return the evaluation."""
    run = _get_run_or_404(run_id)
    chart_result, task_result = _find_task_in_run(run, chart_id, task_id)
    dataset_id = chart_result.dataset_id or "unknown"

    api_key = request.vlm_config.api_key
    if not api_key:
        for p in ProviderRegistry.list_providers():
            if p["id"] == request.vlm_config.provider and p.get("api_key_env"):
                api_key = os.environ.get(p["api_key_env"]) or None
                break

    vlm_config = {
        "type": request.vlm_config.provider,
        "model_name": request.vlm_config.model_name,
        "api_key": api_key,
        "base_url": request.vlm_config.base_url or None,
        "temperature": request.vlm_config.temperature,
        "max_tokens": request.vlm_config.max_tokens,
    }
    judge = VLMJudge(vlm_config)

    task_dir = result_manager.get_task_dir(dataset_id, chart_id, task_id)
    task_data_for_judge = {
        "task_id": task_id,
        "chart_id": chart_id,
        "task_type": task_result.task_type,
        "prompt": task_result.prompt,
        "model_output": task_result.model_output,
        "expected_answers": task_result.expected_answers,
        "expected_annotations": task_result.expected_annotations,
        "annotation_images": task_result.metadata.get("annotation_images"),
    }

    try:
        judge_result = judge.judge_task(task_data_for_judge, str(task_dir))
    except Exception as e:
        from annobench.scoring_rubrics import get_rubric, get_max_score_per_question
        rubric = get_rubric(task_result.task_type)
        max_s = get_max_score_per_question(task_result.task_type) * len(rubric)
        judge_result = {
            "scores": {},
            "weighted_score": 0.0,
            "max_score": max_s,
            "explanation": f"VLM judge error: {e}",
            "issues": [str(e)],
        }

    vlm_eval = {
        "judge_model": {
            "provider": request.vlm_config.provider,
            "model_name": request.vlm_config.model_name,
            "timestamp": datetime.now().isoformat(),
        },
        "scores": judge_result.get("scores", {}),
        "weighted_score": judge_result.get("weighted_score", 0.0),
        "max_score": judge_result.get("max_score", 0),
        "explanation": judge_result.get("explanation", ""),
        "issues": judge_result.get("issues", []),
    }

    result_manager.append_vlm_eval_to_task(
        dataset_id, chart_id, task_id,
        run.model_info, run.benchmark_config,
        vlm_eval,
    )

    return vlm_eval


@router.post("/benchmark/runs/{run_id}/vlm-judge")
async def run_vlm_judge(run_id: str, request: VLMJudgeRequest):
    """Run VLM judge on all tasks in a benchmark run, streaming progress via SSE."""
    run = _get_run_or_404(run_id)

    async def generate_events():
        try:
            api_key = request.vlm_config.api_key
            if not api_key:
                for p in ProviderRegistry.list_providers():
                    if p["id"] == request.vlm_config.provider and p.get("api_key_env"):
                        api_key = os.environ.get(p["api_key_env"]) or None
                        break

            vlm_config = {
                "type": request.vlm_config.provider,
                "model_name": request.vlm_config.model_name,
                "api_key": api_key,
                "base_url": request.vlm_config.base_url or None,
                "temperature": request.vlm_config.temperature,
                "max_tokens": request.vlm_config.max_tokens,
            }
            judge = VLMJudge(vlm_config)

            all_tasks: list[tuple[str, str, Any]] = []
            for chart_result in run.chart_results:
                for task_result in chart_result.task_results:
                    all_tasks.append((chart_result.dataset_id or "unknown", chart_result.chart_id, task_result))

            total = len(all_tasks)
            task_scores: list[dict] = []

            yield {
                "event": "vlm_judge_start",
                "data": json.dumps({
                    "status": "running",
                    "total_tasks": total,
                    "judge_model": vlm_config["model_name"],
                }),
            }
            await asyncio.sleep(0.05)

            judge_model_name = vlm_config["model_name"]
            reused_count = 0

            for idx, (ds_id, chart_id, task_result) in enumerate(all_tasks):
                existing_evals = result_manager.get_vlm_evaluations_for_task(
                    ds_id, chart_id, task_result.task_id,
                    run.model_info, run.benchmark_config,
                )
                matching = next(
                    (e for e in existing_evals
                     if (e.get("judge_model") or {}).get("model_name") == judge_model_name),
                    None,
                )

                if matching:
                    result = {
                        "task_id": task_result.task_id,
                        "chart_id": chart_id,
                        "task_type": task_result.task_type,
                        "scores": matching.get("scores", {}),
                        "weighted_score": matching.get("weighted_score", 0.0),
                        "max_score": matching.get("max_score", 0),
                        "explanation": matching.get("explanation", ""),
                        "issues": matching.get("issues", []),
                        "reused": True,
                    }
                    reused_count += 1
                    task_scores.append(result)

                    yield {
                        "event": "vlm_judge_task_complete",
                        "data": json.dumps({
                            "status": "judged",
                            "chart_id": chart_id,
                            "task_id": task_result.task_id,
                            "result": result,
                            "progress": (idx + 1) / total if total > 0 else 1,
                        }),
                    }
                    await asyncio.sleep(0.01)
                    continue

                yield {
                    "event": "vlm_judge_task_start",
                    "data": json.dumps({
                        "status": "judging",
                        "chart_id": chart_id,
                        "task_id": task_result.task_id,
                        "progress": idx / total if total > 0 else 0,
                    }),
                }
                await asyncio.sleep(0.05)

                task_dir = result_manager.get_task_dir(ds_id, chart_id, task_result.task_id)
                task_data = {
                    "task_id": task_result.task_id,
                    "chart_id": chart_id,
                    "task_type": task_result.task_type,
                    "prompt": task_result.prompt,
                    "model_output": task_result.model_output,
                    "expected_answers": task_result.expected_answers,
                    "expected_annotations": task_result.expected_annotations,
                    "annotation_images": task_result.metadata.get("annotation_images"),
                }

                try:
                    result = judge.judge_task(task_data, str(task_dir))
                except Exception as e:
                    from annobench.scoring_rubrics import get_rubric, get_max_score_per_question
                    rubric = get_rubric(task_result.task_type)
                    max_s = get_max_score_per_question(task_result.task_type) * len(rubric)
                    result = {
                        "task_id": task_result.task_id,
                        "chart_id": chart_id,
                        "task_type": task_result.task_type,
                        "scores": {},
                        "weighted_score": 0.0,
                        "max_score": max_s,
                        "explanation": f"VLM judge error: {e}",
                        "issues": [str(e)],
                    }

                task_scores.append(result)

                yield {
                    "event": "vlm_judge_task_complete",
                    "data": json.dumps({
                        "status": "judged",
                        "chart_id": chart_id,
                        "task_id": task_result.task_id,
                        "result": result,
                        "progress": (idx + 1) / total if total > 0 else 1,
                    }),
                }
                await asyncio.sleep(0.05)

            scores_by_type: dict[str, list[float]] = {}
            for ts in task_scores:
                tt = ts.get("task_type", "unknown")
                scores_by_type.setdefault(tt, []).append(ts.get("weighted_score", 0.0))

            avg_by_type = {
                t: sum(s) / len(s) if s else 0.0
                for t, s in scores_by_type.items()
            }
            all_weighted = [ts.get("weighted_score", 0.0) for ts in task_scores]

            judge_model = {
                "provider": request.vlm_config.provider,
                "model_name": request.vlm_config.model_name,
                "timestamp": datetime.now().isoformat(),
            }
            judge_summary = {
                "total_tasks": total,
                "average_score": sum(all_weighted) / len(all_weighted) if all_weighted else 0.0,
                "scores_by_type": avg_by_type,
            }

            result_manager.append_vlm_judge(
                run_id,
                judge_model,
                task_scores,
                judge_summary,
            )

            yield {
                "event": "vlm_judge_complete",
                "data": json.dumps({
                    "status": "complete",
                    "judge_model": judge_model,
                    "run_id": run_id,
                    "tasks": task_scores,
                    "summary": judge_summary,
                }),
            }

        except Exception as e:
            traceback.print_exc()
            yield {
                "event": "vlm_judge_error",
                "data": json.dumps({"status": "error", "message": str(e)}),
            }

    return EventSourceResponse(generate_events())


@router.get("/benchmark/runs/{run_id}/vlm-judge")
async def list_vlm_judge_results(run_id: str):
    """List VLM judge summary entries for a benchmark run."""
    _get_run_or_404(run_id)
    judges = result_manager.get_vlm_judges_for_run(run_id)
    results = []
    for j in judges:
        results.append({
            "judge_model": {
                "provider": j.get("provider"),
                "model_name": j.get("model_name"),
                "timestamp": j.get("timestamp"),
            },
            "summary": {"average_score": j.get("average_score")},
        })
    return {"results": results, "total": len(results)}


# =============================================================================
# Analysis API
# =============================================================================

@router.get("/analysis/results")
async def get_analysis_results():
    """Get all task results across all runs for the analysis page."""
    runs = result_manager.list_runs()
    all_results: List[Dict[str, Any]] = []

    for run_summary in runs:
        try:
            run = result_manager.get_run(run_summary.run_id)
        except Exception:
            continue
        if run is None:
            continue

        bc = run.benchmark_config or {}
        for chart_result in run.chart_results:
            formatted = _format_task_results_from_chart_result(
                chart_result.to_dict(), dataset_id=chart_result.dataset_id
            )
            for tr in formatted:
                all_results.append({
                    "run_id": run_summary.run_id,
                    "model_name": run_summary.model_name,
                    "model_type": run_summary.model_type,
                    "timestamp": run_summary.timestamp,
                    "prompt_level": bc.get("prompt_level"),
                    "chart_description_levels": bc.get("chart_description_levels"),
                    "dataset_id": tr.get("dataset_id"),
                    "chart_id": tr.get("chart_id"),
                    "task_id": tr.get("task_id"),
                    "task_type": tr.get("task_type"),
                    "inputs_used": tr.get("inputs_used", []),
                    "output_type": tr.get("output_type"),
                    "effective_score": tr.get("effective_score"),
                    "effective_max_score": tr.get("effective_max_score"),
                    "score_source": tr.get("score_source"),
                    "evaluation": tr.get("evaluation"),
                    "manual_evaluation": tr.get("manual_evaluation"),
                    "vlm_evaluations": tr.get("vlm_evaluations", []),
                    "status": tr.get("status"),
                })

    return {"results": all_results, "total": len(all_results)}


# =============================================================================
# Scoring Rubrics API
# =============================================================================

@router.get("/scoring-rubrics")
async def get_scoring_rubrics():
    return SCORING_RUBRICS


def _format_task_results_from_chart_result(
    chart_result_data: Dict[str, Any],
    dataset_id: str | None = None,
) -> List[Dict[str, Any]]:
    chart_id = chart_result_data.get("chart_id", "")
    task_results = []
    for task_data in chart_result_data.get("task_results", []):
        task = TaskResultData.from_dict(task_data)
        effective_score, effective_max, score_source = task.get_effective_score()
        manual_evaluator = ManualEvaluator.from_task_metadata(task.metadata, task.evaluation, task.task_type)
        task_results.append({
            "chart_id": chart_id,
            "task_id": task.task_id,
            "task_type": task.task_type,
            "dataset_id": dataset_id,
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
            "reused": task.metadata.get("reused", False),
            "vlm_evaluations": task.metadata.get("vlm_evaluations", []),
        })
    return task_results


def _format_entries_from_task_data(
    task_data: Dict[str, Any],
    dataset_id: str | None = None,
) -> List[Dict[str, Any]]:
    """Format task result entries directly from a results.json file structure.

    Unlike _format_task_results_from_chart_result (which works with run-level
    ChartResult data), this reads the raw per-task results.json format where
    each entry wraps model_info, benchmark_config, result, images, and vlm_evaluations.
    """
    chart_id = task_data.get("chart_id", "")
    results: List[Dict[str, Any]] = []

    for entry in task_data.get("task_results", []):
        result_dict = dict(entry.get("result", {}))
        _merge_root_into_result(task_data, result_dict)

        images = entry.get("images", {})
        vlm_evals = entry.get("vlm_evaluations", [])
        md = dict(result_dict.get("metadata", {}))
        if images:
            md["annotation_images"] = images
        if vlm_evals:
            md["vlm_evaluations"] = vlm_evals
        result_dict["metadata"] = md

        task = TaskResultData.from_dict(result_dict)
        effective_score, effective_max, score_source = task.get_effective_score()
        manual_evaluator = ManualEvaluator.from_task_metadata(task.metadata, task.evaluation, task.task_type)

        model_info = entry.get("model_info", {})
        benchmark_config = entry.get("benchmark_config", {})

        results.append({
            "chart_id": chart_id,
            "task_id": task.task_id,
            "task_type": task.task_type,
            "dataset_id": dataset_id,
            "model_name": model_info.get("model_name", "Unknown"),
            "model_info": model_info,
            "benchmark_config": benchmark_config,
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
            "reused": task.metadata.get("reused", False),
            "vlm_evaluations": task.metadata.get("vlm_evaluations", []),
        })
    return results


def _format_benchmark_run_response(run: BenchmarkRun) -> Dict[str, Any]:
    task_results = []
    for chart_result in run.chart_results:
        task_results.extend(
            _format_task_results_from_chart_result(chart_result.to_dict(), dataset_id=chart_result.dataset_id)
        )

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

    with _pending_reruns_lock:
        pending = list(_pending_reruns.get(run.run_id, set()))
    tasks_rerunning = [{"chart_id": c, "task_id": t} for c, t in pending]

    return {
        "run_id": run.run_id,
        "results": task_results,
        "tasks_rerunning": tasks_rerunning,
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


# =============================================================================
# Error Results
# =============================================================================


class ErrorResultKey(BaseModel):
    dataset_id: str
    chart_id: str
    task_id: str
    index: int


class RemoveErrorsRequest(BaseModel):
    entries: List[ErrorResultKey]


@router.get("/errors")
async def list_error_results():
    """Return all task result entries that contain errors."""
    return {"errors": result_manager.find_error_results()}


@router.post("/errors/remove")
async def remove_error_results(request: RemoveErrorsRequest):
    """Remove specific error result entries from task results files.

    Entries are processed in reverse index order per file to keep indices stable.
    """
    grouped: Dict[tuple, list[int]] = {}
    for e in request.entries:
        key = (e.dataset_id, e.chart_id, e.task_id)
        grouped.setdefault(key, []).append(e.index)

    removed = 0
    failed = 0
    for (ds, chart, task), indices in grouped.items():
        for idx in sorted(indices, reverse=True):
            if result_manager.remove_error_result(ds, chart, task, idx):
                removed += 1
            else:
                failed += 1

    return {"removed": removed, "failed": failed}


@router.get("/providers")
async def get_providers():
    return {"providers": ProviderRegistry.list_providers()}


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
        raise HTTPException(
            status_code=503,
            detail=f"Renderer '{format_name}' is not available.",
        )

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
        help="Path to a dataset directory (repeatable). Each must contain metadata.json, charts/, and tasks/. "
             "If none specified, auto-discovers from datasets/ directory.",
    )
    parser.add_argument("--host", default="0.0.0.0", help="Host to bind to (default: 0.0.0.0)")
    parser.add_argument("--port", type=int, default=8000, help="Port to bind to (default: 8000)")

    args = parser.parse_args()

    if args.dataset_paths:
        datasets = MultiDatasetManager(dataset_paths=[Path(p) for p in args.dataset_paths])

    uvicorn.run(app, host=args.host, port=args.port)

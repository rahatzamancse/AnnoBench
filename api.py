#!/usr/bin/env -S uv run --script
"""
AnnoBench API Server
FastAPI backend for the annotation benchmark visualization webapp.
"""

import asyncio
import json
import os
import shutil
import traceback
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel
from sse_starlette.sse import EventSourceResponse

# Import AnnoBench components
from annobench.evaluators import (
    EvaluatorFactory,
    ManualEvaluator,
)
from annobench.runners import RunnerFactory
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
from annobench.task_executor import TaskExecutor, TaskExecutorConfig, select_prompt_text, build_chart_description
from annobench.evaluators.annotation.diff_processor import sanitize_for_json
import annobench.runners.adapters.ollama  # noqa: F401
import annobench.runners.adapters.openai  # noqa: F401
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
    expected_annotations: Optional[Dict[str, Any]] = None
    expected_answers: Optional[List[str]] = None


class LLMConfig(BaseModel):
    provider: str  # "openai" or "ollama"
    model_name: str
    api_key: Optional[str] = None
    base_url: Optional[str] = None
    supports_vision: bool = False
    supports_image_generation: bool = False
    image_generation_model: str = "gpt-image-1.5"
    temperature: float = 0.1
    max_tokens: int = 2048
    timeout: int = 600  # Default 10 minutes for slow models


class BenchmarkRequest(BaseModel):
    dataset_id: str
    llm_config: LLMConfig
    chart_ids: Optional[List[str]] = None
    task_ids: Optional[List[str]] = None
    input_types: List[str] = ["vegalite"]
    prompt_level: str = "detailed"
    chart_description_levels: Optional[List[str]] = None


class ManualEvaluationSubmission(BaseModel):
    """Request to submit a manual evaluation for a task."""
    responses: List[Dict[str, Any]]  # List of {question_id, value} dicts
    evaluator_id: Optional[str] = None
    notes: Optional[str] = None


class RevisitStudyRequest(BaseModel):
    """Request to export a Revisit user study."""
    study_name: str
    title: Optional[str] = None
    authors: Optional[List[str]] = None
    description: Optional[str] = None
    organizations: Optional[List[str]] = None
    contact_email: Optional[str] = None


class CostEstimateResponse(BaseModel):
    """Response from the cost estimation endpoint."""
    total_charts: int
    total_tasks: int
    tasks_with_image_input: int
    tasks_with_image_output: int
    estimated_prompt_tokens: int
    estimated_completion_tokens: int
    task_type_counts: Dict[str, int]
    input_type_counts: Dict[str, int]


# =============================================================================
# Helper Functions
# =============================================================================

def _sanitize_data_dict(data: dict) -> dict:
    """Remove or convert absolute paths and base64 data from a dict."""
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
    """Remove base64 data and temp file paths from metadata."""
    if not metadata:
        return metadata
    for k in [
        k for k, v in metadata.items()
        if k.endswith('_base64') or k == 'base64'
        or (isinstance(v, str) and v.startswith('/tmp/'))
    ]:
        del metadata[k]
    return metadata


def _create_manual_evaluator(task_config: dict) -> ManualEvaluator:
    """Create a ManualEvaluator from a task configuration dict."""
    return ManualEvaluator({
        "evaluation_method": "manual",
        "evaluation_params": task_config.get("manual_evaluation_params", {}),
        "points": task_config.get("points", 100),
    })


def _get_run_or_404(run_id: str) -> BenchmarkRun:
    """Load a benchmark run or raise 404."""
    try:
        return result_manager.get_run(run_id)
    except RunNotFoundError:
        raise HTTPException(status_code=404, detail=f"Run not found: {run_id}")


def _find_task_in_run(run: BenchmarkRun, chart_id: str, task_id: str):
    """Find a task result within a benchmark run. Returns (chart_result, task_result) or raises 404."""
    for cr in run.chart_results:
        if cr.chart_id == chart_id:
            for tr in cr.task_results:
                if tr.task_id == task_id:
                    return cr, tr
    raise HTTPException(
        status_code=404,
        detail=f"Task not found: {chart_id}/{task_id}",
    )


# =============================================================================
# Dataset & Chart & Task Endpoints
# =============================================================================

@router.get("/")
async def root():
    """API root endpoint."""
    return {"message": "AnnoBench API", "version": "1.0.0"}


@router.get("/datasets")
async def list_datasets():
    """List all available datasets."""
    return [d.to_dict() for d in datasets.list_datasets()]


@router.get("/datasets/{dataset_id}/charts", response_model=List[ChartInfoResponse])
async def get_charts(dataset_id: str):
    """Get all available charts in a dataset."""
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
    """Get a specific chart's details."""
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
    """Serve a chart file (image, svg, etc.)."""
    dm = _get_dataset_manager(dataset_id)
    try:
        file_path = dm.get_chart_file_path(chart_id, filename)
    except ChartNotFoundError:
        raise HTTPException(status_code=404, detail="File not found")
    
    return FileResponse(file_path)


@router.get("/datasets/{dataset_id}/charts/{chart_id}/tasks", response_model=List[TaskInfoResponse])
async def get_chart_tasks(dataset_id: str, chart_id: str):
    """Get all tasks for a specific chart."""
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
    """Get all tasks across all charts in a dataset."""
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
    """Estimate the cost of running a benchmark before actually running it.

    Discovers the same charts/tasks that ``run_benchmark`` would use, then
    computes token estimates and image counts without executing anything.
    """
    dm = _get_dataset_manager(request.dataset_id)

    # Discover charts and tasks (mirrors run_benchmark logic)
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
    total_prompt_chars = 0
    task_type_counts: Dict[str, int] = {}
    input_type_counts: Dict[str, int] = {}

    # Determine the effective input types for chart_inputs lookup
    effective_input_types = request.input_types if request.input_types else None

    for chart_id, tasks in tasks_by_chart.items():
        # Get chart inputs once per chart
        try:
            chart_inputs = dm.get_chart_inputs(chart_id, effective_input_types)
        except Exception:
            chart_inputs = {}

        # Count input types from this chart (each chart counted once per type)
        for inp_type in chart_inputs:
            input_type_counts[inp_type] = input_type_counts.get(inp_type, 0) + 1

        # Estimate text content size for this chart's text inputs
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

            if task.output_format == "raster":
                tasks_with_image_output += 1

            prompt_text = select_prompt_text(task.prompts, request.prompt_level) if task.prompts else ""
            total_prompt_chars += len(prompt_text) + 300 + text_input_chars + chart_desc_chars

    # Rough token estimate: ~4 characters per token
    estimated_prompt_tokens = total_prompt_chars // 4
    estimated_completion_tokens = request.llm_config.max_tokens * total_tasks

    return CostEstimateResponse(
        total_charts=len(tasks_by_chart),
        total_tasks=total_tasks,
        tasks_with_image_input=tasks_with_image_input,
        tasks_with_image_output=tasks_with_image_output,
        estimated_prompt_tokens=estimated_prompt_tokens,
        estimated_completion_tokens=estimated_completion_tokens,
        task_type_counts=task_type_counts,
        input_type_counts=input_type_counts,
    )


# =============================================================================
# Benchmark Run (SSE)
# =============================================================================

@router.post("/benchmark/run")
async def run_benchmark(request: BenchmarkRequest):
    """Run benchmark with SSE progress updates."""
    dm = _get_dataset_manager(request.dataset_id)
    
    async def generate_events():
        start_time = datetime.now()
        
        try:
            # Create runner config
            runner_config = {
                "type": request.llm_config.provider,
                "model_name": request.llm_config.model_name,
                "supports_vision": request.llm_config.supports_vision,
                "supports_image_generation": request.llm_config.supports_image_generation,
                "image_generation_model": request.llm_config.image_generation_model,
                "temperature": request.llm_config.temperature,
                "max_tokens": request.llm_config.max_tokens,
                "timeout": request.llm_config.timeout,
            }
            
            api_key = request.llm_config.api_key or os.environ.get("OPENAI_API_KEY", "")
            if api_key:
                runner_config["api_key"] = api_key
            if request.llm_config.base_url:
                runner_config["base_url"] = request.llm_config.base_url
            
            yield {
                "event": "init",
                "data": json.dumps({
                    "status": "initializing",
                    "message": f"Initializing {request.llm_config.provider} runner...",
                }),
            }
            await asyncio.sleep(0.1)
            
            # Create runner
            try:
                runner = RunnerFactory.create_runner(runner_config)
                if not runner.is_available():
                    yield {
                        "event": "error",
                        "data": json.dumps({
                            "status": "error",
                            "message": "Model/service is not available",
                        }),
                    }
                    return
            except Exception as e:
                yield {
                    "event": "error",
                    "data": json.dumps({
                        "status": "error",
                        "message": f"Failed to create runner: {str(e)}",
                    }),
                }
                return
            
            model_info = runner.get_model_info()
            
            yield {
                "event": "ready",
                "data": json.dumps({
                    "status": "ready",
                    "message": f"Runner ready: {runner.model_name}",
                    "model_info": model_info,
                }),
            }
            await asyncio.sleep(0.1)
            
            # Discover charts and tasks
            charts = dm.list_charts()
            if request.chart_ids:
                charts = [c for c in charts if c.chart_id in request.chart_ids]
            
            total_tasks = 0
            tasks_by_chart: Dict[str, Any] = {}
            charts_info: Dict[str, Any] = {}
            
            for chart in charts:
                chart_tasks = dm.list_tasks(chart.chart_id)
                if request.task_ids:
                    chart_tasks = [t for t in chart_tasks if t.task_id in request.task_ids]
                if chart_tasks:
                    tasks_by_chart[chart.chart_id] = chart_tasks
                    charts_info[chart.chart_id] = chart
                    total_tasks += len(chart_tasks)
            
            yield {
                "event": "discovery",
                "data": json.dumps({
                    "status": "discovered",
                    "charts_count": len(tasks_by_chart),
                    "tasks_count": total_tasks,
                }),
            }
            await asyncio.sleep(0.1)
            
            # Generate run_id early so we can save images to the correct directory
            run_id = result_manager._generate_run_id(runner.model_name, start_time)
            run_dir = result_manager._get_run_dir(run_id)
            run_dir.mkdir(parents=True, exist_ok=True)
            
            # Create TaskExecutor
            executor_config = TaskExecutorConfig(
                input_types=request.input_types if request.input_types else None,
                allow_partial_credit=True,
                save_detailed=True,
                system_prompt=None,
                prompt_level=request.prompt_level,
                chart_description_levels=request.chart_description_levels,
            )
            task_executor = TaskExecutor(dm, executor_config)
            
            # Run benchmark and collect results
            completed = 0
            chart_results: List[ChartResult] = []
            flat_results: List[Dict[str, Any]] = []
            
            for chart_id, tasks in tasks_by_chart.items():
                chart_info = charts_info[chart_id]
                task_results: List[TaskResultData] = []
                
                for task in tasks:
                    task_id = task.task_id
                    task_type = task.task_type
                    
                    selected_prompt = select_prompt_text(task.prompts, request.prompt_level)
                    yield {
                        "event": "task_start",
                        "data": json.dumps({
                            "status": "running",
                            "chart_id": chart_id,
                            "task_id": task_id,
                            "task_type": task_type,
                            "prompt": selected_prompt,
                            "progress": completed / total_tasks if total_tasks > 0 else 0,
                        }),
                    }
                    await asyncio.sleep(0.1)
                    
                    # Run task using TaskExecutor
                    exec_result = task_executor.run_task(runner, task.raw_config, chart_id)
                    task_result = exec_result.task_result
                    task_results.append(task_result)
                    
                    evaluation = task_result.evaluation
                    has_error = "error" in evaluation
                    processing_steps = exec_result.processing_steps or []
                    inputs_used = task_result.metadata.get("chart_inputs_used", {}).get("inputs_used", [])
                    
                    # Copy images from processing steps to run directory
                    if processing_steps:
                        images_task_dir = run_dir / "images" / chart_id / task_id
                        images_task_dir.mkdir(parents=True, exist_ok=True)
                        
                        for step in processing_steps:
                            if isinstance(step, dict):
                                step_images = step.get("images", {})
                                step_name = step.get("name", "unknown")
                                step_data = step.get("data", {})
                            else:
                                step_images = getattr(step, "images", {})
                                step_name = getattr(step, "name", "unknown")
                                step_data = getattr(step, "data", {})
                            
                            if step_data:
                                sanitized_data = _sanitize_data_dict(step_data)
                                if isinstance(step, dict):
                                    step["data"] = sanitized_data
                                else:
                                    step.data = sanitized_data
                            
                            if not step_images:
                                continue
                            
                            new_images = {}
                            for img_key, img_value in step_images.items():
                                if not img_value:
                                    continue
                                
                                relative_path = f"images/{chart_id}/{task_id}/{step_name}_{img_key}.png"
                                
                                if isinstance(img_value, str):
                                    src_path = Path(img_value)
                                    if src_path.exists():
                                        try:
                                            shutil.copy2(src_path, run_dir / relative_path)
                                            new_images[img_key] = relative_path
                                        except Exception as e:
                                            print(f"Failed to copy image {img_value}: {e}")
                                    elif img_value.startswith("images/"):
                                        new_images[img_key] = img_value
                            
                            if isinstance(step, dict):
                                step["images"] = new_images
                            else:
                                step.images = new_images
                    
                    # Handle generated image outputs (e.g., from OpenAI image generation)
                    if exec_result.rendered_image_path:
                        src_path = Path(exec_result.rendered_image_path)
                        if src_path.exists():
                            images_task_dir = run_dir / "images" / chart_id / task_id
                            images_task_dir.mkdir(parents=True, exist_ok=True)
                            
                            annotated_relative = f"images/{chart_id}/{task_id}/image_loading_annotated.png"
                            shutil.copy2(src_path, run_dir / annotated_relative)
                            
                            # Copy original image for comparison
                            original_relative = None
                            try:
                                original_img_path = chart_info.chart_dir / "render.png"
                                if original_img_path.exists():
                                    original_relative = f"images/{chart_id}/{task_id}/image_loading_original.png"
                                    shutil.copy2(original_img_path, run_dir / original_relative)
                            except Exception as e:
                                print(f"Failed to copy original image for {chart_id}/{task_id}: {e}")
                            
                            # Add or update image_loading processing step
                            has_image_loading = any(
                                (s.get("name") if isinstance(s, dict) else getattr(s, "name", None)) == "image_loading"
                                for s in processing_steps
                            )
                            
                            if not has_image_loading:
                                image_step = {
                                    "name": "image_loading",
                                    "description": "Load original and generated output images",
                                    "status": "success",
                                    "data": {},
                                    "images": {"annotated": annotated_relative},
                                }
                                if original_relative:
                                    image_step["images"]["original"] = original_relative
                                processing_steps = [image_step] + list(processing_steps)
                            else:
                                for step in processing_steps:
                                    step_name = step.get("name") if isinstance(step, dict) else getattr(step, "name", None)
                                    if step_name == "image_loading":
                                        imgs = step["images"] if isinstance(step, dict) else step.images
                                        imgs["annotated"] = annotated_relative
                                        if original_relative:
                                            imgs["original"] = original_relative
                                        break
                            
                            task_result.metadata["saved_output_image"] = annotated_relative
                    
                    _sanitize_metadata(task_result.metadata)
                    
                    if processing_steps:
                        task_result.metadata["processing_steps"] = processing_steps
                    
                    # Build result (unified for both success and error paths)
                    manual_evaluator = _create_manual_evaluator(task.raw_config)
                    manual_questions = manual_evaluator.get_questions()
                    
                    if has_error:
                        error_msg = evaluation.get("error", "Unknown error")
                        effective_score, effective_max, score_source = 0, 0, "none"
                    else:
                        error_msg = None
                        effective_score, effective_max, score_source = task_result.get_effective_score()
                        # Send output preview for successful tasks
                        yield {
                            "event": "task_output",
                            "data": json.dumps({
                                "status": "output",
                                "chart_id": chart_id,
                                "task_id": task_id,
                                "model_output": task_result.model_output[:2000],
                            }),
                        }
                        await asyncio.sleep(0.1)
                    
                    result = sanitize_for_json({
                        "chart_id": chart_id,
                        "task_id": task_id,
                        "task_type": task_type,
                        "prompt": selected_prompt,
                        "model_output": task_result.model_output,
                        "evaluation": evaluation,
                        "inputs_used": inputs_used,
                        "status": "error" if has_error else "completed",
                        "error": error_msg,
                        "duration_seconds": task_result.duration_seconds,
                        "processing_steps": processing_steps,
                        "manual_evaluation": None if has_error else task_result.manual_evaluation,
                        "manual_evaluation_questions": manual_questions,
                        "effective_score": effective_score,
                        "effective_max_score": effective_max,
                        "score_source": score_source,
                    })
                    flat_results.append(result)
                    
                    event_data = {
                        "status": "error" if has_error else "completed",
                        "chart_id": chart_id,
                        "task_id": task_id,
                        "result": result,
                        "run_id": run_id,
                        "progress": (completed + 1) / total_tasks if total_tasks > 0 else 1,
                    }
                    if has_error:
                        event_data["error"] = error_msg
                    
                    yield {
                        "event": "task_error" if has_error else "task_complete",
                        "data": json.dumps(event_data),
                    }
                    
                    completed += 1
                    await asyncio.sleep(0.1)
                
                chart_results.append(ChartResult(
                    chart_id=chart_id,
                    chart_type=chart_info.chart_type,
                    task_results=task_results,
                    chart_metadata=chart_info.to_dict(),
                ))
            
            end_time = datetime.now()
            
            benchmark_run = result_manager.create_run(
                model_info=model_info,
                benchmark_config={
                    "dataset_id": request.dataset_id,
                    "input_types": request.input_types,
                    "chart_ids": request.chart_ids,
                    "task_ids": request.task_ids,
                },
                charts_selected=list(tasks_by_chart.keys()),
                tasks_selected=request.task_ids,
                chart_results=chart_results,
                start_time=start_time,
                end_time=end_time,
                run_id=run_id,
            )
            
            saved_path = result_manager.save_run(benchmark_run)
            
            yield {
                "event": "complete",
                "data": json.dumps(sanitize_for_json({
                    "status": "complete",
                    "run_id": benchmark_run.run_id,
                    "results": flat_results,
                    "summary": {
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
                    },
                    "duration_seconds": benchmark_run.duration_seconds,
                    "saved_to": str(saved_path),
                })),
            }
            
        except Exception as e:
            traceback.print_exc()
            yield {
                "event": "error",
                "data": json.dumps({
                    "status": "error",
                    "message": str(e),
                }),
            }
    
    return EventSourceResponse(generate_events())


# =============================================================================
# Benchmark Runs API
# =============================================================================

@router.get("/benchmark/runs")
async def list_benchmark_runs(
    model_name: Optional[str] = Query(None, description="Filter by model name"),
    min_accuracy: Optional[float] = Query(None, description="Minimum accuracy threshold"),
    limit: Optional[int] = Query(None, description="Maximum number of runs"),
):
    """List all benchmark runs with optional filtering."""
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
    """Get runs that contain results for a specific chart, with task_results in API shape."""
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
    """Get the most recent benchmark run."""
    run = result_manager.get_latest_run()
    if run is None:
        return {"run": None, "message": "No benchmark runs found"}
    return _format_benchmark_run_response(run)


@router.get("/benchmark/runs/{run_id}")
async def get_benchmark_run(run_id: str):
    """Get a specific benchmark run by ID."""
    return _format_benchmark_run_response(_get_run_or_404(run_id))


@router.delete("/benchmark/runs/{run_id}")
async def delete_benchmark_run(run_id: str):
    """Delete a benchmark run."""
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
    """Submit a manual evaluation for a specific task in a benchmark run."""
    run = _get_run_or_404(run_id)
    _, task_result = _find_task_in_run(run, chart_id, task_id)
    
    task_config = task_result.metadata.get("task_full", {})
    manual_evaluator = _create_manual_evaluator(task_config)
    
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
async def get_manual_evaluation_questions(
    run_id: str,
    chart_id: str,
    task_id: str,
):
    """Get the manual evaluation questions for a specific task."""
    run = _get_run_or_404(run_id)
    _, task_result = _find_task_in_run(run, chart_id, task_id)
    
    task_config = task_result.metadata.get("task_full", {})
    manual_evaluator = _create_manual_evaluator(task_config)
    
    return {
        "questions": manual_evaluator.get_questions(),
        "has_existing_evaluation": task_result.manual_evaluation is not None,
        "existing_evaluation": task_result.manual_evaluation,
    }


@router.get("/benchmark/runs/{run_id}/images/{image_path:path}")
async def get_benchmark_run_image(run_id: str, image_path: str):
    """Serve an image from a benchmark run."""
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
    """Export a benchmark run as a Revisit user study ZIP file."""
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
        headers={
            "Content-Disposition": f'attachment; filename="{request.study_name}.zip"',
        },
    )


def _format_task_results_from_chart_result(chart_result_data: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Build the list of task result dicts (API shape) from a single chart_result dict."""
    task_results = []
    for task_data in chart_result_data.get("task_results", []):
        task = TaskResultData.from_dict(task_data)
        effective_score, effective_max, score_source = task.get_effective_score()
        task_config = task.metadata.get("task_full", {})
        manual_evaluator = _create_manual_evaluator(task_config)
        task_results.append({
            "chart_id": task.chart_id,
            "task_id": task.task_id,
            "task_type": task.task_type,
            "prompt": task.prompt,
            "model_output": task.model_output,
            "evaluation": task.evaluation,
            "inputs_used": task.metadata.get("chart_inputs_used", {}).get("inputs_used", []),
            "status": "error" if task.evaluation.get("error") else "completed",
            "error": task.evaluation.get("error"),
            "duration_seconds": task.duration_seconds,
            "processing_steps": task.metadata.get("processing_steps"),
            "manual_evaluation": task.manual_evaluation,
            "manual_evaluation_questions": manual_evaluator.get_questions(),
            "effective_score": effective_score,
            "effective_max_score": effective_max,
            "score_source": score_source,
        })
    return task_results


def _format_benchmark_run_response(run: BenchmarkRun) -> Dict[str, Any]:
    """Format a BenchmarkRun for API response with flattened task results."""
    task_results = []
    for chart_result in run.chart_results:
        task_results.extend(_format_task_results_from_chart_result(chart_result.to_dict()))
    
    # Recompute summary using effective scores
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
        "charts_selected": run.charts_selected,
        "tasks_selected": run.tasks_selected,
    }


# =============================================================================
# Discovery & Rendering Endpoints
# =============================================================================

@router.get("/evaluators")
async def get_evaluators():
    """Get list of available evaluators."""
    return {"evaluators": list(EvaluatorFactory._evaluators.keys())}


@router.get("/runners")
async def get_runners():
    """Get list of available runner types."""
    return {"runners": RunnerFactory.list_available_runners()}


@router.get("/renderers")
async def get_renderers():
    """Get list of available chart renderers."""
    return {"renderers": RendererFactory.list_available()}


@router.get("/datasets/{dataset_id}/charts/{chart_id}/render/{format_name}")
async def render_chart_by_id(
    dataset_id: str,
    chart_id: str,
    format_name: str,
    width: int = Query(default=800, ge=100, le=4000),
    height: int = Query(default=600, ge=100, le=4000),
):
    """Render a chart's code to PNG and return the image directly."""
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


# Include the router (nginx proxies /api/* to /*)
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

    # Re-initialize with CLI-provided dataset paths
    if args.dataset_paths:
        datasets = MultiDatasetManager(dataset_paths=[Path(p) for p in args.dataset_paths])
    # else: uses the auto-discovered default already set at module level

    uvicorn.run(app, host=args.host, port=args.port)

#!/usr/bin/env -S uv run --script
"""
AnnoBench API Server
FastAPI backend for the annotation benchmark visualization webapp.
"""

import asyncio
import base64
import concurrent.futures
import hashlib
import json
import logging
import os
import tempfile
import threading
import traceback
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from fastapi import BackgroundTasks, APIRouter, FastAPI, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from PIL import Image
from pydantic import BaseModel
from sse_starlette.sse import EventSourceResponse

from annobench import __version__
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
    FORMAT_METADATA,
    INPUT_TYPE_FILES,
    MultiDatasetManager,
    TaskNotFoundError,
)
from annobench.result_manager import (
    ResultManager,
    TaskResult as TaskResultData,
    RunNotFoundError,
    _merge_root_into_result,
    _find_entry_by_config_key,
    _build_config_key,
)
from annobench.task_executor import (
    INPUT_TYPE_TO_RENDERER,
    TaskExecutor,
    TaskExecutorConfig,
    build_chart_description,
    select_prompt_text,
)
from annobench.renderers import RendererFactory, RendererError
from annobench.revisit_exporter import export_revisit_study, RevisitExportError, RevisitStudyMetadata, TaskEntry as RevisitTaskEntry

logger = logging.getLogger(__name__)


def _cors_origins() -> list[str]:
    """Return explicitly allowed browser origins for local or hosted frontends."""
    configured = os.environ.get("ANNOBENCH_CORS_ORIGINS")
    if configured:
        return [origin.strip() for origin in configured.split(",") if origin.strip()]
    return ["http://localhost:5173", "http://127.0.0.1:5173"]


app = FastAPI(
    title="AnnoBench API",
    description="API for chart annotation benchmark visualization",
    version=__version__,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

datasets: MultiDatasetManager = MultiDatasetManager()
result_manager = ResultManager()
run_manager = RunManager()

_pending_reruns: set[tuple] = set()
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
    output_format: Optional[str] = None
    expected_annotations: Optional[Any] = None
    expected_answers: Optional[List[str]] = None


class LLMConfig(BaseModel):
    provider: str
    model_name: str
    api_key: Optional[str] = None
    base_url: Optional[str] = None
    supports_vision: bool = False
    supports_raster_generation: bool = False
    raster_generation_model: str = "gpt-image-1.5"
    raster_generation_quality: str = "high"
    temperature: float = 0.1
    max_tokens: int = 16384
    timeout: int = 1800


class ProviderModelsRequest(BaseModel):
    api_key: Optional[str] = None
    base_url: Optional[str] = None


class RasterPricingRequest(BaseModel):
    model: str
    api_key: Optional[str] = None
    base_url: Optional[str] = None


class BatchBenchmarkRequest(BaseModel):
    dataset_ids: List[str]
    llm_configs: List[LLMConfig]
    parallel: bool = False
    task_ids_by_dataset: Optional[Dict[str, List[List[str]]]] = None
    input_types: List[str] = ["vegalite"]
    output_type: str = "d3"
    prompt_level: str = "Execution"
    chart_description_levels: Optional[List[str]] = None


class CostEstimateRequest(BaseModel):
    dataset_ids: List[str]
    llm_configs: List[LLMConfig]
    task_ids_by_dataset: Optional[Dict[str, List[List[str]]]] = None
    input_types: List[str] = ["vegalite"]
    output_type: str = "d3"
    prompt_level: str = "Execution"
    chart_description_levels: Optional[List[str]] = None


class ManualEvaluationSubmission(BaseModel):
    model_info: Dict[str, Any]
    benchmark_config: Dict[str, Any]
    participant_id: str
    responses: List[Dict[str, Any]]
    evaluator_id: Optional[str] = None
    notes: Optional[str] = None


class RevisitConfigSelection(BaseModel):
    model_info: Dict[str, Any]
    benchmark_config: Dict[str, Any]
    tasks: List[Dict[str, str]]


class RevisitStudyRequest(BaseModel):
    selections: List[RevisitConfigSelection]
    study_name: str
    title: Optional[str] = None
    authors: Optional[List[str]] = None
    description: Optional[str] = None
    organizations: Optional[List[str]] = None
    contact_email: Optional[str] = None
    chunk_studies: bool = False
    charts_per_study: Optional[int] = None


class TaskConfigRequest(BaseModel):
    """Identifies a task result entry by model_info + benchmark_config."""
    model_info: Dict[str, Any]
    benchmark_config: Dict[str, Any]


class DeleteManualEvaluationRequest(BaseModel):
    model_info: Dict[str, Any]
    benchmark_config: Dict[str, Any]
    participant_id: str


class VLMJudgeRequest(BaseModel):
    vlm_config: LLMConfig


class VLMJudgeTaskRequest(BaseModel):
    model_info: Dict[str, Any]
    benchmark_config: Dict[str, Any]
    vlm_config: LLMConfig


class VLMJudgeBatchRequest(BaseModel):
    model_info: Dict[str, Any]
    benchmark_config: Dict[str, Any]
    vlm_config: LLMConfig
    tasks: List[Dict[str, str]]


class RerunTaskRequest(BaseModel):
    model_info: Dict[str, Any]
    benchmark_config: Dict[str, Any]
    api_key: Optional[str] = None


class PlaygroundRunRequest(BaseModel):
    dataset_id: str
    chart_id: str
    user_prompt: str
    llm_configs: List[LLMConfig]
    input_types: List[str] = ["vegalite"]
    output_type: str = "d3"
    chart_description_levels: Optional[List[str]] = None


class PlaygroundRerunRequest(BaseModel):
    dataset_id: str
    chart_id: str
    user_prompt: str
    model_info: Dict[str, Any]
    benchmark_config: Dict[str, Any]
    api_key: Optional[str] = None
    feed_previous_error: bool = False
    previous_model_output: Optional[str] = None
    previous_error_text: Optional[str] = None


class PlaygroundVlmJudgeRequest(BaseModel):
    dataset_id: str
    chart_id: str
    task_id: str
    model_info: Dict[str, Any]
    benchmark_config: Dict[str, Any]
    vlm_config: LLMConfig
    task_type: str
    prompt: str
    model_output: str
    expected_answers: Optional[List[str]] = None
    expected_annotations: Any = None
    annotation_rasters: Optional[Dict[str, Any]] = None


class CostEstimateResponse(BaseModel):
    total_charts: int
    total_tasks: int
    tasks_with_raster_input: int
    tasks_with_raster_output: int
    estimated_prompt_tokens: int
    estimated_completion_tokens: int
    raster_output_size_counts: Dict[str, int]
    task_type_counts: Dict[str, int]
    input_type_counts: Dict[str, int]


# =============================================================================
# Helper Functions
# =============================================================================


def _inject_tasks_rerunning_per_batch_slice(payload: Dict[str, Any]) -> None:
    """Set model_runs[i].tasks_rerunning from _pending_reruns for that slice's config key only."""
    run_bc = payload.get("benchmark_config") or {}
    with _pending_reruns_lock:
        pending = [rk for rk in _pending_reruns if len(rk) >= 4]
    for mr in payload.get("model_runs") or []:
        mi = mr.get("model_info") or {}
        if not mi.get("model_name"):
            mr["tasks_rerunning"] = []
            continue
        sk = _build_config_key(mi, run_bc)
        mr["tasks_rerunning"] = [
            {"chart_id": rk[1], "task_id": rk[2]}
            for rk in pending
            if rk[3] == sk
        ]
    payload["tasks_rerunning"] = []


def _benchmark_run_rest_response(run_id: str) -> Dict[str, Any]:
    try:
        result_manager._load_run_index(run_id)
    except RunNotFoundError:
        raise HTTPException(status_code=404, detail=f"Run not found: {run_id}")
    payload = result_manager.build_batch_run_rest_payload(run_id)
    _inject_tasks_rerunning_per_batch_slice(payload)
    return payload


def _estimate_raster_output_size_from_path(raster_path: Path) -> str:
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


def _runner_config_from_model_info(model_info: Dict[str, Any], api_key: Optional[str] = None) -> dict:
    config = model_info.get("config", {})
    provider = config["type"]
    llm_config = {
        "type": provider,
        "provider": provider,
        "model_name": model_info["model_name"],
        "supports_vision": model_info.get("supports_vision", False),
        "supports_raster_generation": model_info.get("supports_raster_generation", False),
        "temperature": config.get("temperature", 0.1),
        "max_tokens": config.get("max_tokens", 16384),
        "timeout": config.get("timeout", 1800),
        "raster_generation_model": config.get("raster_generation_model", "gpt-image-1.5"),
        "raster_generation_quality": config.get("raster_generation_quality", "high"),
    }
    if config.get("base_url"):
        llm_config["base_url"] = config["base_url"]
    if api_key is not None:
        llm_config["api_key"] = api_key
    else:
        llm_config["api_key"] = _resolve_api_key(llm_config) or ""
    return llm_config


def _runner_config_from_llm_dict(llm_dict: Dict[str, Any]) -> Dict[str, Any]:
    api_key = llm_dict.get("api_key") or _resolve_api_key(llm_dict)
    runner_config: Dict[str, Any] = {
        "type": llm_dict["provider"],
        "model_name": llm_dict["model_name"],
        "supports_vision": llm_dict.get("supports_vision", False),
        "supports_raster_generation": llm_dict.get("supports_raster_generation", False),
        "raster_generation_model": llm_dict.get("raster_generation_model", "gpt-image-1.5"),
        "raster_generation_quality": llm_dict.get("raster_generation_quality", "high"),
        "temperature": llm_dict.get("temperature", 0.1),
        "max_tokens": llm_dict.get("max_tokens", 16384),
        "timeout": llm_dict.get("timeout", 1800),
    }
    if api_key:
        runner_config["api_key"] = api_key
    if llm_dict.get("base_url"):
        runner_config["base_url"] = llm_dict["base_url"]
    return runner_config


PLAYGROUND_TASK_ID = "playground"


def _playground_synthetic_task_config(output_type: str) -> Dict[str, Any]:
    """Task dict for executor only — not loaded from dataset YAML. Instruction text is playground_user_prompt."""
    is_viz = output_type in INPUT_TYPE_TO_RENDERER or output_type == "raster"
    base: Dict[str, Any] = {
        "task_id": PLAYGROUND_TASK_ID,
        "prompts": [{"level": "Execution", "text": ""}],
        "tags": [],
    }
    if is_viz:
        return {
            **base,
            "task_type": "annotation",
            "output_format": "visualization",
            "evaluation_method": "manual",
        }
    return {
        **base,
        "task_type": "qa",
        "output_format": "text",
        "evaluation_method": "manual",
        "expected_answers": [],
    }


def _png_path_to_data_url(path: Path) -> str:
    b64 = base64.standard_b64encode(path.read_bytes()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def _decode_data_url_png_to_path(data_url: str, dest: Path) -> None:
    if not data_url.startswith("data:"):
        raise ValueError("expected a data: URL")
    comma = data_url.find(",")
    if comma < 0:
        raise ValueError("invalid data URL")
    raw_b64 = data_url[comma + 1 :].strip()
    dest.write_bytes(base64.standard_b64decode(raw_b64))


def _safe_raster_filename_part(s: str) -> str:
    out = "".join(c if c.isalnum() or c in "-_" else "_" for c in s)
    return (out[:64] or "r").strip("_") or "r"


def _materialize_playground_rasters_for_vlm(task_dir: Path, rasters: Dict[str, Any]) -> Dict[str, Any]:
    """Write data: PNG URLs to *task_dir* and return rasters dict with relative paths."""
    out: Dict[str, Any] = {}
    for key, val in rasters.items():
        if key == "input_rasters" and isinstance(val, dict):
            ir: Dict[str, str] = {}
            for ik, s in val.items():
                if isinstance(s, str) and s.startswith("data:"):
                    fn = f"in_{_safe_raster_filename_part(str(ik))}.png"
                    _decode_data_url_png_to_path(s, task_dir / fn)
                    ir[str(ik)] = fn
                elif isinstance(s, str):
                    ir[str(ik)] = s
            out[key] = ir
        elif isinstance(val, str) and val.startswith("data:"):
            fn = f"{_safe_raster_filename_part(key)}.png"
            _decode_data_url_png_to_path(val, task_dir / fn)
            out[key] = fn
        else:
            out[key] = val
    return out


def _annotation_rasters_to_data_urls(task_dir: Path, rasters: Dict[str, Any] | None) -> Dict[str, Any] | None:
    """Inline raster files as data URLs so the client does not need persisted result paths."""
    if not rasters:
        return None
    out: Dict[str, Any] = {}
    for key, val in rasters.items():
        if key == "input_rasters" and isinstance(val, dict):
            ir: Dict[str, str] = {}
            for ik, rel in val.items():
                if isinstance(rel, str):
                    p = task_dir / rel
                    ir[ik] = _png_path_to_data_url(p) if p.is_file() else rel
                else:
                    ir[str(ik)] = str(rel)
            out[key] = ir
        elif isinstance(val, str):
            p = task_dir / val
            out[key] = _png_path_to_data_url(p) if p.is_file() else val
        else:
            out[key] = val
    return out


def _playground_format_result_row(
    dataset_id: str,
    chart_id: str,
    model_info: Dict[str, Any],
    benchmark_config: Dict[str, Any],
    task: TaskResultData,
    task_dir: Path,
) -> Dict[str, Any]:
    """Same REST shape as _format_entries_from_task_data rows; rasters as data URLs."""
    effective_rubric_scores, score_source = task.get_effective_rubric_scores()
    ar_raw = task.metadata.get("annotation_rasters")
    ar_data = _annotation_rasters_to_data_urls(task_dir, ar_raw)
    return {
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
        "expected_answers": task.expected_answers,
        "expected_annotations": task.expected_annotations,
        "input_code": task.metadata.get("input_code"),
        "output_type": task.metadata.get("output_type"),
        "evaluation": task.evaluation,
        "inputs_used": task.metadata.get("inputs_used", []),
        "status": "error" if task.evaluation.get("error") else "completed",
        "error": task.evaluation.get("error"),
        "duration_seconds": task.duration_seconds,
        "annotation_rasters": ar_data,
        "output_render_error": task.metadata.get("output_render_error"),
        "input_render_errors": task.metadata.get("input_render_errors") or {},
        "manual_evaluations": task.manual_evaluations or {},
        "manual_evaluation_questions": [],
        "effective_rubric_scores": effective_rubric_scores,
        "score_source": score_source,
        "reused": task.metadata.get("reused", False),
        "vlm_evaluations": task.metadata.get("vlm_evaluations", []),
    }


def _playground_execute_task(
    dataset_id: str,
    chart_id: str,
    user_prompt: str,
    runner_config: Dict[str, Any],
    benchmark_config: Dict[str, Any],
    input_types: List[str],
    output_type: str,
    chart_description_levels: Optional[List[str]],
    error_context: Optional[Dict[str, str]] = None,
) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    """Run one playground task (ephemeral); returns (formatted_result_row, error_message)."""
    model_label = runner_config.get("model_name", "unknown")
    try:
        dm = datasets.get_manager(dataset_id)
    except DatasetNotFoundError:
        return None, f"Dataset not found: {dataset_id}"

    try:
        chart_info = dm.get_chart(chart_id)
    except ChartNotFoundError:
        return None, f"Chart not found: {chart_id}"

    if not runner_config.get("api_key"):
        return None, f"API key required for model {model_label}"

    try:
        runner = LLMRunner.from_config(runner_config)
        if not runner.is_available():
            return None, f"Model unavailable or invalid API key: {model_label}"
    except Exception as e:
        err = str(e).lower()
        if "api" in err and "key" in err or "auth" in err or "401" in err or "403" in err:
            return None, f"API key required for model {model_label}"
        return None, f"Failed to create runner for {model_label}: {e}"

    model_info = runner.get_model_info()
    chart_descriptions = getattr(chart_info, "chart_descriptions", []) or []
    chart_dir_path = Path(chart_info.chart_dir)
    synthetic_task = _playground_synthetic_task_config(output_type)

    executor_config = TaskExecutorConfig(
        input_types=input_types if input_types else None,
        output_type=output_type,
        save_detailed=True,
        system_prompt=None,
        chart_description_levels=chart_description_levels,
        playground_user_prompt=user_prompt,
        error_context=error_context,
    )
    task_executor = TaskExecutor(dm, executor_config)
    exec_result = task_executor.run_task(runner, synthetic_task, chart_id)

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

    with tempfile.TemporaryDirectory() as td:
        task_dir = Path(td)
        new_task_result = process_task_result_after_run(
            exec_result,
            task_dir,
            chart_id,
            PLAYGROUND_TASK_ID,
            chart_dir_path,
            chart_descriptions,
            inputs_used,
            chart_description_text,
            None,
        )
        row = _playground_format_result_row(
            dataset_id, chart_id, model_info, benchmark_config, new_task_result, task_dir,
        )
    return row, None


def _playground_run_one_model(
    dataset_id: str,
    chart_id: str,
    user_prompt: str,
    llm_dict: Dict[str, Any],
    input_types: List[str],
    output_type: str,
    chart_description_levels: Optional[List[str]],
    benchmark_config: Dict[str, Any],
) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    runner_config = _runner_config_from_llm_dict(llm_dict)
    return _playground_execute_task(
        dataset_id,
        chart_id,
        user_prompt,
        runner_config,
        benchmark_config,
        input_types,
        output_type,
        chart_description_levels,
        None,
    )


# =============================================================================
# Dataset & Chart & Task Endpoints
# =============================================================================

@router.get("/")
async def root():
    return {"message": "AnnoBench API", "version": __version__}


@router.get("/health")
async def health():
    """Lightweight liveness endpoint for containers and deployment platforms."""
    return {"status": "ok"}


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
                "type": "raster",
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

    known_formats = set(INPUT_TYPE_FILES.keys())
    format_counts: Dict[str, int] = {f: 0 for f in known_formats}
    format_counts["other"] = 0
    for c in charts:
        for f in c.available_formats:
            if f in known_formats:
                format_counts[f] += 1
            else:
                format_counts["other"] += 1

    tag_counts: Dict[str, int] = {}
    prompt_level_counts: Dict[str, int] = {}
    chart_type_counts: Dict[str, int] = {}

    for _chart_id, task in all_tasks:
        for tag in task.tags or []:
            tag_counts[tag] = tag_counts.get(tag, 0) + 1
        levels_in_task = set()
        for p in task.prompts or []:
            level = p.get("level")
            if level:
                levels_in_task.add(level)
        for lev in levels_in_task:
            prompt_level_counts[lev] = prompt_level_counts.get(lev, 0) + 1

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


@router.get("/datasets/{dataset_id}/result-counts")
async def get_dataset_result_counts(dataset_id: str):
    """Return the number of result entries per chart for a dataset."""
    return result_manager.get_result_counts_by_chart(dataset_id)


# =============================================================================
# Benchmark Cost Estimation
# =============================================================================

@router.post("/benchmark/estimate-cost")
async def estimate_benchmark_cost(request: CostEstimateRequest):
    """Estimate cost per model. Returns a list of estimates, one per llm_config."""
    effective_input_types = request.input_types if request.input_types else None

    # Compute task/chart stats (shared across models)
    total_tasks = 0
    total_charts = 0
    total_prompt_chars = 0
    task_type_counts: Dict[str, int] = {}
    input_type_counts: Dict[str, int] = {}
    raster_output_size_counts: Dict[str, int] = {}
    has_raster_task_count = 0
    raster_output_task_count = 0

    for dataset_id in request.dataset_ids:
        dm = _get_dataset_manager(dataset_id)
        task_pairs = (
            None if request.task_ids_by_dataset is None
            else request.task_ids_by_dataset.get(dataset_id) or []
        )
        tasks_by_chart: Dict[str, list] = {
            chart.chart_id: chart_tasks
            for chart, chart_tasks in dm.list_runnable_tasks(
                effective_input_types, request.prompt_level, task_pairs
            )
        }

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
            estimated_raster_output_size = "1024x1024"
            if has_raster_input:
                try:
                    raster_path = Path(chart_inputs["raster"])
                    estimated_raster_output_size = _estimate_raster_output_size_from_path(raster_path)
                except Exception:
                    estimated_raster_output_size = "1024x1024"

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

                if has_raster_input:
                    has_raster_task_count += 1

                if task.output_format == "visualization" and request.output_type == "raster":
                    raster_output_task_count += 1
                    raster_output_size_counts[estimated_raster_output_size] = (
                        raster_output_size_counts.get(estimated_raster_output_size, 0) + 1
                    )

                prompt_text = select_prompt_text(task.prompts, request.prompt_level) if task.prompts else ""
                total_prompt_chars += len(prompt_text) + 300 + text_input_chars + chart_desc_chars

    estimated_prompt_tokens = total_prompt_chars // 4

    estimates = []
    for llm_config in request.llm_configs:
        tasks_with_raster_input = has_raster_task_count if llm_config.supports_vision else 0
        estimated_completion_tokens = llm_config.max_tokens * total_tasks
        estimates.append(CostEstimateResponse(
            total_charts=total_charts,
            total_tasks=total_tasks,
            tasks_with_raster_input=tasks_with_raster_input,
            tasks_with_raster_output=raster_output_task_count,
            estimated_prompt_tokens=estimated_prompt_tokens,
            estimated_completion_tokens=estimated_completion_tokens,
            raster_output_size_counts=raster_output_size_counts,
            task_type_counts=task_type_counts,
            input_type_counts=input_type_counts,
        ).model_dump())

    return {"estimates": estimates}


# =============================================================================
# Benchmark Task Preview
# =============================================================================

class PreviewTasksRequest(BaseModel):
    dataset_ids: List[str]
    input_types: List[str] = ["vegalite"]
    prompt_level: str = "Execution"
    chart_description_levels: Optional[List[str]] = None


class PreviewTaskItem(BaseModel):
    dataset_id: str
    chart_id: str
    task_id: str
    task_type: str
    description: str
    chart_type: str
    tags: List[str] = []
    missing_reasons: List[str] = []


@router.post("/benchmark/preview-tasks")
async def preview_tasks(request: PreviewTasksRequest):
    items: List[Dict[str, Any]] = []
    effective_input_types = request.input_types or None

    for dataset_id in request.dataset_ids:
        dm = _get_dataset_manager(dataset_id)
        charts = dm.list_charts()
        for chart in charts:
            reasons_for_chart: List[str] = []

            chart_inputs = dm.get_chart_inputs(chart.chart_id, effective_input_types)
            if not chart_inputs and effective_input_types:
                missing_types = [t for t in effective_input_types if t not in chart.available_formats]
                reasons_for_chart.append(f"Input type(s) not available: {', '.join(missing_types)}")

            if request.chart_description_levels:
                chart_levels = {d.get("level") for d in chart.chart_descriptions}
                missing_levels = [l for l in request.chart_description_levels if l not in chart_levels]
                if missing_levels:
                    reasons_for_chart.append(f"Chart description(s) not available: {', '.join(missing_levels)}")

            chart_tasks = dm.list_tasks(chart.chart_id)
            for task in chart_tasks:
                reasons = list(reasons_for_chart)

                if request.prompt_level and not any(
                    p.get("level") == request.prompt_level for p in task.prompts
                ):
                    reasons.append(f"Prompt level '{request.prompt_level}' not available")

                items.append({
                    "dataset_id": dataset_id,
                    "chart_id": chart.chart_id,
                    "task_id": task.task_id,
                    "task_type": task.task_type,
                    "description": task.description,
                    "chart_type": chart.chart_type,
                    "tags": task.tags or [],
                    "missing_reasons": reasons,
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
        "supports_raster_generation": cfg.get("supports_raster_generation", False),
        "raster_generation_model": cfg.get("raster_generation_model", "gpt-image-1.5"),
        "raster_generation_quality": cfg.get("raster_generation_quality", "high"),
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


@router.post("/benchmark/start-batch")
async def start_batch_benchmark(request: BatchBenchmarkRequest):
    """Start benchmark runs for one or more models (parallel or sequential)."""
    if not request.llm_configs:
        raise HTTPException(status_code=400, detail="At least one LLM config is required")

    ds_list: list[tuple[str, Any]] = []
    for ds_id in request.dataset_ids:
        dm = _get_dataset_manager(ds_id)
        ds_list.append((ds_id, dm))

    shared_kwargs = dict(
        datasets=ds_list,
        result_manager=result_manager,
        task_ids_by_dataset=request.task_ids_by_dataset,
        input_types=request.input_types,
        output_type=request.output_type,
        prompt_level=request.prompt_level,
        chart_description_levels=request.chart_description_levels,
    )

    configs = [c.model_dump() for c in request.llm_configs]

    start_ts = datetime.now()
    batch_run_id = result_manager.generate_batch_run_id(start_ts)
    benchmark_config = {
        "dataset_ids": list(request.dataset_ids),
        "input_types": request.input_types or ["vegalite"],
        "output_type": request.output_type,
        "task_ids_by_dataset": request.task_ids_by_dataset,
        "prompt_level": request.prompt_level,
        "chart_description_levels": request.chart_description_levels,
    }
    result_manager.init_run_index(
        batch_run_id,
        start_ts.isoformat(),
        benchmark_config,
        configs,
        request.parallel,
    )

    if request.parallel or len(configs) == 1:
        run_ids = [
            run_manager.start_run(
                llm_config=cfg,
                batch_run_id=batch_run_id,
                batch_model_index=i,
                active_run_id=f"{batch_run_id}_m{i}",
                **shared_kwargs,
            )
            for i, cfg in enumerate(configs)
        ]
    else:
        run_ids = run_manager.start_sequential_batch(
            llm_configs=configs,
            batch_run_id=batch_run_id,
            **shared_kwargs,
        )

    return {"batch_run_id": batch_run_id, "run_ids": run_ids, "status": "starting"}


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
    stopped_run_ids = run_manager.stop_run(run_id)
    if not stopped_run_ids:
        raise HTTPException(status_code=404, detail=f"Active run not found: {run_id}")
    return {"status": "stopping", "run_id": run_id, "stopped_run_ids": stopped_run_ids}


# =============================================================================
# Benchmark Runs API
# =============================================================================

@router.get("/benchmark/runs")
async def list_benchmark_runs(
    model_name: Optional[str] = Query(None, description="Filter by model name"),
    limit: Optional[int] = Query(None, description="Maximum number of runs"),
):
    runs = result_manager.list_runs(
        model_name=model_name,
        limit=limit,
    )
    return {"runs": [r.to_dict() for r in runs], "total": len(runs)}


@router.get("/benchmark/dashboard-aggregate")
async def get_benchmark_dashboard_aggregate():
    """Models used in saved runs, VLM judge models, and manual evaluator IDs (from stored results)."""
    return result_manager.get_dashboard_aggregate()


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
            "benchmark_config": r.get("benchmark_config", {}),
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


@router.get("/benchmark/results/by-task")
async def get_task_results_by_task(
    dataset_id: str = Query(..., description="Dataset ID"),
    chart_id: str = Query(..., description="Chart ID"),
    task_id: str = Query(..., description="Task ID"),
):
    """All formatted result entries for one task (one results.json file)."""
    task_data = result_manager._load_task_results_file(dataset_id, chart_id, task_id)
    return {"results": _format_entries_from_task_data(task_data, dataset_id)}


@router.post("/benchmark/playground/run")
async def playground_run(request: PlaygroundRunRequest):
    """Run with a custom user prompt across multiple models; ephemeral (no results.json writes).

    Does not load benchmark tasks from the dataset: the Task prompt field is the only task
    instruction; task type and output mode follow the selected output type (viz vs text).
    """
    user_prompt = request.user_prompt.strip()
    if not user_prompt:
        raise HTTPException(status_code=400, detail="user_prompt is required")
    if not request.llm_configs:
        raise HTTPException(status_code=400, detail="At least one llm_config is required")

    dm = _get_dataset_manager(request.dataset_id)
    try:
        dm.get_chart(request.chart_id)
    except ChartNotFoundError:
        raise HTTPException(status_code=404, detail=f"Chart not found: {request.chart_id}")

    digest = hashlib.sha256(user_prompt.encode("utf-8")).hexdigest()[:24]
    clevels = request.chart_description_levels
    benchmark_config: Dict[str, Any] = {
        "input_types": request.input_types or ["vegalite"],
        "output_type": request.output_type,
        "chart_description_levels": clevels,
        "playground_prompt_digest": digest,
    }
    itypes = request.input_types or ["vegalite"]
    otype = request.output_type

    loop = asyncio.get_event_loop()
    max_workers = max(1, len(request.llm_configs))

    def run_one(cfg: LLMConfig) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        llm_dict = cfg.model_dump()
        return _playground_run_one_model(
            request.dataset_id,
            request.chart_id,
            user_prompt,
            llm_dict,
            itypes,
            otype,
            clevels,
            benchmark_config,
        )

    with concurrent.futures.ThreadPoolExecutor(max_workers=max_workers) as pool:
        futures = [loop.run_in_executor(pool, run_one, cfg) for cfg in request.llm_configs]
        outcomes = await asyncio.gather(*futures)

    results: List[Dict[str, Any]] = []
    errors: List[Dict[str, Any]] = []
    for cfg, outcome in zip(request.llm_configs, outcomes):
        if isinstance(outcome, BaseException):
            errors.append({"model_name": cfg.model_name, "error": str(outcome)})
            continue
        row, err = outcome
        if err:
            errors.append({"model_name": cfg.model_name, "error": err})
        elif row:
            results.append(row)

    return {
        "results": results,
        "errors": errors,
        "benchmark_config": benchmark_config,
        "task_id": PLAYGROUND_TASK_ID,
    }


def _playground_rerun_sync(body: PlaygroundRerunRequest) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    user_prompt = body.user_prompt.strip()
    if not user_prompt:
        return None, "user_prompt is required"
    try:
        dm = datasets.get_manager(body.dataset_id)
    except DatasetNotFoundError:
        return None, f"Dataset not found: {body.dataset_id}"
    try:
        dm.get_chart(body.chart_id)
    except ChartNotFoundError:
        return None, f"Chart not found: {body.chart_id}"
    bc = body.benchmark_config
    itypes = list(bc.get("input_types") or ["vegalite"])
    otype = str(bc.get("output_type") or "d3")
    clevels = bc.get("chart_description_levels")
    if clevels is not None and not isinstance(clevels, list):
        clevels = None

    runner_config = _runner_config_from_model_info(body.model_info, body.api_key)
    error_context = None
    if body.feed_previous_error:
        out = (body.previous_model_output or "").strip()
        err = (body.previous_error_text or "").strip()
        if out and err:
            error_context = {"model_output": out, "error": err}

    return _playground_execute_task(
        body.dataset_id,
        body.chart_id,
        user_prompt,
        runner_config,
        bc,
        itypes,
        otype,
        clevels,
        error_context,
    )


def _playground_vlm_judge_sync(request: PlaygroundVlmJudgeRequest) -> Dict[str, Any]:
    api_key = _resolve_api_key(request.vlm_config.model_dump())
    vlm_config = _build_vlm_config_dict(request.vlm_config, api_key)
    judge = VLMJudge(vlm_config)

    with tempfile.TemporaryDirectory() as td:
        tdir = Path(td)
        rasters = request.annotation_rasters
        mat: Dict[str, Any] | None
        if rasters:
            mat = _materialize_playground_rasters_for_vlm(tdir, dict(rasters))
        else:
            mat = None
        task_data_for_judge = {
            "task_id": request.task_id,
            "chart_id": request.chart_id,
            "task_type": request.task_type,
            "prompt": request.prompt,
            "model_output": request.model_output,
            "expected_answers": request.expected_answers,
            "expected_annotations": request.expected_annotations,
            "annotation_rasters": mat,
        }
        try:
            judge_result = judge.judge_task(task_data_for_judge, task_dir=str(tdir))
        except Exception as e:
            judge_result = {
                "scores": {},
                "explanation": f"VLM judge error: {e}",
                "issues": [str(e)],
            }

    return {
        "judge_model": {
            "provider": request.vlm_config.provider,
            "model_name": request.vlm_config.model_name,
            "timestamp": datetime.now().isoformat(),
        },
        "scores": judge_result.get("scores", {}),
        "explanation": judge_result.get("explanation", ""),
        "issues": judge_result.get("issues", []),
    }


@router.post("/benchmark/playground/rerun")
async def playground_rerun_endpoint(body: PlaygroundRerunRequest):
    """Ephemeral single-model rerun (same prompt/config as playground run); does not write results.json."""
    _get_dataset_manager(body.dataset_id)
    loop = asyncio.get_event_loop()
    row, err = await loop.run_in_executor(None, lambda: _playground_rerun_sync(body))
    if err:
        if "api key" in err.lower():
            raise HTTPException(status_code=401, detail=err)
        raise HTTPException(status_code=400, detail=err)
    if not row:
        raise HTTPException(status_code=500, detail="Playground rerun produced no result")
    return {"result": row}


@router.post("/benchmark/playground/vlm-judge")
async def playground_vlm_judge_endpoint(request: PlaygroundVlmJudgeRequest):
    """VLM judge from an in-memory playground row (data-URL rasters); does not persist."""
    _get_dataset_manager(request.dataset_id)
    loop = asyncio.get_event_loop()
    return await loop.run_in_executor(None, lambda: _playground_vlm_judge_sync(request))


@router.get("/benchmark/runs/latest")
async def get_latest_benchmark_run():
    runs = result_manager.list_runs()
    if not runs:
        return {"run": None, "message": "No benchmark runs found"}
    return {"run": _benchmark_run_rest_response(runs[0].run_id)}


@router.get("/benchmark/runs/{run_id}")
async def get_benchmark_run(run_id: str):
    return _benchmark_run_rest_response(run_id)


@router.get("/benchmark/runs/{run_id}/task-selection")
async def get_run_task_selection(run_id: str):
    """Every task the run was configured to execute (including ones not finished yet)."""
    try:
        run_index = result_manager._load_run_index(run_id)
    except RunNotFoundError:
        raise HTTPException(status_code=404, detail=f"Run not found: {run_id}")
    bc = run_index.get("benchmark_config") or {}
    task_ids_by_dataset = bc.get("task_ids_by_dataset")
    dataset_ids: List[str] = list(bc.get("dataset_ids") or [])

    tasks: List[Dict[str, str]] = []
    for dataset_id in dataset_ids:
        try:
            dm = datasets.get_manager(dataset_id)
        except DatasetNotFoundError:
            continue
        task_pairs = None if task_ids_by_dataset is None else task_ids_by_dataset.get(dataset_id) or []
        for chart, chart_tasks in dm.list_runnable_tasks(
            bc.get("input_types"), bc.get("prompt_level"), task_pairs
        ):
            tasks.extend(
                {"dataset_id": dataset_id, "chart_id": chart.chart_id, "task_id": t.task_id}
                for t in chart_tasks
            )
    return {"run_id": run_id, "dataset_ids": dataset_ids, "tasks": tasks}


@router.post("/benchmark/tasks/{dataset_id}/{chart_id}/{task_id}/manual-evaluation/questions")
async def get_manual_evaluation_questions(
    dataset_id: str,
    chart_id: str,
    task_id: str,
    body: TaskConfigRequest,
):
    """Get manual evaluation questions for a task entry identified by model_info/benchmark_config."""
    task_data = result_manager._load_task_results_file(dataset_id, chart_id, task_id)
    entry = _find_entry_by_config_key(task_data, body.model_info, body.benchmark_config)
    if entry is None:
        raise HTTPException(status_code=404, detail="Task entry not found for the given model/config")

    result_dict = dict(entry.get("result", {}))
    _merge_root_into_result(task_data, result_dict)
    task = TaskResultData.from_dict(result_dict)

    return {
        "questions": _get_manual_evaluation_questions(task_data),
        "all_evaluations": task.manual_evaluations or {},
    }


@router.post("/benchmark/tasks/{dataset_id}/{chart_id}/{task_id}/manual-evaluation")
async def submit_manual_evaluation_direct(
    dataset_id: str,
    chart_id: str,
    task_id: str,
    submission: ManualEvaluationSubmission,
):
    """Submit manual evaluation for a task entry identified by model_info/benchmark_config."""
    task_data = result_manager._load_task_results_file(dataset_id, chart_id, task_id)
    entry = _find_entry_by_config_key(task_data, submission.model_info, submission.benchmark_config)
    if entry is None:
        raise HTTPException(status_code=404, detail="Task entry not found for the given model/config")

    result_dict = dict(entry.get("result", {}))
    _merge_root_into_result(task_data, result_dict)
    md = dict(result_dict.get("metadata", {}))
    rasters = entry.get("rasters", {})
    vlm_evals = entry.get("vlm_evaluations", [])
    if rasters:
        md["annotation_rasters"] = rasters
    if vlm_evals:
        md["vlm_evaluations"] = vlm_evals
    result_dict["metadata"] = md
    task = TaskResultData.from_dict(result_dict)

    manual_evaluator = ManualEvaluator.from_task_metadata(task.metadata, task.evaluation, task.task_type)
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

    saved_task = result_manager.save_manual_evaluation_direct(
        dataset_id, chart_id, task_id,
        submission.model_info, submission.benchmark_config,
        submission.participant_id,
        evaluation_result,
    )
    if saved_task is None:
        raise HTTPException(status_code=500, detail="Failed to save manual evaluation")

    effective_rubric_scores, _ = saved_task.get_effective_rubric_scores()

    return {
        "status": "success",
        "chart_id": chart_id,
        "task_id": task_id,
        "manual_evaluations": saved_task.manual_evaluations or {},
        "effective_rubric_scores": effective_rubric_scores,
    }


@router.post("/benchmark/tasks/{dataset_id}/{chart_id}/{task_id}/manual-evaluation/delete")
async def delete_manual_evaluation(
    dataset_id: str,
    chart_id: str,
    task_id: str,
    body: DeleteManualEvaluationRequest,
):
    """Delete a participant's manual evaluation from a task entry."""
    updated_task = result_manager.delete_manual_evaluation(
        dataset_id, chart_id, task_id,
        body.model_info, body.benchmark_config,
        body.participant_id,
    )
    if updated_task is None:
        raise HTTPException(status_code=404, detail="Evaluation not found")

    effective_rubric_scores, score_source = updated_task.get_effective_rubric_scores()

    return {
        "status": "success",
        "manual_evaluations": updated_task.manual_evaluations or {},
        "effective_rubric_scores": effective_rubric_scores,
        "score_source": score_source,
    }


@router.get("/benchmark/results/{dataset_id}/{chart_id}/{task_id}/rasters/{raster_relpath:path}")
async def get_task_raster(dataset_id: str, chart_id: str, task_id: str, raster_relpath: str):
    """Serve a raster file from a task result folder."""
    task_dir = result_manager.get_task_dir(dataset_id, chart_id, task_id)
    full_path = task_dir / raster_relpath

    if not full_path.exists():
        raise HTTPException(status_code=404, detail=f"Raster not found: {raster_relpath}")

    try:
        full_path.resolve().relative_to(task_dir.resolve())
    except ValueError:
        raise HTTPException(status_code=403, detail="Access denied")

    return FileResponse(full_path)


def _execute_rerun_sync(
    dataset_id: str,
    chart_id: str,
    task_id: str,
    model_info: dict,
    benchmark_config: dict,
    runner_config: dict,
    chart_dir: str,
    chart_descriptions: list,
    task_raw_config: dict,
    feed_previous_error: bool = False,
) -> None:
    """Run a single task rerun and save directly to task results.json.

    When *feed_previous_error* is True the old entry's model output and error
    are passed via ``TaskExecutorConfig.error_context``.  The executor appends
    them to the LLM prompt at generation time only — the stored ``prompt``
    field stays clean and ``previous_attempt`` is saved in metadata instead.
    """
    rerun_key = (dataset_id, chart_id, task_id, _build_config_key(model_info, benchmark_config))
    try:
        dm = datasets.get_manager(dataset_id)
    except DatasetNotFoundError:
        with _pending_reruns_lock:
            _pending_reruns.discard(rerun_key)
        return

    task_data = result_manager._load_task_results_file(dataset_id, chart_id, task_id)
    old_entry = _find_entry_by_config_key(task_data, model_info, benchmark_config)
    old_task_result = None
    if old_entry:
        rd = dict(old_entry.get("result", {}))
        _merge_root_into_result(task_data, rd)
        md = dict(rd.get("metadata", {}))
        old_rasters = old_entry.get("rasters", {})
        vlm_evals = old_entry.get("vlm_evaluations", [])
        if old_rasters:
            md["annotation_rasters"] = old_rasters
        if vlm_evals:
            md["vlm_evaluations"] = vlm_evals
        rd["metadata"] = md
        old_task_result = TaskResultData.from_dict(rd)

    error_context = None
    if feed_previous_error and old_entry:
        old_result = old_entry.get("result", {})
        old_output = old_result.get("model_output", "")
        old_eval = old_result.get("evaluation", {})
        old_meta = old_result.get("metadata", {})
        error_text = old_eval.get("error", "") or old_meta.get("error", "")
        render_error = old_meta.get("output_render_error", "")
        if render_error and not error_text:
            error_text = render_error
        elif render_error:
            error_text = f"{error_text}\nRender error: {render_error}"

        if old_output and error_text:
            error_context = {"model_output": old_output, "error": error_text}

    try:
        chart_dir_path = Path(chart_dir)
        chart_description_levels = benchmark_config.get("chart_description_levels")
        input_types = benchmark_config.get("input_types") or ["vegalite"]
        output_type = benchmark_config.get("output_type") or "d3"
        prompt_level = benchmark_config.get("prompt_level") or "Execution"

        runner = LLMRunner.from_config(runner_config)
        executor_config = TaskExecutorConfig(
            input_types=input_types if input_types else None,
            output_type=output_type,
            save_detailed=True,
            system_prompt=None,
            prompt_level=prompt_level,
            chart_description_levels=chart_description_levels,
            error_context=error_context,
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

        result_manager.save_task_result_direct(
            dataset_id, chart_id, model_info, benchmark_config, new_task_result,
        )
    finally:
        with _pending_reruns_lock:
            _pending_reruns.discard(rerun_key)


@router.post("/benchmark/tasks/{dataset_id}/{chart_id}/{task_id}/rerun")
async def rerun_single_task(
    dataset_id: str,
    chart_id: str,
    task_id: str,
    background_tasks: BackgroundTasks,
    body: RerunTaskRequest,
):
    """Rerun a task identified by model_info/benchmark_config."""
    task_data = result_manager._load_task_results_file(dataset_id, chart_id, task_id)
    entry = _find_entry_by_config_key(task_data, body.model_info, body.benchmark_config)
    if entry is None:
        raise HTTPException(status_code=404, detail="Task entry not found for the given model/config")

    try:
        dm = _get_dataset_manager(dataset_id)
    except HTTPException:
        raise
    try:
        dm.get_task(chart_id, task_id)
    except TaskNotFoundError:
        raise HTTPException(status_code=404, detail=f"Task not found: {chart_id}/{task_id}")
    try:
        chart_info = dm.get_chart(chart_id)
    except ChartNotFoundError:
        raise HTTPException(status_code=404, detail=f"Chart not found: {chart_id}")

    runner_config = _runner_config_from_model_info(body.model_info, body.api_key)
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
    task_info = dm.get_task(chart_id, task_id)
    rerun_key = (dataset_id, chart_id, task_id, _build_config_key(body.model_info, body.benchmark_config))

    with _pending_reruns_lock:
        if rerun_key in _pending_reruns:
            raise HTTPException(
                status_code=409,
                detail="A rerun for this task is already in progress.",
            )
        _pending_reruns.add(rerun_key)

    background_tasks.add_task(
        _execute_rerun_sync,
        dataset_id,
        chart_id,
        task_id,
        body.model_info,
        body.benchmark_config,
        runner_config,
        chart_dir_str,
        chart_descriptions,
        task_info.raw_config,
    )
    return Response(
        status_code=202,
        content=json.dumps({"status": "accepted", "message": "Rerun started in background"}),
        media_type="application/json",
    )


@router.post("/benchmark/tasks/{dataset_id}/{chart_id}/{task_id}/rerun-with-error-feed")
async def rerun_single_task_with_error_feed(
    dataset_id: str,
    chart_id: str,
    task_id: str,
    background_tasks: BackgroundTasks,
    body: RerunTaskRequest,
):
    """Rerun a task, feeding the previous model output and error back into the prompt."""
    task_data = result_manager._load_task_results_file(dataset_id, chart_id, task_id)
    entry = _find_entry_by_config_key(task_data, body.model_info, body.benchmark_config)
    if entry is None:
        raise HTTPException(status_code=404, detail="Task entry not found for the given model/config")

    try:
        dm = _get_dataset_manager(dataset_id)
    except HTTPException:
        raise
    try:
        dm.get_task(chart_id, task_id)
    except TaskNotFoundError:
        raise HTTPException(status_code=404, detail=f"Task not found: {chart_id}/{task_id}")
    try:
        chart_info = dm.get_chart(chart_id)
    except ChartNotFoundError:
        raise HTTPException(status_code=404, detail=f"Chart not found: {chart_id}")

    runner_config = _runner_config_from_model_info(body.model_info, body.api_key)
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
    task_info = dm.get_task(chart_id, task_id)
    rerun_key = (dataset_id, chart_id, task_id, _build_config_key(body.model_info, body.benchmark_config))

    with _pending_reruns_lock:
        if rerun_key in _pending_reruns:
            raise HTTPException(
                status_code=409,
                detail="A rerun for this task is already in progress.",
            )
        _pending_reruns.add(rerun_key)

    background_tasks.add_task(
        _execute_rerun_sync,
        dataset_id,
        chart_id,
        task_id,
        body.model_info,
        body.benchmark_config,
        runner_config,
        chart_dir_str,
        chart_descriptions,
        task_info.raw_config,
        True,
    )
    return Response(
        status_code=202,
        content=json.dumps({"status": "accepted", "message": "Rerun with error feed started in background"}),
        media_type="application/json",
    )


@router.post("/benchmark/revisit-study")
async def post_revisit_study(request: RevisitStudyRequest):
    if not request.selections:
        raise HTTPException(status_code=400, detail="No selections provided")

    entries: list[RevisitTaskEntry] = []
    for sel in request.selections:
        model_name = sel.model_info.get("model_name", "unknown")
        cfg_key = _build_config_key(sel.model_info, sel.benchmark_config)
        cfg_hash = hashlib.sha256(repr(cfg_key).encode()).hexdigest()[:8]
        group_prefix = f"{model_name}_{cfg_hash}"
        for task_ref in sel.tasks:
            ds_id = task_ref["dataset_id"]
            chart_id = task_ref["chart_id"]
            task_id = task_ref["task_id"]

            task_data = result_manager._load_task_results_file(ds_id, chart_id, task_id)
            entry = _find_entry_by_config_key(task_data, sel.model_info, sel.benchmark_config)
            if entry is None:
                continue
            rd = dict(entry.get("result", {}))
            _merge_root_into_result(task_data, rd)
            md = dict(rd.get("metadata", {}))
            rasters = entry.get("rasters", {})
            if rasters:
                md["annotation_rasters"] = rasters
            rd["metadata"] = md
            task_result = TaskResultData.from_dict(rd)
            entries.append(RevisitTaskEntry(
                group_prefix=group_prefix,
                dataset_id=ds_id,
                chart_id=chart_id,
                task_id=task_id,
                task_result=task_result,
                result_manager=result_manager,
                model_info=sel.model_info,
                benchmark_config=sel.benchmark_config,
            ))

    if not entries:
        raise HTTPException(status_code=400, detail="No valid task entries found")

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
        zip_bytes = export_revisit_study(entries, metadata, chunk_size=chunk_size)
    except RevisitExportError as e:
        detail: Any = {"message": str(e)}
        if e.missing_rasters:
            detail["missing"] = e.missing_rasters
        raise HTTPException(status_code=400, detail=detail)

    return Response(
        content=zip_bytes,
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="{request.study_name}.zip"',
        },
    )


# =============================================================================
# Revisit Import
# =============================================================================

_QUESTION_TEXT_TO_KEYWORD: dict[str, str] = {
    q["question"]: q["keyword"].lower().replace(" ", "_")
    for q in SCORING_RUBRICS["annotation"]
}


@router.post("/benchmark/revisit-import")
async def import_revisit_results(file: UploadFile):
    """Import manual evaluations from a Revisit study results JSON file."""
    try:
        raw = await file.read()
        participants = json.loads(raw)
    except (json.JSONDecodeError, UnicodeDecodeError) as e:
        raise HTTPException(status_code=400, detail=f"Invalid JSON file: {e}")

    if not isinstance(participants, list):
        raise HTTPException(status_code=400, detail="Expected a JSON array of participant objects")

    imported = 0
    updated = 0
    skipped = 0
    errors: list[str] = []

    for participant in participants:
        participant_id = participant.get("participantId")
        if not participant_id:
            errors.append("Participant entry missing participantId")
            continue

        answers = participant.get("answers", {})
        for identifier, answer_entry in answers.items():
            params = answer_entry.get("parameters")
            if not params:
                skipped += 1
                continue
            meta = params.get("meta")
            if not meta:
                skipped += 1
                continue
            answer = answer_entry.get("answer")
            if not answer or not isinstance(answer, dict):
                skipped += 1
                continue
            ratings = answer.get("ratings")
            if not ratings:
                skipped += 1
                continue

            dataset_id = meta.get("datasetId")
            chart_id = meta.get("chartId")
            task_id = meta.get("taskId")
            model_info = meta.get("modelInfo")
            benchmark_config = meta.get("benchmarkConfig")

            if not all([dataset_id, chart_id, task_id, model_info, benchmark_config]):
                errors.append(f"{identifier}: incomplete meta fields")
                continue

            responses = []
            for question_text, score_str in ratings.items():
                question_id = _QUESTION_TEXT_TO_KEYWORD.get(question_text)
                if question_id is None:
                    continue
                try:
                    value = int(score_str)
                except (TypeError, ValueError):
                    value = 0
                responses.append({
                    "question_id": question_id,
                    "value": value,
                    "timestamp": None,
                })

            if not responses:
                errors.append(f"{identifier}: no valid rating responses")
                continue

            end_time = answer_entry.get("endTime")
            submitted_at = (
                datetime.fromtimestamp(end_time / 1000).isoformat()
                if end_time
                else datetime.now().isoformat()
            )

            manual_evaluation = {
                "evaluation_method": "manual",
                "manual_evaluation_required": False,
                "manual_evaluation_results": {
                    "responses": responses,
                    "submitted_at": submitted_at,
                    "evaluator_id": None,
                    "notes": answer.get("feedback"),
                },
            }

            task_data = result_manager._load_task_results_file(dataset_id, chart_id, task_id)
            entry = _find_entry_by_config_key(task_data, model_info, benchmark_config)
            if entry is None:
                errors.append(f"{identifier}: task entry not found in results")
                continue

            existing_evals = entry.get("result", {}).get("manual_evaluations") or {}
            is_update = participant_id in existing_evals

            saved = result_manager.save_manual_evaluation_direct(
                dataset_id, chart_id, task_id,
                model_info, benchmark_config,
                participant_id, manual_evaluation,
            )
            if saved is None:
                errors.append(f"{identifier}: failed to save")
                continue

            if is_update:
                updated += 1
            else:
                imported += 1

    return {
        "status": "success",
        "imported": imported,
        "updated": updated,
        "skipped": skipped,
        "errors": errors,
    }


# =============================================================================
# VLM Judge API
# =============================================================================

def _build_vlm_config_dict(vlm_config: LLMConfig, api_key: Optional[str] = None) -> dict:
    return {
        "type": vlm_config.provider,
        "model_name": vlm_config.model_name,
        "api_key": api_key or vlm_config.api_key,
        "base_url": vlm_config.base_url or None,
        "supports_vision": vlm_config.supports_vision,
        "temperature": vlm_config.temperature,
        "max_tokens": vlm_config.max_tokens,
    }


def _load_task_result_for_judge(
    dataset_id: str, chart_id: str, task_id: str,
    model_info: Dict[str, Any], benchmark_config: Dict[str, Any],
) -> tuple[dict, TaskResultData]:
    """Load a task result entry and convert to TaskResultData for VLM judge."""
    task_data = result_manager._load_task_results_file(dataset_id, chart_id, task_id)
    entry = _find_entry_by_config_key(task_data, model_info, benchmark_config)
    if entry is None:
        raise HTTPException(status_code=404, detail="Task entry not found for the given model/config")
    result_dict = dict(entry.get("result", {}))
    _merge_root_into_result(task_data, result_dict)
    md = dict(result_dict.get("metadata", {}))
    rasters = entry.get("rasters", {})
    vlm_evals = entry.get("vlm_evaluations", [])
    if rasters:
        md["annotation_rasters"] = rasters
    if vlm_evals:
        md["vlm_evaluations"] = vlm_evals
    result_dict["metadata"] = md
    task = TaskResultData.from_dict(result_dict)
    return entry, task


@router.post("/benchmark/tasks/{dataset_id}/{chart_id}/{task_id}/vlm-judge")
async def run_vlm_judge_for_task(
    dataset_id: str,
    chart_id: str,
    task_id: str,
    request: VLMJudgeTaskRequest,
):
    """Run VLM judge on a single task identified by model_info/benchmark_config."""
    _, task = _load_task_result_for_judge(dataset_id, chart_id, task_id, request.model_info, request.benchmark_config)

    api_key = _resolve_api_key(request.vlm_config.model_dump())
    vlm_config = _build_vlm_config_dict(request.vlm_config, api_key)
    judge = VLMJudge(vlm_config)

    task_dir = result_manager.get_task_dir(dataset_id, chart_id, task_id)
    task_data_for_judge = {
        "task_id": task_id,
        "chart_id": chart_id,
        "task_type": task.task_type,
        "prompt": task.prompt,
        "model_output": task.model_output,
        "expected_answers": task.expected_answers,
        "expected_annotations": task.expected_annotations,
        "annotation_rasters": task.metadata.get("annotation_rasters"),
    }

    try:
        judge_result = judge.judge_task(task_data_for_judge, task_dir=str(task_dir))
    except Exception as e:
        judge_result = {
            "scores": {},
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
        "explanation": judge_result.get("explanation", ""),
        "issues": judge_result.get("issues", []),
    }

    result_manager.append_vlm_eval_to_task(
        dataset_id, chart_id, task_id,
        request.model_info, request.benchmark_config,
        vlm_eval,
    )

    return vlm_eval


@router.post("/benchmark/vlm-judge/batch")
async def run_vlm_judge_batch(request: VLMJudgeBatchRequest):
    """Run VLM judge on a batch of tasks, streaming progress via SSE."""
    model_info = request.model_info
    benchmark_config = request.benchmark_config

    async def generate_events():
        try:
            api_key = _resolve_api_key(request.vlm_config.model_dump())
            vlm_config = _build_vlm_config_dict(request.vlm_config, api_key)
            judge = VLMJudge(vlm_config)

            all_tasks = request.tasks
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

            for idx, task_ref in enumerate(all_tasks):
                ds_id = task_ref["dataset_id"]
                chart_id = task_ref["chart_id"]
                task_id = task_ref["task_id"]

                existing_evals = result_manager.get_vlm_evaluations_for_task(
                    ds_id, chart_id, task_id,
                    model_info, benchmark_config,
                )
                matching = next(
                    (e for e in existing_evals
                     if (e.get("judge_model") or {}).get("model_name") == judge_model_name),
                    None,
                )

                if matching:
                    result = {
                        "task_id": task_id,
                        "chart_id": chart_id,
                        "dataset_id": ds_id,
                        "scores": matching.get("scores", {}),
                        "explanation": matching.get("explanation", ""),
                        "issues": matching.get("issues", []),
                        "reused": True,
                    }
                    task_scores.append(result)

                    yield {
                        "event": "vlm_judge_task_complete",
                        "data": json.dumps({
                            "status": "judged",
                            "chart_id": chart_id,
                            "task_id": task_id,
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
                        "task_id": task_id,
                        "progress": idx / total if total > 0 else 0,
                    }),
                }
                await asyncio.sleep(0.05)

                try:
                    _, task = _load_task_result_for_judge(ds_id, chart_id, task_id, model_info, benchmark_config)
                except HTTPException:
                    task_scores.append({
                        "task_id": task_id, "chart_id": chart_id, "dataset_id": ds_id,
                        "scores": {}, "explanation": "Task entry not found", "issues": ["not_found"],
                    })
                    continue

                task_dir = result_manager.get_task_dir(ds_id, chart_id, task_id)
                task_data = {
                    "task_id": task_id,
                    "chart_id": chart_id,
                    "task_type": task.task_type,
                    "prompt": task.prompt,
                    "model_output": task.model_output,
                    "expected_answers": task.expected_answers,
                    "expected_annotations": task.expected_annotations,
                    "annotation_rasters": task.metadata.get("annotation_rasters"),
                }

                try:
                    result = judge.judge_task(task_data, task_dir=str(task_dir))
                except Exception as e:
                    result = {
                        "task_id": task_id,
                        "chart_id": chart_id,
                        "dataset_id": ds_id,
                        "scores": {},
                        "explanation": f"VLM judge error: {e}",
                        "issues": [str(e)],
                    }

                vlm_eval = {
                    "judge_model": {
                        "provider": request.vlm_config.provider,
                        "model_name": request.vlm_config.model_name,
                        "timestamp": datetime.now().isoformat(),
                    },
                    "scores": result.get("scores", {}),
                    "explanation": result.get("explanation", ""),
                    "issues": result.get("issues", []),
                }
                result_manager.append_vlm_eval_to_task(
                    ds_id, chart_id, task_id,
                    model_info, benchmark_config,
                    vlm_eval,
                )

                task_scores.append(result)

                yield {
                    "event": "vlm_judge_task_complete",
                    "data": json.dumps({
                        "status": "judged",
                        "chart_id": chart_id,
                        "task_id": task_id,
                        "result": result,
                        "progress": (idx + 1) / total if total > 0 else 1,
                    }),
                }
                await asyncio.sleep(0.05)

            yield {
                "event": "vlm_judge_complete",
                "data": json.dumps({
                    "status": "complete",
                    "tasks": task_scores,
                    "summary": {"total_tasks": total},
                }),
            }

        except Exception as e:
            traceback.print_exc()
            yield {
                "event": "vlm_judge_error",
                "data": json.dumps({"status": "error", "message": str(e)}),
            }

    return EventSourceResponse(generate_events())


# =============================================================================
# Analysis API
# =============================================================================

@router.get("/analysis/results")
async def get_analysis_results():
    """Get all task results by scanning task result files directly."""
    raw_entries = result_manager.get_all_task_results()
    config_timestamps = result_manager.get_config_timestamps()
    all_results: List[Dict[str, Any]] = []

    for raw in raw_entries:
        result_dict = raw["result"]
        model_info = raw["model_info"]
        benchmark_config = raw["benchmark_config"]

        task = TaskResultData.from_dict(result_dict)
        effective_rubric_scores, score_source = task.get_effective_rubric_scores()

        cfg_key = _build_config_key(model_info, benchmark_config)
        timestamp = config_timestamps.get(cfg_key, "")

        all_results.append({
            "model_name": model_info.get("model_name", "Unknown"),
            "model_type": model_info.get("model_type", "unknown"),
            "model_info": model_info,
            "benchmark_config": benchmark_config,
            "prompt_level": benchmark_config.get("prompt_level"),
            "chart_description_levels": benchmark_config.get("chart_description_levels"),
            "dataset_id": raw["dataset_id"],
            "chart_id": raw["chart_id"],
            "task_id": raw["task_id"],
            "task_type": task.task_type,
            "inputs_used": task.metadata.get("inputs_used", []),
            "output_type": task.metadata.get("output_type"),
            "output_render_error": task.metadata.get("output_render_error"),
            "input_render_errors": task.metadata.get("input_render_errors") or {},
            "effective_rubric_scores": effective_rubric_scores,
            "score_source": score_source,
            "evaluation": task.evaluation,
            "manual_evaluations": task.manual_evaluations or {},
            "vlm_evaluations": task.metadata.get("vlm_evaluations", []),
            "status": "error" if task.evaluation.get("error") else "completed",
            "timestamp": timestamp,
            "run_id": raw.get("run_id"),
        })

    return {"results": all_results, "total": len(all_results)}


# =============================================================================
# Scoring Rubrics API
# =============================================================================

@router.get("/scoring-rubrics")
async def get_scoring_rubrics():
    return SCORING_RUBRICS


# =============================================================================
# Config API (dynamically discovered from datasets, cached)
# =============================================================================

_config_cache: Dict[str, Any] | None = None


def _build_config() -> Dict[str, Any]:
    all_formats: set[str] = set()
    all_prompt_levels: set[str] = set()
    description_levels: dict[str, int | None] = {}

    for ds_info in datasets.list_datasets():
        dm = ds_info.manager
        for chart in dm.list_charts():
            all_formats.update(chart.available_formats)
            for desc in chart.chart_descriptions:
                lvl = desc.get("level")
                if not lvl:
                    continue
                order = desc.get("order")
                if lvl not in description_levels or (
                    order is not None and description_levels[lvl] is None
                ):
                    description_levels[lvl] = order
        for _cid, task in dm.get_all_tasks():
            for p in task.prompts or []:
                lvl = p.get("level")
                if lvl:
                    all_prompt_levels.add(lvl)

    next_order = max((o for o in description_levels.values() if o is not None), default=-1) + 1
    for lvl in description_levels:
        if description_levels[lvl] is None:
            description_levels[lvl] = next_order
            next_order += 1

    sorted_desc_levels = sorted(description_levels.items(), key=lambda x: x[1])

    return {
        "input_types": sorted(all_formats),
        "format_metadata": {
            fmt: FORMAT_METADATA.get(fmt, {"label": fmt, "code_language": None})
            for fmt in sorted(all_formats)
        },
        "prompt_levels": sorted(all_prompt_levels),
        "description_levels": [
            {"level": lvl, "order": order} for lvl, order in sorted_desc_levels
        ],
    }


@router.get("/config")
async def get_config():
    global _config_cache
    if _config_cache is None:
        _config_cache = _build_config()
    return _config_cache


def _format_task_results_from_chart_result(
    chart_result_data: Dict[str, Any],
    dataset_id: str | None = None,
) -> List[Dict[str, Any]]:
    chart_id = chart_result_data.get("chart_id", "")
    task_results = []
    questions_by_task: Dict[str, List[Dict[str, Any]]] = {}
    for task_data in chart_result_data.get("task_results", []):
        raw = dict(task_data)
        row_mi = dict(raw.pop("model_info", {}) or {})
        row_bc = dict(raw.pop("benchmark_config", {}) or {})
        task = TaskResultData.from_dict(raw)
        effective_rubric_scores, score_source = task.get_effective_rubric_scores()

        if task.task_id not in questions_by_task and dataset_id:
            stored_task_data = result_manager._load_task_results_file(dataset_id, chart_id, task.task_id)
            questions_by_task[task.task_id] = _get_manual_evaluation_questions(stored_task_data)

        task_results.append({
            "chart_id": chart_id,
            "task_id": task.task_id,
            "task_type": task.task_type,
            "dataset_id": dataset_id,
            "model_info": row_mi,
            "benchmark_config": row_bc,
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
            "annotation_rasters": task.metadata.get("annotation_rasters"),
            "output_render_error": task.metadata.get("output_render_error"),
            "input_render_errors": task.metadata.get("input_render_errors"),
            "manual_evaluations": task.manual_evaluations or {},
            "manual_evaluation_questions": questions_by_task.get(task.task_id, []),
            "effective_rubric_scores": effective_rubric_scores,
            "score_source": score_source,
            "reused": task.metadata.get("reused", False),
            "vlm_evaluations": task.metadata.get("vlm_evaluations", []),
        })
    return task_results


def _get_manual_evaluation_questions(task_data: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Get manual evaluation questions from root of task_data."""
    return task_data.get("manual_evaluation_questions", [])


def _format_entries_from_task_data(
    task_data: Dict[str, Any],
    dataset_id: str | None = None,
) -> List[Dict[str, Any]]:
    """Format task result entries directly from a results.json file structure.

    Unlike _format_task_results_from_chart_result (which works with run-level
    ChartResult data), this reads the raw per-task results.json format where
    each entry wraps model_info, benchmark_config, result, rasters, and vlm_evaluations.
    """
    chart_id = task_data.get("chart_id", "")
    results: List[Dict[str, Any]] = []

    manual_questions: List[Dict[str, Any]] | None = None

    for entry in task_data.get("task_results", []):
        result_dict = dict(entry.get("result", {}))
        _merge_root_into_result(task_data, result_dict)

        rasters = entry.get("rasters", {})
        vlm_evals = entry.get("vlm_evaluations", [])
        md = dict(result_dict.get("metadata", {}))
        if rasters:
            md["annotation_rasters"] = rasters
        if vlm_evals:
            md["vlm_evaluations"] = vlm_evals
        result_dict["metadata"] = md

        task = TaskResultData.from_dict(result_dict)
        effective_rubric_scores, score_source = task.get_effective_rubric_scores()

        if manual_questions is None:
            manual_questions = _get_manual_evaluation_questions(task_data)

        model_info = entry.get("model_info", {})
        benchmark_config = entry.get("benchmark_config", {})

        row: Dict[str, Any] = {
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
            "annotation_rasters": task.metadata.get("annotation_rasters"),
            "output_render_error": task.metadata.get("output_render_error"),
            "input_render_errors": task.metadata.get("input_render_errors"),
            "manual_evaluations": task.manual_evaluations or {},
            "manual_evaluation_questions": manual_questions,
            "effective_rubric_scores": effective_rubric_scores,
            "score_source": score_source,
            "reused": task.metadata.get("reused", False),
            "vlm_evaluations": task.metadata.get("vlm_evaluations", []),
        }
        run_id_opt = entry.get("run_id") or task.metadata.get("run_id")
        if run_id_opt:
            row["run_id"] = run_id_opt
        results.append(row)
    return results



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


class VlmJudgeErrorKey(BaseModel):
    dataset_id: str
    chart_id: str
    task_id: str
    entry_index: int
    vlm_eval_index: int


class RemoveVlmJudgeErrorsRequest(BaseModel):
    entries: List[VlmJudgeErrorKey]


@router.get("/errors/vlm-judge")
async def list_vlm_judge_errors():
    """Return all VLM judge evaluation entries that contain errors."""
    return {"errors": result_manager.find_vlm_judge_errors()}


@router.post("/errors/vlm-judge/remove")
async def remove_vlm_judge_errors(request: RemoveVlmJudgeErrorsRequest):
    """Remove specific VLM judge evaluation entries.

    Entries are processed in reverse vlm_eval_index order per task result entry
    to keep indices stable.
    """
    grouped: Dict[tuple, list[int]] = {}
    for e in request.entries:
        key = (e.dataset_id, e.chart_id, e.task_id, e.entry_index)
        grouped.setdefault(key, []).append(e.vlm_eval_index)

    removed = 0
    failed = 0
    for (ds, chart, task, entry_idx), vlm_indices in grouped.items():
        for vi in sorted(vlm_indices, reverse=True):
            if result_manager.remove_vlm_judge_error(ds, chart, task, entry_idx, vi):
                removed += 1
            else:
                failed += 1

    return {"removed": removed, "failed": failed}


@router.get("/providers")
async def get_providers():
    return {"providers": ProviderRegistry.list_providers()}


def _dynamic_model_class(provider_id: str) -> type:
    meta = next(
        (p for p in ProviderRegistry.list_providers() if p["id"] == provider_id),
        None,
    )
    if meta is None or not meta.get("dynamic_models"):
        raise HTTPException(
            status_code=400,
            detail="Provider does not support a live model catalog",
        )
    try:
        return ModelFactory.get(provider_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def _gateway_credentials(provider_id: str, api_key: Optional[str], base_url: Optional[str]) -> tuple[Optional[str], Optional[str]]:
    resolved = _resolve_api_key({
        "provider": provider_id,
        "api_key": api_key,
        "base_url": base_url,
    })
    return resolved, base_url


@router.post("/providers/{provider_id}/models")
async def list_provider_models(provider_id: str, request: ProviderModelsRequest):
    model_class = _dynamic_model_class(provider_id)
    api_key, base_url = _gateway_credentials(provider_id, request.api_key, request.base_url)
    try:
        models = model_class.list_models(api_key, base_url)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    try:
        raster_models = model_class.list_raster_models(api_key, base_url)
    except Exception as exc:
        logger.warning("Raster model list failed for %s: %s", provider_id, exc)
        raster_models = []
    return {"models": models, "raster_generation_models": raster_models}


@router.post("/providers/{provider_id}/raster-pricing")
async def provider_raster_pricing(provider_id: str, request: RasterPricingRequest):
    model_class = _dynamic_model_class(provider_id)
    api_key, base_url = _gateway_credentials(provider_id, request.api_key, request.base_url)
    try:
        pricing = model_class.raster_model_pricing(request.model, api_key, base_url)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return {"pricing": pricing}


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

    result = await renderer.render(code=code, width=width, height=height, base_dir=chart_info.chart_dir)

    if not result.success:
        raise HTTPException(status_code=400, detail=result.error or "Rendering failed")

    return Response(
        content=result.raster_data,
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

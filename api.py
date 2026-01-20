#!/usr/bin/env -S uv run --script
"""
ChartBench API Server
FastAPI backend for the annotation benchmark visualization webapp.
"""

import asyncio
import json
import os
import traceback
from datetime import datetime
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel
from sse_starlette.sse import EventSourceResponse

# Import ChartBench components
from chartbench.evaluators import EvaluatorFactory
from chartbench.runners import RunnerFactory
from chartbench.dataset_manager import (
    DatasetManager,
    ChartNotFoundError,
)
from chartbench.result_manager import (
    ResultManager,
    BenchmarkRun,
    ChartResult,
    TaskResult as TaskResultData,
    RunNotFoundError,
)
from chartbench.task_executor import TaskExecutor, TaskExecutorConfig
from chartbench.evaluators.annotation.diff_processor import sanitize_for_json
import chartbench.runners.adapters.ollama  # noqa: F401
import chartbench.runners.adapters.openai  # noqa: F401
from chartbench.renderers import RendererFactory, RendererError

app = FastAPI(
    title="ChartBench API",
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

# Initialize managers
dataset = DatasetManager()
result_manager = ResultManager()


# Pydantic models for API responses
class ChartInfoResponse(BaseModel):
    chart_id: str
    chart_type: str
    description: str
    chart_dir: str
    available_formats: List[str]
    metadata: Dict[str, Any]


class TaskInfoResponse(BaseModel):
    task_id: str
    task_type: str
    difficulty: str
    description: str
    prompt: str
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
    temperature: float = 0.1
    max_tokens: int = 2048
    timeout: int = 600  # Default 10 minutes for slow models


class BenchmarkRequest(BaseModel):
    llm_config: LLMConfig
    chart_ids: Optional[List[str]] = None
    task_ids: Optional[List[str]] = None
    input_types: List[str] = ["vegalite"]


class ProcessingStep(BaseModel):
    """A single step in the annotation processing pipeline."""
    name: str
    description: str
    status: str  # "success", "warning", "error"
    data: Dict[str, Any] = {}
    images: Dict[str, str] = {}  # Base64 encoded images
    duration_ms: Optional[float] = None


class TaskResult(BaseModel):
    task_id: str
    task_type: str
    chart_id: str
    prompt: str
    model_output: str
    evaluation: Dict[str, Any]
    inputs_used: List[str]
    status: str  # "pending", "running", "completed", "error"
    error: Optional[str] = None
    processing_steps: Optional[List[ProcessingStep]] = None


# API Endpoints

@app.get("/")
async def root():
    """API root endpoint."""
    return {"message": "ChartBench API", "version": "1.0.0"}


@app.get("/charts", response_model=List[ChartInfoResponse])
async def get_charts():
    """Get all available charts."""
    charts = dataset.list_charts()
    return [
        ChartInfoResponse(
            chart_id=c.chart_id,
            chart_type=c.chart_type,
            description=c.description,
            chart_dir=str(c.chart_dir),
            available_formats=c.available_formats,
            metadata=c.metadata,
        )
        for c in charts
    ]


@app.get("/charts/{chart_id}")
async def get_chart(chart_id: str):
    """Get a specific chart's details."""
    try:
        chart_info = dataset.get_chart(chart_id)
    except ChartNotFoundError:
        raise HTTPException(status_code=404, detail=f"Chart {chart_id} not found")
    
    # Get available formats and their content
    formats = {}
    chart_inputs = dataset.get_chart_inputs(chart_id)
    
    for format_type, file_path in chart_inputs.items():
        if format_type == "raster":
            formats[format_type] = {
                "type": "image",
                "path": str(file_path),
                "url": f"/charts/{chart_id}/file/{file_path.name}",
            }
        else:
            try:
                content = dataset.get_chart_file_content(chart_id, format_type)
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


@app.get("/charts/{chart_id}/file/{filename:path}")
async def get_chart_file(chart_id: str, filename: str):
    """Serve a chart file (image, svg, etc.)."""
    try:
        file_path = dataset.get_chart_file_path(chart_id, filename)
    except ChartNotFoundError:
        raise HTTPException(status_code=404, detail="File not found")
    
    return FileResponse(file_path)


@app.get("/charts/{chart_id}/tasks", response_model=List[TaskInfoResponse])
async def get_chart_tasks(chart_id: str):
    """Get all tasks for a specific chart."""
    tasks = dataset.list_tasks(chart_id)
    return [
        TaskInfoResponse(
            task_id=t.task_id,
            task_type=t.task_type,
            difficulty=t.difficulty,
            description=t.description,
            prompt=t.prompt,
            evaluation_method=t.evaluation_method,
            points=t.points,
            output_format=t.output_format,
            expected_annotations=t.expected_annotations,
            expected_answers=t.expected_answers,
        )
        for t in tasks
    ]


@app.get("/tasks")
async def get_all_tasks():
    """Get all tasks across all charts."""
    all_tasks = dataset.get_all_tasks()
    return [
        {
            "chart_id": chart_id,
            "task_id": task.task_id,
            "task_type": task.task_type,
            "difficulty": task.difficulty,
            "description": task.description,
            "prompt": task.prompt,
            "evaluation_method": task.evaluation_method,
            "points": task.points,
            "output_format": task.output_format,
            "expected_annotations": task.expected_annotations,
            "expected_answers": task.expected_answers,
        }
        for chart_id, task in all_tasks
    ]


@app.post("/benchmark/run")
async def run_benchmark(request: BenchmarkRequest):
    """Run benchmark with SSE progress updates."""
    
    async def generate_events():
        start_time = datetime.now()
        
        try:
            # Create runner config
            runner_config = {
                "type": request.llm_config.provider,
                "model_name": request.llm_config.model_name,
                "supports_vision": request.llm_config.supports_vision,
                "temperature": request.llm_config.temperature,
                "max_tokens": request.llm_config.max_tokens,
                "timeout": request.llm_config.timeout,
            }
            
            # Use provided API key or fall back to environment variable
            api_key = request.llm_config.api_key or os.environ.get("OPENAI_API_KEY", "")
            if api_key:
                runner_config["api_key"] = api_key
            if request.llm_config.base_url:
                runner_config["base_url"] = request.llm_config.base_url
            
            # Send initialization event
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
            
            # Discover charts and tasks using DatasetManager
            charts = dataset.list_charts()
            if request.chart_ids:
                charts = [c for c in charts if c.chart_id in request.chart_ids]
            
            total_tasks = 0
            tasks_by_chart: Dict[str, Any] = {}
            charts_info: Dict[str, Any] = {}
            
            for chart in charts:
                chart_tasks = dataset.list_tasks(chart.chart_id)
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
            
            # Create TaskExecutor
            executor_config = TaskExecutorConfig(
                input_types=request.input_types if request.input_types else None,
                allow_partial_credit=True,
                save_detailed=False,  # Don't save full task config in API responses
                system_prompt=None,
            )
            task_executor = TaskExecutor(dataset, executor_config)
            
            # Run benchmark and collect results
            completed = 0
            chart_results: List[ChartResult] = []
            flat_results: List[Dict[str, Any]] = []  # For SSE compatibility
            
            for chart_id, tasks in tasks_by_chart.items():
                chart_info = charts_info[chart_id]
                task_results: List[TaskResultData] = []
                
                for task in tasks:
                    task_id = task.task_id
                    task_type = task.task_type
                    
                    yield {
                        "event": "task_start",
                        "data": json.dumps({
                            "status": "running",
                            "chart_id": chart_id,
                            "task_id": task_id,
                            "task_type": task_type,
                            "prompt": task.prompt,
                            "progress": completed / total_tasks if total_tasks > 0 else 0,
                        }),
                    }
                    await asyncio.sleep(0.1)
                    
                    # Run task using TaskExecutor
                    exec_result = task_executor.run_task(runner, task.raw_config, chart_id)
                    task_result = exec_result.task_result
                    task_results.append(task_result)
                    
                    # Extract data for SSE events
                    evaluation = task_result.evaluation
                    has_error = "error" in evaluation
                    processing_steps = exec_result.processing_steps
                    inputs_used = task_result.metadata.get("chart_inputs_used", {}).get("inputs_used", [])
                    
                    if not has_error:
                        # Send output event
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
                        
                        # Create flat result for SSE compatibility
                        result = sanitize_for_json({
                            "chart_id": chart_id,
                            "task_id": task_id,
                            "task_type": task_type,
                            "prompt": task.prompt,
                            "model_output": task_result.model_output,
                            "evaluation": evaluation,
                            "inputs_used": inputs_used,
                            "status": "completed",
                            "duration_seconds": task_result.duration_seconds,
                            "processing_steps": processing_steps,
                        })
                        flat_results.append(result)
                        
                        yield {
                            "event": "task_complete",
                            "data": json.dumps({
                                "status": "completed",
                                "chart_id": chart_id,
                                "task_id": task_id,
                                "result": result,
                                "progress": (completed + 1) / total_tasks if total_tasks > 0 else 1,
                            }),
                        }
                    else:
                        # Error case
                        error_msg = evaluation.get("error", "Unknown error")
                        result = {
                            "chart_id": chart_id,
                            "task_id": task_id,
                            "task_type": task_type,
                            "prompt": task.prompt,
                            "model_output": task_result.model_output,
                            "evaluation": evaluation,
                            "inputs_used": inputs_used,
                            "status": "error",
                            "error": error_msg,
                            "duration_seconds": task_result.duration_seconds,
                        }
                        flat_results.append(result)
                        
                        yield {
                            "event": "task_error",
                            "data": json.dumps({
                                "status": "error",
                                "chart_id": chart_id,
                                "task_id": task_id,
                                "error": error_msg,
                                "progress": (completed + 1) / total_tasks if total_tasks > 0 else 1,
                            }),
                        }
                    
                    completed += 1
                    await asyncio.sleep(0.1)
                
                # Create ChartResult
                chart_results.append(ChartResult(
                    chart_id=chart_id,
                    chart_type=chart_info.chart_type,
                    task_results=task_results,
                    chart_metadata=chart_info.to_dict(),
                ))
            
            # Record end time
            end_time = datetime.now()
            
            # Build benchmark config
            benchmark_config = {
                "input_types": request.input_types,
                "chart_ids": request.chart_ids,
                "task_ids": request.task_ids,
            }
            
            # Create and save BenchmarkRun
            benchmark_run = result_manager.create_run(
                model_info=model_info,
                benchmark_config=benchmark_config,
                charts_selected=list(tasks_by_chart.keys()),
                tasks_selected=request.task_ids,
                chart_results=chart_results,
                start_time=start_time,
                end_time=end_time,
            )
            
            # Save the run
            saved_path = result_manager.save_run(benchmark_run)
            
            # Calculate summary for SSE response
            summary = {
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
            
            # Send completion event
            yield {
                "event": "complete",
                "data": json.dumps(sanitize_for_json({
                    "status": "complete",
                    "run_id": benchmark_run.run_id,
                    "results": flat_results,
                    "summary": summary,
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


# Benchmark Runs API Endpoints

@app.get("/benchmark/runs")
async def list_benchmark_runs(
    model_name: Optional[str] = Query(None, description="Filter by model name (substring match)"),
    min_accuracy: Optional[float] = Query(None, description="Minimum accuracy threshold"),
    limit: Optional[int] = Query(None, description="Maximum number of runs to return"),
):
    """List all benchmark runs with optional filtering."""
    runs = result_manager.list_runs(
        model_name=model_name,
        min_accuracy=min_accuracy,
        limit=limit,
    )
    return {
        "runs": [r.to_dict() for r in runs],
        "total": len(runs),
    }


@app.get("/benchmark/runs/latest")
async def get_latest_benchmark_run():
    """Get the most recent benchmark run."""
    run = result_manager.get_latest_run()
    if run is None:
        return {"run": None, "message": "No benchmark runs found"}
    
    return _format_benchmark_run_response(run)


@app.get("/benchmark/runs/{run_id}")
async def get_benchmark_run(run_id: str):
    """Get a specific benchmark run by ID."""
    try:
        run = result_manager.get_run(run_id)
    except RunNotFoundError:
        raise HTTPException(status_code=404, detail=f"Run not found: {run_id}")
    
    return _format_benchmark_run_response(run)


@app.delete("/benchmark/runs/{run_id}")
async def delete_benchmark_run(run_id: str):
    """Delete a benchmark run."""
    if result_manager.delete_run(run_id):
        return {"status": "deleted", "run_id": run_id}
    raise HTTPException(status_code=404, detail=f"Run not found: {run_id}")


@app.get("/benchmark/runs/{run_id}/images/{image_path:path}")
async def get_benchmark_run_image(run_id: str, image_path: str):
    """Serve an image from a benchmark run."""
    run_dir = result_manager._get_run_dir(run_id)
    full_path = run_dir / image_path
    
    if not full_path.exists():
        raise HTTPException(status_code=404, detail=f"Image not found: {image_path}")
    
    # Ensure the path is within the run directory (security)
    try:
        full_path.resolve().relative_to(run_dir.resolve())
    except ValueError:
        raise HTTPException(status_code=403, detail="Access denied")
    
    return FileResponse(full_path)


def _format_benchmark_run_response(run: BenchmarkRun) -> Dict[str, Any]:
    """Format a BenchmarkRun for API response with flattened task results."""
    # Flatten task results for compatibility with webapp
    task_results = []
    for chart_result in run.chart_results:
        for task in chart_result.task_results:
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
            })
    
    summary = {
        "total_tasks": run.summary.total_tasks,
        "completed": run.summary.total_tasks - run.summary.errors,
        "errors": run.summary.errors,
        "correct": run.summary.total_correct,
        "accuracy": run.summary.accuracy,
        "total_score": run.summary.total_score,
        "max_score": run.summary.max_possible_score,
        "score_percentage": run.summary.score_percentage,
        "qa_tasks": run.summary.qa_tasks,
        "annotation_tasks": run.summary.annotation_tasks,
    }
    
    return {
        "run_id": run.run_id,
        "results": task_results,
        "summary": summary,
        "model_info": run.model_info,
        "timestamp": run.timestamp,
        "duration_seconds": run.duration_seconds,
        "benchmark_config": run.benchmark_config,
        "charts_selected": run.charts_selected,
        "tasks_selected": run.tasks_selected,
    }


@app.get("/evaluators")
async def get_evaluators():
    """Get list of available evaluators."""
    return {
        "evaluators": list(EvaluatorFactory._evaluators.keys()),
    }


@app.get("/runners")
async def get_runners():
    """Get list of available runner types."""
    return {
        "runners": RunnerFactory.list_available_runners(),
    }


# =============================================================================
# Chart Rendering API Endpoints
# =============================================================================

class RenderRequest(BaseModel):
    """Request to render chart code."""
    code: str
    width: int = 800
    height: int = 600


@app.get("/renderers")
async def get_renderers():
    """
    Get list of available chart renderers.

    Returns information about each registered renderer including:
    - format: The format identifier (e.g., "ggplot2")
    - name: Human-readable name
    - description: What the renderer does
    - available: Whether it can be used (dependencies installed)
    """
    return {
        "renderers": RendererFactory.list_available(),
    }


@app.get("/renderers/{format_name}")
async def get_renderer_info(format_name: str):
    """Get information about a specific renderer."""
    try:
        renderer = RendererFactory.get_renderer(format_name)
        return {
            "format": format_name,
            "name": renderer.name,
            "description": renderer.description,
            "available": renderer.is_available(),
            "file_extensions": renderer.file_extensions,
            "timeout_seconds": renderer.timeout_seconds,
        }
    except RendererError as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.post("/render/{format_name}")
async def render_chart(format_name: str, request: RenderRequest):
    """
    Render chart code to a PNG image.

    Args:
        format_name: The renderer format (e.g., "ggplot2")
        request: RenderRequest with code and optional dimensions

    Returns:
        JSON with:
        - success: boolean
        - image_base64: Base64-encoded PNG (if successful)
        - error: Error message (if failed)
        - logs: Renderer output logs
    """
    try:
        renderer = RendererFactory.get_renderer(format_name)
    except RendererError as e:
        raise HTTPException(status_code=404, detail=str(e))

    if not renderer.is_available():
        raise HTTPException(
            status_code=503,
            detail=f"Renderer '{format_name}' is not available. Required dependencies may not be installed.",
        )

    result = await renderer.render(
        code=request.code,
        width=request.width,
        height=request.height,
    )

    return {
        "success": result.success,
        "image_base64": result.image_base64,
        "error": result.error,
        "logs": result.logs,
    }


@app.post("/render/{format_name}/png")
async def render_chart_png(format_name: str, request: RenderRequest):
    """
    Render chart code and return the PNG image directly.

    This endpoint returns the raw PNG binary data with appropriate headers,
    suitable for direct use in <img> tags.
    """
    try:
        renderer = RendererFactory.get_renderer(format_name)
    except RendererError as e:
        raise HTTPException(status_code=404, detail=str(e))

    if not renderer.is_available():
        raise HTTPException(
            status_code=503,
            detail=f"Renderer '{format_name}' is not available.",
        )

    result = await renderer.render(
        code=request.code,
        width=request.width,
        height=request.height,
    )

    if not result.success:
        raise HTTPException(
            status_code=400,
            detail=result.error or "Rendering failed",
        )

    return Response(
        content=result.image_data,
        media_type="image/png",
        headers={
            "Cache-Control": "no-cache",
        },
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)


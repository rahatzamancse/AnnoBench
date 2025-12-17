#!/usr/bin/env -S uv run --script
"""
ChartBench API Server
FastAPI backend for the annotation benchmark visualization webapp.
"""

import asyncio
import json
import os
import traceback
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sse_starlette.sse import EventSourceResponse

# Import ChartBench components
from chartbench.evaluators import EvaluatorFactory
from chartbench.runners import RunnerFactory
from chartbench.evaluators.annotation.annotation_renderer import (
    render_annotations_from_text,
    extract_annotations_json,
)
from chartbench.evaluators.annotation.diff_processor import sanitize_for_json
import chartbench.runners.adapters.ollama
import chartbench.runners.adapters.openai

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

# Paths
DATASETS_DIR = Path(__file__).parent / "datasets"
CHARTS_DIR = DATASETS_DIR / "charts"
TASKS_DIR = DATASETS_DIR / "tasks"

# Input type file mappings
INPUT_TYPE_FILES = {
    "raster": ["render.png", "render.jpg", "render.jpeg"],
    "svg": ["render.svg", "vector.svg"],
    "vegalite": ["spec.vegalite.json", "vegalite.json"],
    "vega": ["spec.vega.json", "vega.json"],
    "d3": ["code.d3.js", "d3.js", "code.d3.ts", "d3.ts"],
    "ggplot2": ["ggplot2.r", "ggplot2.R", "code.ggplot2.r", "code.R", "code.r", "code.ggplot2.R"],
}


# Pydantic models
class ChartInfo(BaseModel):
    chart_id: str
    chart_type: str
    description: str
    chart_dir: str
    available_formats: List[str]
    metadata: Dict[str, Any]


class TaskInfo(BaseModel):
    task_id: str
    task_type: str
    difficulty: str
    description: str
    prompt: str
    evaluation_method: str
    points: int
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


@app.get("/charts", response_model=List[ChartInfo])
async def get_charts():
    """Get all available charts."""
    charts = []
    
    if not CHARTS_DIR.exists():
        return charts
    
    for chart_dir in sorted(CHARTS_DIR.iterdir()):
        if not chart_dir.is_dir():
            continue
        
        metadata_path = chart_dir / "metadata.json"
        if not metadata_path.exists():
            continue
        
        try:
            with open(metadata_path, 'r') as f:
                metadata = json.load(f)
            
            if metadata.get("ignore_chart", False):
                continue
            
            # Get available formats
            available_formats = []
            for format_type, patterns in INPUT_TYPE_FILES.items():
                for pattern in patterns:
                    if (chart_dir / pattern).exists():
                        available_formats.append(format_type)
                        break
            
            charts.append(ChartInfo(
                chart_id=metadata.get("chart_id", chart_dir.name),
                chart_type=metadata.get("chart_type", "unknown"),
                description=metadata.get("description", ""),
                chart_dir=str(chart_dir),
                available_formats=available_formats,
                metadata=metadata,
            ))
        except Exception as e:
            print(f"Error loading chart {chart_dir}: {e}")
    
    return charts


@app.get("/charts/{chart_id}")
async def get_chart(chart_id: str):
    """Get a specific chart's details."""
    chart_dir = CHARTS_DIR / chart_id
    
    if not chart_dir.exists():
        raise HTTPException(status_code=404, detail=f"Chart {chart_id} not found")
    
    metadata_path = chart_dir / "metadata.json"
    if not metadata_path.exists():
        raise HTTPException(status_code=404, detail=f"Chart metadata not found")
    
    with open(metadata_path, 'r') as f:
        metadata = json.load(f)
    
    # Get available formats and their content
    formats = {}
    for format_type, patterns in INPUT_TYPE_FILES.items():
        for pattern in patterns:
            file_path = chart_dir / pattern
            if file_path.exists():
                if format_type == "raster":
                    formats[format_type] = {
                        "type": "image",
                        "path": str(file_path),
                        "url": f"/charts/{chart_id}/file/{pattern}",
                    }
                else:
                    try:
                        with open(file_path, 'r') as f:
                            content = f.read()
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
                break
    
    return {
        "chart_id": chart_id,
        "metadata": metadata,
        "formats": formats,
    }


@app.get("/charts/{chart_id}/file/{filename:path}")
async def get_chart_file(chart_id: str, filename: str):
    """Serve a chart file (image, svg, etc.)."""
    file_path = CHARTS_DIR / chart_id / filename
    
    if not file_path.exists():
        raise HTTPException(status_code=404, detail=f"File not found")
    
    return FileResponse(file_path)


@app.get("/charts/{chart_id}/tasks", response_model=List[TaskInfo])
async def get_chart_tasks(chart_id: str):
    """Get all tasks for a specific chart."""
    task_dir = TASKS_DIR / chart_id
    tasks = []
    
    if not task_dir.exists():
        return tasks
    
    for task_file in sorted(task_dir.glob("*.json")):
        try:
            with open(task_file, 'r') as f:
                task = json.load(f)
            
            tasks.append(TaskInfo(
                task_id=task.get("task_id", task_file.stem),
                task_type=task.get("task_type", "qa"),
                difficulty=task.get("difficulty", "medium"),
                description=task.get("description", ""),
                prompt=task.get("prompt", ""),
                evaluation_method=task.get("evaluation_method", "exact_match"),
                points=task.get("points", 100),
                expected_annotations=task.get("expected_annotations"),
                expected_answers=task.get("expected_answers"),
            ))
        except Exception as e:
            print(f"Error loading task {task_file}: {e}")
    
    return tasks


@app.get("/tasks")
async def get_all_tasks():
    """Get all tasks across all charts."""
    all_tasks = []
    
    if not TASKS_DIR.exists():
        return all_tasks
    
    for chart_dir in sorted(TASKS_DIR.iterdir()):
        if not chart_dir.is_dir():
            continue
        
        chart_id = chart_dir.name
        tasks = await get_chart_tasks(chart_id)
        
        for task in tasks:
            all_tasks.append({
                "chart_id": chart_id,
                **task.model_dump(),
            })
    
    return all_tasks


@app.post("/benchmark/run")
async def run_benchmark(request: BenchmarkRequest):
    """Run benchmark with SSE progress updates."""
    
    async def generate_events():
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
            
            if request.llm_config.api_key:
                runner_config["api_key"] = request.llm_config.api_key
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
            
            yield {
                "event": "ready",
                "data": json.dumps({
                    "status": "ready",
                    "message": f"Runner ready: {runner.model_name}",
                    "model_info": runner.get_model_info(),
                }),
            }
            await asyncio.sleep(0.1)
            
            # Discover charts and tasks
            charts = await get_charts()
            if request.chart_ids:
                charts = [c for c in charts if c.chart_id in request.chart_ids]
            
            total_tasks = 0
            tasks_by_chart = {}
            
            for chart in charts:
                chart_tasks = await get_chart_tasks(chart.chart_id)
                if request.task_ids:
                    chart_tasks = [t for t in chart_tasks if t.task_id in request.task_ids]
                if chart_tasks:
                    tasks_by_chart[chart.chart_id] = chart_tasks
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
            
            # Run benchmark
            completed = 0
            results = []
            
            for chart_id, tasks in tasks_by_chart.items():
                chart_dir = CHARTS_DIR / chart_id
                
                # Get chart inputs
                chart_inputs = {}
                for input_type in request.input_types:
                    patterns = INPUT_TYPE_FILES.get(input_type, [])
                    for pattern in patterns:
                        file_path = chart_dir / pattern
                        if file_path.exists():
                            chart_inputs[input_type] = str(file_path)
                            break
                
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
                            "progress": completed / total_tasks,
                        }),
                    }
                    await asyncio.sleep(0.1)
                    
                    try:
                        # Load task config
                        task_path = TASKS_DIR / chart_id / f"{task_id}.json"
                        with open(task_path, 'r') as f:
                            task_config = json.load(f)
                        
                        # Prepare inputs
                        image_path = None
                        text_inputs = []
                        original_content = None
                        
                        if "raster" in chart_inputs and runner.supports_vision:
                            image_path = chart_inputs["raster"]
                            if task_type == "annotation":
                                original_content = image_path
                        
                        for input_type in ["vegalite", "vega", "svg", "d3"]:
                            if input_type in chart_inputs:
                                with open(chart_inputs[input_type], 'r') as f:
                                    content = f.read()
                                text_inputs.append({
                                    "type": input_type,
                                    "content": content,
                                })
                                if task_type == "annotation" and original_content is None:
                                    original_content = content
                        
                        # Format prompt based on task type
                        output_format = task_config.get("output_format")
                        rendered_image_path = None  # Path to rendered annotated image
                        
                        if task_type == "annotation":
                            formatted_prompt = runner.format_annotation_prompt(
                                task.prompt, text_inputs, output_format
                            )
                            response = runner.generate(
                                prompt=formatted_prompt,
                                image_path=image_path,
                                text_inputs=None,
                            )
                        else:
                            response = runner.generate(
                                prompt=task.prompt,
                                image_path=image_path,
                                text_inputs=text_inputs,
                            )
                        
                        model_output = response["response"]
                        
                        # For raster output format, render annotations onto the image
                        if task_type == "annotation" and output_format == "raster" and image_path:
                            rendered_image, rendered_path, parsed_json = render_annotations_from_text(
                                image_path, model_output
                            )
                            if rendered_path:
                                rendered_image_path = rendered_path
                                # Update original_content to be the original image for CV evaluation
                                original_content = image_path
                        
                        yield {
                            "event": "task_output",
                            "data": json.dumps({
                                "status": "output",
                                "chart_id": chart_id,
                                "task_id": task_id,
                                "model_output": model_output[:2000],  # Truncate for SSE
                            }),
                        }
                        await asyncio.sleep(0.1)
                        
                        # Evaluate
                        evaluator = EvaluatorFactory.create_evaluator(task_config)
                        if task_type == "annotation":
                            # For raster format with rendered image, pass the rendered image path
                            if output_format == "raster" and rendered_image_path:
                                evaluation = evaluator.evaluate(rendered_image_path, original_content)
                            else:
                                evaluation = evaluator.evaluate(model_output, original_content)
                        else:
                            expected_answers = task_config.get("expected_answers")
                            evaluation = evaluator.evaluate(model_output, expected_answers)
                        
                        # Extract processing steps for annotation tasks
                        processing_steps = None
                        if task_type == "annotation" and "processing_steps" in evaluation:
                            processing_steps = evaluation.pop("processing_steps", None)
                        
                        result = sanitize_for_json({
                            "chart_id": chart_id,
                            "task_id": task_id,
                            "task_type": task_type,
                            "prompt": task.prompt,
                            "model_output": model_output,
                            "evaluation": evaluation,
                            "inputs_used": list(chart_inputs.keys()),
                            "status": "completed",
                            "processing_steps": processing_steps,
                        })
                        results.append(result)
                        
                        yield {
                            "event": "task_complete",
                            "data": json.dumps({
                                "status": "completed",
                                "chart_id": chart_id,
                                "task_id": task_id,
                                "result": result,
                                "progress": (completed + 1) / total_tasks,
                            }),
                        }
                        
                    except Exception as e:
                        traceback.print_exc()
                        result = {
                            "chart_id": chart_id,
                            "task_id": task_id,
                            "task_type": task_type,
                            "prompt": task.prompt,
                            "model_output": "",
                            "evaluation": {"error": str(e)},
                            "inputs_used": list(chart_inputs.keys()),
                            "status": "error",
                            "error": str(e),
                        }
                        results.append(result)
                        
                        yield {
                            "event": "task_error",
                            "data": json.dumps({
                                "status": "error",
                                "chart_id": chart_id,
                                "task_id": task_id,
                                "error": str(e),
                                "progress": (completed + 1) / total_tasks,
                            }),
                        }
                    
                    completed += 1
                    await asyncio.sleep(0.1)
            
            # Send completion event
            summary = calculate_summary(results)
            yield {
                "event": "complete",
                "data": json.dumps(sanitize_for_json({
                    "status": "complete",
                    "results": results,
                    "summary": summary,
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


def calculate_summary(results: List[Dict]) -> Dict:
    """Calculate benchmark summary statistics."""
    total = len(results)
    completed = sum(1 for r in results if r["status"] == "completed")
    errors = sum(1 for r in results if r["status"] == "error")
    
    correct = sum(
        1 for r in results 
        if r["status"] == "completed" and r.get("evaluation", {}).get("correct", False)
    )
    
    total_score = sum(
        r.get("evaluation", {}).get("score", 0) 
        for r in results if r["status"] == "completed"
    )
    max_score = sum(
        r.get("evaluation", {}).get("max_score", 100) 
        for r in results if r["status"] == "completed"
    )
    
    # Group by task type
    qa_tasks = [r for r in results if r.get("task_type") != "annotation"]
    annotation_tasks = [r for r in results if r.get("task_type") == "annotation"]
    
    return {
        "total_tasks": total,
        "completed": completed,
        "errors": errors,
        "correct": correct,
        "accuracy": correct / completed if completed > 0 else 0,
        "total_score": total_score,
        "max_score": max_score,
        "score_percentage": (total_score / max_score * 100) if max_score > 0 else 0,
        "qa_tasks": len(qa_tasks),
        "annotation_tasks": len(annotation_tasks),
    }


@app.get("/benchmark/results")
async def get_benchmark_results():
    """Get previously saved benchmark results."""
    results_dir = Path(__file__).parent / "results"
    results_file = results_dir / "benchmark_results.json"
    
    if not results_file.exists():
        return {"results": [], "summary": None, "model_info": None, "timestamp": None}
    
    try:
        with open(results_file, 'r') as f:
            saved_data = json.load(f)
        
        # Transform saved results to match TaskResult format
        task_results = []
        for chart_result in saved_data.get("chart_results", []):
            chart_id = chart_result.get("chart_id")
            for task in chart_result.get("task_results", []):
                task_results.append({
                    "chart_id": chart_id,
                    "task_id": task.get("task_id"),
                    "task_type": task.get("task_type", "qa"),
                    "prompt": task.get("prompt", ""),
                    "model_output": task.get("model_output", ""),
                    "evaluation": task.get("evaluation", {}),
                    "inputs_used": task.get("metadata", {}).get("chart_inputs_used", {}).get("inputs_used", []),
                    "status": "completed" if "evaluation" in task else "error",
                    "error": task.get("error"),
                    "processing_steps": task.get("processing_steps"),
                })
        
        # Transform summary to match webapp's BenchmarkSummary interface
        raw_summary = saved_data.get("summary", {})
        summary = {
            "total_tasks": raw_summary.get("total_tasks", 0),
            "completed": raw_summary.get("total_tasks", 0) - raw_summary.get("errors", 0),
            "errors": raw_summary.get("errors", 0),
            "correct": raw_summary.get("total_correct", raw_summary.get("correct", 0)),
            "accuracy": raw_summary.get("accuracy", 0),
            "total_score": raw_summary.get("total_score", 0),
            "max_score": raw_summary.get("max_possible_score", raw_summary.get("max_score", 0)),
            "score_percentage": raw_summary.get("score_percentage", 0),
            "qa_tasks": sum(1 for r in task_results if r.get("task_type") != "annotation"),
            "annotation_tasks": sum(1 for r in task_results if r.get("task_type") == "annotation"),
        }
        
        return {
            "results": task_results,
            "summary": summary,
            "model_info": saved_data.get("model_info"),
            "timestamp": saved_data.get("timestamp"),
        }
    except Exception as e:
        print(f"Error loading benchmark results: {e}")
        return {"results": [], "summary": None, "model_info": None, "timestamp": None, "error": str(e)}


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


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)


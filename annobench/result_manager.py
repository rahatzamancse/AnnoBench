"""
Result Manager for AnnoBench.

Handles saving and loading benchmark results. Each benchmark run is saved
in a separate directory with a JSON file. Images are saved directly to disk
by evaluators, with only file paths stored in JSON.
"""

import json
import re
import shutil
import warnings
from dataclasses import dataclass, field, asdict
from datetime import datetime
from pathlib import Path
from typing import Any

from annobench.json_utils import load_json_file, JSONParseError


class ResultError(Exception):
    """Base exception for result-related errors."""
    pass


class RunNotFoundError(ResultError):
    """Raised when a benchmark run is not found."""
    pass


@dataclass
class TaskResult:
    """Result of a single task execution."""
    task_id: str
    task_type: str
    prompt: str
    full_prompt: str
    model_output: str
    expected_answers: list[str] | None
    expected_annotations: dict[str, Any] | None
    evaluation: dict[str, Any]
    duration_seconds: float
    metadata: dict[str, Any] = field(default_factory=dict)
    manual_evaluation: dict[str, Any] | None = None

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
        return {
            "task_id": self.task_id,
            "task_type": self.task_type,
            "prompt": self.prompt,
            "full_prompt": self.full_prompt,
            "model_output": self.model_output,
            "expected_answers": self.expected_answers,
            "expected_annotations": self.expected_annotations,
            "evaluation": self.evaluation,
            "duration_seconds": self.duration_seconds,
            "metadata": self.metadata,
            "manual_evaluation": self.manual_evaluation,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "TaskResult":
        """Create TaskResult from dictionary."""
        return cls(
            task_id=data.get("task_id", ""),
            task_type=data.get("task_type", "qa"),
            prompt=data.get("prompt", ""),
            full_prompt=data.get("full_prompt", ""),
            model_output=data.get("model_output", ""),
            expected_answers=data.get("expected_answers"),
            expected_annotations=data.get("expected_annotations"),
            evaluation=data.get("evaluation", {}),
            duration_seconds=data.get("duration_seconds", 0.0),
            metadata=data.get("metadata", {}),
            manual_evaluation=data.get("manual_evaluation"),
        )
    
    def get_effective_score(self) -> tuple[float, float, str]:
        """
        Get the effective score for this task based on evaluation priority.
        
        Priority:
        1. Manual evaluation (if provided)
        2. Defined evaluator result (if available)
        3. No score (task not counted)
        
        Returns:
            Tuple of (score, max_score, source) where source is 'manual', 'automatic', or 'none'.
        """
        # Check manual evaluation first
        if self.manual_evaluation and self.manual_evaluation.get("manual_evaluation_result"):
            result = self.manual_evaluation["manual_evaluation_result"]
            return (
                result.get("score", 0.0),
                result.get("max_score", 100.0),
                "manual",
            )
        
        # Check automatic evaluation
        if self.evaluation and not self.evaluation.get("error"):
            # Check if there's an actual score (not just pending manual eval)
            if not self.evaluation.get("manual_evaluation_required", False):
                return (
                    self.evaluation.get("score", 0.0),
                    self.evaluation.get("max_score", 100.0),
                    "automatic",
                )
        
        # No valid score
        return (0.0, 0.0, "none")


@dataclass
class ChartResult:
    """Results for all tasks on a single chart."""
    chart_id: str
    chart_type: str
    task_results: list[TaskResult]
    description: str = ""
    chart_descriptions: list[dict[str, str]] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
        return {
            "chart_id": self.chart_id,
            "chart_type": self.chart_type,
            "description": self.description,
            "chart_descriptions": self.chart_descriptions,
            "task_results": [t.to_dict() for t in self.task_results],
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ChartResult":
        """Create ChartResult from dictionary."""
        return cls(
            chart_id=data.get("chart_id", ""),
            chart_type=data.get("chart_type", ""),
            task_results=[
                TaskResult.from_dict(t) for t in data.get("task_results", [])
            ],
            description=data.get("description", ""),
            chart_descriptions=data.get("chart_descriptions", []),
        )


@dataclass
class BenchmarkSummary:
    """Summary statistics for a benchmark run."""
    total_tasks: int
    total_correct: int
    accuracy: float
    total_score: float
    max_possible_score: float
    score_percentage: float
    total_charts: int
    qa_tasks: int = 0
    annotation_tasks: int = 0
    errors: int = 0

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "BenchmarkSummary":
        """Create BenchmarkSummary from dictionary."""
        return cls(
            total_tasks=data.get("total_tasks", 0),
            total_correct=data.get("total_correct", 0),
            accuracy=data.get("accuracy", 0.0),
            total_score=data.get("total_score", 0.0),
            max_possible_score=data.get("max_possible_score", 0.0),
            score_percentage=data.get("score_percentage", 0.0),
            total_charts=data.get("total_charts", 0),
            qa_tasks=data.get("qa_tasks", 0),
            annotation_tasks=data.get("annotation_tasks", 0),
            errors=data.get("errors", 0),
        )


@dataclass
class BenchmarkRun:
    """Complete benchmark run with all metadata and results."""
    run_id: str
    timestamp: str
    duration_seconds: float
    model_info: dict[str, Any]
    benchmark_config: dict[str, Any]
    summary: BenchmarkSummary
    chart_results: list[ChartResult]

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
        return {
            "run_id": self.run_id,
            "timestamp": self.timestamp,
            "duration_seconds": self.duration_seconds,
            "model_info": self.model_info,
            "benchmark_config": self.benchmark_config,
            "summary": self.summary.to_dict(),
            "chart_results": [c.to_dict() for c in self.chart_results],
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "BenchmarkRun":
        """Create BenchmarkRun from dictionary."""
        return cls(
            run_id=data.get("run_id", ""),
            timestamp=data.get("timestamp", ""),
            duration_seconds=data.get("duration_seconds", 0.0),
            model_info=data.get("model_info", {}),
            benchmark_config=data.get("benchmark_config", {}),
            summary=BenchmarkSummary.from_dict(data.get("summary", {})),
            chart_results=[
                ChartResult.from_dict(c) for c in data.get("chart_results", [])
            ],
        )

    def get_model_name(self) -> str:
        """Get the model name from model_info."""
        return self.model_info.get("model_name", "unknown")

    def get_all_task_results(self) -> list[TaskResult]:
        """Get all task results flattened from chart_results."""
        results = []
        for chart_result in self.chart_results:
            results.extend(chart_result.task_results)
        return results


@dataclass
class RunSummary:
    """Lightweight summary for listing runs without full results."""
    run_id: str
    timestamp: str
    duration_seconds: float
    model_name: str
    model_type: str
    total_tasks: int
    total_correct: int
    accuracy: float
    score_percentage: float
    charts_count: int
    filename: str
    dataset_id: str | None = None
    vlm_judges: list[dict[str, Any]] | None = None
    input_types: list[str] | None = None
    output_type: str | None = None
    chart_description_levels: list[str] | None = None
    prompt_level: str | None = None
    status: str = "completed"

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
        return asdict(self)


class ResultManager:
    """
    Manager for benchmark results.
    
    Handles saving and loading benchmark results, with each run
    stored as a separate JSON file.
    """

    def __init__(self, results_dir: Path | str | None = None):
        """
        Initialize the result manager.
        
        Args:
            results_dir: Path to the results directory. If None, uses default
                         location relative to this file.
        """
        if results_dir is None:
            self.results_dir = Path(__file__).parent.parent / "results"
        else:
            self.results_dir = Path(results_dir)
        
        # Ensure results directory exists
        self.results_dir.mkdir(parents=True, exist_ok=True)
        
        self._summary_cache: dict[str, RunSummary] = {}
        self._cache_run_ids: set[str] | None = None

    def _sanitize_model_name(self, model_name: str) -> str:
        """
        Sanitize model name for use in filename.
        
        Args:
            model_name: Original model name.
        
        Returns:
            Sanitized model name safe for filenames.
        """
        # Replace special characters with underscores
        sanitized = re.sub(r'[/\\:*?"<>|]', '_', model_name)
        # Replace multiple underscores with single underscore
        sanitized = re.sub(r'_+', '_', sanitized)
        # Remove leading/trailing underscores
        sanitized = sanitized.strip('_')
        return sanitized

    def _format_timestamp(self, dt: datetime) -> str:
        """
        Format datetime for filename (without colons).
        
        Args:
            dt: Datetime object.
        
        Returns:
            Formatted timestamp string.
        """
        return dt.strftime("%Y-%m-%dT%H-%M-%S")

    def _generate_run_id(self, model_name: str, timestamp: datetime) -> str:
        """
        Generate a unique run ID.
        
        Args:
            model_name: Model name.
            timestamp: Run timestamp.
        
        Returns:
            Unique run ID.
        """
        sanitized_model = self._sanitize_model_name(model_name)
        formatted_time = self._format_timestamp(timestamp)
        return f"{sanitized_model}_{formatted_time}"

    def _get_run_dir(self, run_id: str) -> Path:
        """Get the directory path for a run ID."""
        return self.results_dir / run_id

    def _get_run_json_path(self, run_id: str) -> Path:
        """Get the JSON file path for a run ID."""
        return self._get_run_dir(run_id) / "results.json"

    def save_run(self, run: BenchmarkRun) -> Path:
        """
        Save a benchmark run to disk.
        
        Creates a directory with the run ID containing:
        - results.json: The benchmark results with image paths
        - summary.json: Lightweight metadata for fast listing
        - images/: Directory for images saved by evaluators
        
        Args:
            run: BenchmarkRun object to save.
        
        Returns:
            Path to the saved directory.
        """
        run_dir = self._get_run_dir(run.run_id)
        run_dir.mkdir(parents=True, exist_ok=True)
        
        run_data = run.to_dict()
        
        json_path = run_dir / "results.json"
        with open(json_path, 'w') as f:
            json.dump(run_data, f, indent=2)
        
        self._write_summary_json(run_dir, run_data)
        self._invalidate_cache()
        
        return run_dir

    def _write_summary_json(self, run_dir: Path, run_data: dict[str, Any]) -> None:
        """Write a lightweight summary.json next to results.json for fast listing."""
        summary_data = {
            "run_id": run_data.get("run_id", ""),
            "timestamp": run_data.get("timestamp", ""),
            "duration_seconds": run_data.get("duration_seconds", 0.0),
            "model_info": run_data.get("model_info", {}),
            "summary": run_data.get("summary", {}),
            "charts_count": len(run_data.get("chart_results", [])),
            "benchmark_config": run_data.get("benchmark_config", {}),
            "status": run_data.get("status", "completed"),
        }
        with open(run_dir / "summary.json", "w") as f:
            json.dump(summary_data, f, indent=2)

    def append_vlm_judge_to_summary(
        self,
        run_id: str,
        judge_model: dict[str, Any],
        summary: dict[str, Any],
        filename: str,
    ) -> None:
        """
        Append a VLM judge result to the run's summary.json so list_runs shows it.
        Call this after saving a vlm_judge_*.json file.
        """
        run_dir = self._get_run_dir(run_id)
        summary_path = run_dir / "summary.json"
        if not summary_path.exists():
            return
        try:
            data = load_json_file(summary_path)
        except (JSONParseError, OSError):
            return
        entry = {
            "provider": judge_model.get("provider"),
            "model_name": judge_model.get("model_name"),
            "average_score": summary.get("average_score"),
            "filename": filename,
        }
        vlm_judges = data.get("vlm_judges")
        if not isinstance(vlm_judges, list):
            vlm_judges = []
        vlm_judges.append(entry)
        data["vlm_judges"] = vlm_judges
        with open(summary_path, "w") as f:
            json.dump(data, f, indent=2)
        self._invalidate_cache()

    def _invalidate_cache(self) -> None:
        self._summary_cache.clear()
        self._cache_run_ids = None

    def get_run(self, run_id: str) -> BenchmarkRun:
        """
        Load a specific benchmark run.
        
        Args:
            run_id: The run identifier.
        
        Returns:
            BenchmarkRun object.
        
        Raises:
            RunNotFoundError: If the run is not found.
        """
        json_path = self._get_run_json_path(run_id)
        
        if not json_path.exists():
            raise RunNotFoundError(f"Run not found: {run_id}")
        
        data = load_json_file(json_path)
        
        return BenchmarkRun.from_dict(data)

    def get_latest_run(self) -> BenchmarkRun | None:
        """
        Get the most recent benchmark run.
        
        Returns:
            BenchmarkRun object or None if no runs exist.
        """
        runs = self.list_runs()
        if not runs:
            return None
        
        # Runs are sorted by timestamp descending, so first is latest
        return self.get_run(runs[0].run_id)

    def _find_result_files(self) -> list[Path]:
        """
        Find all results.json files in run directories.
        
        Returns:
            List of paths to results.json files.
        """
        result_files = []
        
        if not self.results_dir.exists():
            return result_files
        
        for item in self.results_dir.iterdir():
            if item.is_dir():
                json_path = item / "results.json"
                if json_path.exists():
                    result_files.append(json_path)
        
        return result_files

    def _load_run_summary(self, run_dir: Path) -> RunSummary | None:
        """Load a RunSummary from a run directory's summary.json."""
        summary_path = run_dir / "summary.json"
        if not summary_path.exists():
            return None

        try:
            data = load_json_file(summary_path)
            if "run_id" not in data:
                return None
            model_info = data.get("model_info", {})
            summary_data = data.get("summary", {})
            config = data.get("benchmark_config") or {}
            vlm_judges = data.get("vlm_judges") if isinstance(data.get("vlm_judges"), list) else None
            return RunSummary(
                run_id=data["run_id"],
                timestamp=data.get("timestamp", ""),
                duration_seconds=data.get("duration_seconds", 0.0),
                model_name=model_info.get("model_name", "unknown"),
                model_type=model_info.get("model_type", "unknown"),
                total_tasks=summary_data.get("total_tasks", 0),
                total_correct=summary_data.get("total_correct", 0),
                accuracy=summary_data.get("accuracy", 0.0),
                score_percentage=summary_data.get("score_percentage", 0.0),
                charts_count=data.get("charts_count", 0),
                filename=run_dir.name,
                dataset_id=config.get("dataset_id"),
                vlm_judges=vlm_judges or None,
                input_types=config.get("input_types"),
                output_type=config.get("output_type"),
                chart_description_levels=config.get("chart_description_levels"),
                prompt_level=config.get("prompt_level"),
                status=data.get("status", "completed"),
            )
        except (JSONParseError, KeyError) as e:
            warnings.warn(f"Error reading summary {summary_path}: {e}")
            return None

    def _refresh_cache(self) -> None:
        """Refresh the in-memory summary cache by scanning the results directory."""
        current_run_ids: set[str] = set()
        if self.results_dir.exists():
            for item in self.results_dir.iterdir():
                if item.is_dir() and (item / "summary.json").exists():
                    current_run_ids.add(item.name)

        if self._cache_run_ids == current_run_ids:
            return

        stale = set(self._summary_cache) - current_run_ids
        for rid in stale:
            del self._summary_cache[rid]

        new = current_run_ids - set(self._summary_cache)
        for rid in new:
            summary = self._load_run_summary(self.results_dir / rid)
            if summary is not None:
                self._summary_cache[rid] = summary

        self._cache_run_ids = current_run_ids

    def list_runs(
        self,
        model_name: str | None = None,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
        min_accuracy: float | None = None,
        limit: int | None = None,
    ) -> list[RunSummary]:
        """
        List benchmark runs with optional filtering.
        
        Args:
            model_name: Filter by model name (substring match).
            start_date: Only runs after this date.
            end_date: Only runs before this date.
            min_accuracy: Only runs with at least this accuracy.
            limit: Maximum number of runs to return.
        
        Returns:
            List of RunSummary objects, sorted by timestamp descending.
        """
        self._refresh_cache()
        
        summaries = []
        for s in self._summary_cache.values():
            if model_name and model_name.lower() not in s.model_name.lower():
                continue
            if s.timestamp and (start_date or end_date):
                try:
                    run_dt = datetime.fromisoformat(s.timestamp.replace('Z', '+00:00'))
                    if start_date and run_dt < start_date:
                        continue
                    if end_date and run_dt > end_date:
                        continue
                except ValueError:
                    pass
            if min_accuracy is not None and s.accuracy < min_accuracy:
                continue
            summaries.append(s)
        
        summaries.sort(key=lambda x: x.timestamp, reverse=True)
        
        if limit is not None:
            summaries = summaries[:limit]

        return summaries

    def get_runs_for_chart(
        self,
        chart_id: str,
        dataset_id: str | None = None,
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        """
        Get runs that contain results for a specific chart.

        For each run that includes this chart_id (and optionally matches dataset_id),
        returns a minimal payload: run_id, model_info, timestamp, duration_seconds,
        and the single matching chart_result as a dict.

        Args:
            chart_id: Chart ID to look for.
            dataset_id: If provided, only include runs where benchmark_config.dataset_id matches.
            limit: Maximum number of runs to return (default 50).

        Returns:
            List of dicts with keys: run_id, model_info, timestamp, duration_seconds, chart_result.
            Sorted by timestamp descending.
        """
        runs: list[dict[str, Any]] = []

        for file_path in self._find_result_files():
            try:
                data = load_json_file(file_path)
                if "run_id" not in data:
                    continue

                run_dataset_id = (data.get("benchmark_config") or {}).get("dataset_id")
                if dataset_id is not None and run_dataset_id != dataset_id:
                    continue

                chart_results_raw = data.get("chart_results", [])
                matching_cr: dict[str, Any] | None = None
                for cr in chart_results_raw:
                    if cr.get("chart_id") == chart_id:
                        matching_cr = cr
                        break

                if matching_cr is None:
                    continue

                vlm_judges: list[dict[str, Any]] = []
                summary_path = file_path.parent / "summary.json"
                if summary_path.exists():
                    try:
                        summary_data = load_json_file(summary_path)
                        raw = summary_data.get("vlm_judges")
                        if isinstance(raw, list):
                            vlm_judges = raw
                    except (JSONParseError, OSError):
                        pass

                runs.append({
                    "run_id": data["run_id"],
                    "model_info": data.get("model_info", {}),
                    "timestamp": data.get("timestamp", ""),
                    "duration_seconds": data.get("duration_seconds", 0.0),
                    "dataset_id": run_dataset_id,
                    "vlm_judges": vlm_judges,
                    "chart_result": matching_cr,
                })
            except (JSONParseError, KeyError) as e:
                warnings.warn(f"Error reading result file {file_path}: {e}")
                continue

        runs.sort(key=lambda x: x["timestamp"], reverse=True)
        if limit is not None:
            runs = runs[:limit]
        return runs

    def create_run(
        self,
        model_info: dict[str, Any],
        benchmark_config: dict[str, Any],
        chart_results: list[ChartResult],
        start_time: datetime,
        end_time: datetime,
        run_id: str | None = None,
    ) -> BenchmarkRun:
        """
        Create a BenchmarkRun object with computed fields.
        
        Args:
            model_info: Model information dictionary.
            benchmark_config: Benchmark configuration.
            chart_results: List of ChartResult objects.
            start_time: When the benchmark started.
            end_time: When the benchmark ended.
            run_id: Optional pre-generated run ID. If None, auto-generates.
        
        Returns:
            BenchmarkRun object ready to save.
        """
        model_name = model_info.get("model_name", "unknown")
        if run_id is None:
            run_id = self._generate_run_id(model_name, start_time)
        duration = (end_time - start_time).total_seconds()
        
        summary = self._compute_summary(chart_results)
        
        return BenchmarkRun(
            run_id=run_id,
            timestamp=start_time.isoformat(),
            duration_seconds=duration,
            model_info=model_info,
            benchmark_config=benchmark_config,
            summary=summary,
            chart_results=chart_results,
        )

    def create_summary_report(
        self,
        benchmark_run: BenchmarkRun,
        output_path: str | Path | None = None,
    ) -> Path:
        """
        Create a human-readable summary report for a benchmark run.
        
        Args:
            benchmark_run: BenchmarkRun object with results.
            output_path: Path to save the summary file. If None, saves to 
                results_dir/<run_id>_summary.txt
        
        Returns:
            Path to the saved summary file.
        """
        if output_path is None:
            output_path = self.results_dir / f"{benchmark_run.run_id}_summary.txt"
        else:
            output_path = Path(output_path)
        
        output_path.parent.mkdir(parents=True, exist_ok=True)
        
        with open(output_path, 'w') as f:
            f.write("=" * 70 + "\n")
            f.write("AnnoBench - Benchmark Summary Report\n")
            f.write("=" * 70 + "\n\n")
            
            # Model information
            model_info = benchmark_run.model_info
            f.write(f"Run ID: {benchmark_run.run_id}\n")
            f.write(f"Model: {model_info.get('model_name', 'Unknown')}\n")
            f.write(f"Type: {model_info.get('model_type', 'Unknown')}\n")
            f.write(f"Supports Vision: {model_info.get('supports_vision', False)}\n")
            f.write(f"Timestamp: {benchmark_run.timestamp}\n")
            f.write(f"Duration: {benchmark_run.duration_seconds:.1f}s\n")
            f.write(f"Input Types: {benchmark_run.benchmark_config.get('input_types', 'all')}\n\n")
            
            # Overall statistics
            summary = benchmark_run.summary
            f.write("=" * 70 + "\n")
            f.write("OVERALL STATISTICS\n")
            f.write("=" * 70 + "\n")
            f.write(f"Charts Tested: {summary.total_charts}\n")
            f.write(f"Total Tasks: {summary.total_tasks}\n")
            f.write(f"Correct: {summary.total_correct}/{summary.total_tasks} ")
            f.write(f"({summary.accuracy*100:.1f}%)\n")
            f.write(f"Score: {summary.total_score:.1f}/{summary.max_possible_score:.1f} ")
            f.write(f"({summary.score_percentage:.1f}%)\n\n")
            
            # Per-chart breakdown
            f.write("=" * 70 + "\n")
            f.write("PER-CHART BREAKDOWN\n")
            f.write("=" * 70 + "\n\n")
            
            for chart_result in benchmark_run.chart_results:
                chart_id = chart_result.chart_id
                chart_type = chart_result.chart_type
                tasks = chart_result.task_results
                
                correct = sum(1 for t in tasks if t.evaluation.get("correct", False))
                total = len(tasks)
                score = sum(t.evaluation.get("score", 0) for t in tasks)
                max_score = sum(t.evaluation.get("max_score", 0) for t in tasks)
                
                f.write(f"Chart: {chart_id} ({chart_type})\n")
                f.write(f"  Tasks: {correct}/{total} correct ({correct/total*100 if total > 0 else 0:.1f}%)\n")
                f.write(f"  Score: {score:.1f}/{max_score} ({score/max_score*100 if max_score > 0 else 0:.1f}%)\n\n")
                
                # Task details
                for task in tasks:
                    task_id = task.task_id
                    evaluation = task.evaluation
                    is_correct = evaluation.get("correct", False)
                    task_score = evaluation.get("score", 0)
                    task_max_score = evaluation.get("max_score", 0)
                    
                    f.write(f"    {task_id}: ")
                    f.write(f"{'✓' if is_correct else '✗'} {task_score:.1f}/{task_max_score} ({task.duration_seconds:.1f}s)\n")
                
                f.write("\n")
        
        return output_path

    def _compute_summary(self, chart_results: list[ChartResult]) -> BenchmarkSummary:
        """
        Compute summary statistics from chart results.
        
        Uses the effective score priority:
        1. Manual evaluation (if provided)
        2. Automatic evaluation (if available)
        3. Not counted (if no valid score)
        
        Args:
            chart_results: List of ChartResult objects.
        
        Returns:
            BenchmarkSummary with computed statistics.
        """
        total_tasks = 0
        total_correct = 0
        total_score = 0.0
        max_possible_score = 0.0
        qa_tasks = 0
        annotation_tasks = 0
        errors = 0
        tasks_counted = 0
        
        for chart_result in chart_results:
            for task_result in chart_result.task_results:
                total_tasks += 1
                
                evaluation = task_result.evaluation
                if evaluation.get("error"):
                    errors += 1
                    continue
                
                # Get effective score using priority logic
                score, max_score, source = task_result.get_effective_score()
                
                # Only count tasks with valid scores
                if source != "none":
                    tasks_counted += 1
                    total_score += score
                    max_possible_score += max_score
                    
                    # Determine correctness from the appropriate source
                    if source == "manual":
                        # Consider correct if score is >= 60% of max
                        if max_score > 0 and score / max_score >= 0.6:
                            total_correct += 1
                    elif source == "automatic":
                        if evaluation.get("correct", False):
                            total_correct += 1
                
                if task_result.task_type == "annotation":
                    annotation_tasks += 1
                else:
                    qa_tasks += 1
        
        return BenchmarkSummary(
            total_tasks=total_tasks,
            total_correct=total_correct,
            accuracy=total_correct / tasks_counted if tasks_counted > 0 else 0.0,
            total_score=total_score,
            max_possible_score=max_possible_score,
            score_percentage=(total_score / max_possible_score * 100) if max_possible_score > 0 else 0.0,
            total_charts=len(chart_results),
            qa_tasks=qa_tasks,
            annotation_tasks=annotation_tasks,
            errors=errors,
        )


"""
Result Manager for AnnoBench.

Per-task storage model: results are stored under
  results/<dataset_id>/<chart_id>/<task_id>/results.json
with images in
  results/<dataset_id>/<chart_id>/<task_id>/<images_id>/*.png

A lightweight run index lives under results/runs/<run_id>.json
for fast run listing without scanning every task file.

Task-level fields (task_type, expected_answers, expected_annotations,
tags, manual_evaluation_questions) are stored at the root of
results.json.  Per-entry data is stored in a "task_results" array,
each entry identified by its (model_info, benchmark_config) pair.
"""

import json
import re
import warnings
from dataclasses import dataclass, field, asdict
from datetime import datetime
from pathlib import Path
from typing import Any

from annobench.json_utils import load_json_file, JSONParseError


class ResultError(Exception):
    pass


class RunNotFoundError(ResultError):
    pass


@dataclass
class TaskResult:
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
        Priority: manual > automatic > none.
        Returns (score, max_score, source).
        """
        if self.manual_evaluation and self.manual_evaluation.get("manual_evaluation_result"):
            result = self.manual_evaluation["manual_evaluation_result"]
            return (
                result.get("score", 0.0),
                result.get("max_score", 100.0),
                "manual",
            )
        if self.evaluation and not self.evaluation.get("error"):
            if not self.evaluation.get("manual_evaluation_required", False):
                return (
                    self.evaluation.get("score", 0.0),
                    self.evaluation.get("max_score", 100.0),
                    "automatic",
                )
        return (0.0, 0.0, "none")


@dataclass
class ChartResult:
    chart_id: str
    chart_type: str
    task_results: list[TaskResult]
    dataset_id: str = ""
    description: str = ""
    chart_descriptions: list[dict[str, str]] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "chart_id": self.chart_id,
            "chart_type": self.chart_type,
            "dataset_id": self.dataset_id,
            "description": self.description,
            "chart_descriptions": self.chart_descriptions,
            "task_results": [t.to_dict() for t in self.task_results],
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ChartResult":
        return cls(
            chart_id=data.get("chart_id", ""),
            chart_type=data.get("chart_type", ""),
            task_results=[
                TaskResult.from_dict(t) for t in data.get("task_results", [])
            ],
            dataset_id=data.get("dataset_id", ""),
            description=data.get("description", ""),
            chart_descriptions=data.get("chart_descriptions", []),
        )


@dataclass
class BenchmarkSummary:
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
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "BenchmarkSummary":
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
    run_id: str
    timestamp: str
    duration_seconds: float
    model_info: dict[str, Any]
    benchmark_config: dict[str, Any]
    summary: BenchmarkSummary
    chart_results: list[ChartResult]

    def to_dict(self) -> dict[str, Any]:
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
        return self.model_info.get("model_name", "unknown")

    def get_all_task_results(self) -> list[TaskResult]:
        results = []
        for chart_result in self.chart_results:
            results.extend(chart_result.task_results)
        return results


@dataclass
class RunSummary:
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
    dataset_ids: list[str] | None = None
    vlm_judges: list[dict[str, Any]] | None = None
    input_types: list[str] | None = None
    output_type: str | None = None
    chart_description_levels: list[str] | None = None
    prompt_level: str | None = None
    status: str = "completed"

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


# ======================================================================
# Config key helpers
# ======================================================================

def _build_config_key(model_info: dict[str, Any], benchmark_config: dict[str, Any]) -> tuple:
    """Build a hashable key from model and benchmark configuration for dedup matching.

    Only includes fields that semantically affect the task output.
    Excludes operational limits (max_tokens, image_generation_quality)
    that don't change the question asked or the model used.
    """
    mi = model_info or {}
    config = mi.get("config") or {}
    bc = benchmark_config or {}
    return (
        mi.get("model_name", ""),
        config.get("temperature"),
        mi.get("supports_vision", False),
        mi.get("supports_image_generation", False),
        config.get("image_generation_model", ""),
        tuple(sorted(bc.get("input_types") or ["vegalite"])),
        bc.get("output_type", "d3"),
        bc.get("prompt_level", "detailed"),
        tuple(sorted(bc.get("chart_description_levels") or [])),
    )


def _summarise_vlm_judges(all_vlm_evals: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Build run-index vlm_judges summary from per-task VLM evaluations."""
    by_model: dict[str, list[float]] = {}
    model_meta: dict[str, dict[str, Any]] = {}
    for ev in all_vlm_evals:
        jm = ev.get("judge_model") or {}
        name = jm.get("model_name", "")
        if not name:
            continue
        by_model.setdefault(name, []).append(ev.get("weighted_score", 0.0))
        if name not in model_meta:
            model_meta[name] = jm

    judges: list[dict[str, Any]] = []
    for name, scores in by_model.items():
        meta = model_meta[name]
        judges.append({
            "provider": meta.get("provider"),
            "model_name": name,
            "average_score": sum(scores) / len(scores) if scores else 0.0,
            "timestamp": meta.get("timestamp"),
        })
    return judges


# ======================================================================
# Task-level root field helpers
# ======================================================================

_ROOT_FIELDS_IN_TASK_RESULT = ("task_id", "task_type", "expected_answers", "expected_annotations")
_ROOT_FIELDS_IN_METADATA = ("tags", "_vlm_evaluations")
_ROOT_FIELDS_IN_EVALUATION = ("manual_evaluation_questions",)
_BENCHMARK_CONFIG_RUN_ONLY = ("dataset_ids", "task_ids_by_dataset")


def _merge_root_into_result(root: dict[str, Any], result_dict: dict[str, Any]) -> dict[str, Any]:
    """Merge task-level root fields into a per-entry result dict."""
    result_dict.setdefault("task_id", root.get("task_id", ""))
    result_dict.setdefault("task_type", root.get("task_type", ""))
    if "expected_answers" not in result_dict:
        result_dict["expected_answers"] = root.get("expected_answers")
    if "expected_annotations" not in result_dict:
        result_dict["expected_annotations"] = root.get("expected_annotations")
    md = result_dict.setdefault("metadata", {})
    if "tags" not in md and "tags" in root:
        md["tags"] = root["tags"]
    ev = result_dict.setdefault("evaluation", {})
    if "manual_evaluation_questions" not in ev and "manual_evaluation_questions" in root:
        ev["manual_evaluation_questions"] = root["manual_evaluation_questions"]
    return result_dict


def _ensure_root_fields(task_data: dict[str, Any], task_result: TaskResult) -> None:
    """Populate task-level root fields on first save (idempotent)."""
    if "task_type" not in task_data:
        task_data["task_type"] = task_result.task_type
    if "expected_answers" not in task_data:
        task_data["expected_answers"] = task_result.expected_answers
    if "expected_annotations" not in task_data:
        task_data["expected_annotations"] = task_result.expected_annotations
    if "tags" not in task_data:
        task_data["tags"] = task_result.metadata.get("tags", [])
    if "manual_evaluation_questions" not in task_data:
        task_data["manual_evaluation_questions"] = task_result.evaluation.get(
            "manual_evaluation_questions", []
        )


def _strip_root_fields_from_result_dict(result_dict: dict[str, Any]) -> dict[str, Any]:
    """Remove task-level fields from a result dict before persisting."""
    for key in _ROOT_FIELDS_IN_TASK_RESULT:
        result_dict.pop(key, None)
    md = result_dict.get("metadata")
    if md:
        for key in _ROOT_FIELDS_IN_METADATA:
            md.pop(key, None)
    ev = result_dict.get("evaluation")
    if ev:
        for key in _ROOT_FIELDS_IN_EVALUATION:
            ev.pop(key, None)
    return result_dict


# ======================================================================
# Entry lookup / upsert helpers (operate on task_data["task_results"])
# ======================================================================

def _find_entry_by_config_key(
    task_data: dict[str, Any],
    model_info: dict[str, Any],
    benchmark_config: dict[str, Any],
) -> dict[str, Any] | None:
    """Find an entry in task_data["task_results"] matching the config key."""
    target = _build_config_key(model_info, benchmark_config)
    for entry in task_data.get("task_results", []):
        if _build_config_key(entry.get("model_info", {}), entry.get("benchmark_config", {})) == target:
            return entry
    return None


def _upsert_entry(task_data: dict[str, Any], entry: dict[str, Any]) -> None:
    """Insert or replace an entry in task_data["task_results"] by config key."""
    target = _build_config_key(entry.get("model_info", {}), entry.get("benchmark_config", {}))
    entries = task_data.setdefault("task_results", [])
    for i, existing in enumerate(entries):
        if _build_config_key(existing.get("model_info", {}), existing.get("benchmark_config", {})) == target:
            entries[i] = entry
            return
    entries.append(entry)


class ResultManager:
    """
    Per-task result storage manager.

    Layout:
      results/runs/<run_id>.json               -- run-level index for fast listing
      results/<ds>/<chart>/<task>/results.json  -- all results for one task
      results/<ds>/<chart>/<task>/<id>/*.png    -- images per result
    """

    def __init__(self, results_dir: Path | str | None = None):
        if results_dir is None:
            self.results_dir = Path(__file__).parent.parent / "results"
        else:
            self.results_dir = Path(results_dir)
        self.results_dir.mkdir(parents=True, exist_ok=True)
        self._runs_dir.mkdir(parents=True, exist_ok=True)

        self._summary_cache: dict[str, RunSummary] = {}
        self._cache_run_ids: set[str] | None = None

    # ------------------------------------------------------------------
    # Path helpers
    # ------------------------------------------------------------------

    @property
    def _runs_dir(self) -> Path:
        return self.results_dir / "runs"

    def _get_run_index_path(self, run_id: str) -> Path:
        return self._runs_dir / f"{run_id}.json"

    def get_task_dir(self, dataset_id: str, chart_id: str, task_id: str) -> Path:
        return self.results_dir / dataset_id / chart_id / task_id

    def _get_task_results_path(self, dataset_id: str, chart_id: str, task_id: str) -> Path:
        return self.get_task_dir(dataset_id, chart_id, task_id) / "results.json"

    def get_chart_task_data(self, dataset_id: str, chart_id: str) -> list[dict[str, Any]]:
        """Return all task_data dicts for a chart by reading results.json files directly."""
        chart_dir = self.results_dir / dataset_id / chart_id
        if not chart_dir.is_dir():
            return []
        result = []
        for task_dir in sorted(chart_dir.iterdir()):
            if not task_dir.is_dir():
                continue
            task_data = self._load_task_results_file(dataset_id, chart_id, task_dir.name)
            if task_data.get("task_results"):
                result.append(task_data)
        return result

    def _sanitize_model_name(self, model_name: str) -> str:
        sanitized = re.sub(r'[/\\:*?"<>|]', '_', model_name)
        sanitized = re.sub(r'_+', '_', sanitized)
        return sanitized.strip('_')

    def _format_timestamp(self, dt: datetime) -> str:
        return dt.strftime("%Y-%m-%dT%H-%M-%S")

    def _generate_run_id(self, model_name: str, timestamp: datetime) -> str:
        return f"{self._sanitize_model_name(model_name)}_{self._format_timestamp(timestamp)}"

    # ------------------------------------------------------------------
    # Dedup: find existing matching result
    # ------------------------------------------------------------------

    def find_matching_task_result(
        self,
        dataset_id: str,
        chart_id: str,
        task_id: str,
        model_info: dict[str, Any],
        benchmark_config: dict[str, Any],
    ) -> dict[str, Any] | None:
        """
        Find an existing non-error task result matching the model and config.
        Returns the matching entry dict, or None.
        """
        task_data = self._load_task_results_file(dataset_id, chart_id, task_id)
        target_key = _build_config_key(model_info, benchmark_config)

        for entry in task_data.get("task_results", []):
            existing_key = _build_config_key(
                entry.get("model_info", {}),
                entry.get("benchmark_config", {}),
            )
            if existing_key != target_key:
                continue
            if entry.get("result", {}).get("evaluation", {}).get("error"):
                continue
            _merge_root_into_result(task_data, entry.get("result", {}))
            return entry

        return None

    # ------------------------------------------------------------------
    # Task-level results.json helpers
    # ------------------------------------------------------------------

    def _load_task_results_file(self, dataset_id: str, chart_id: str, task_id: str) -> dict[str, Any]:
        path = self._get_task_results_path(dataset_id, chart_id, task_id)
        if not path.exists():
            return {"dataset_id": dataset_id, "chart_id": chart_id, "task_id": task_id, "task_results": []}
        try:
            return load_json_file(path)
        except (JSONParseError, OSError):
            return {"dataset_id": dataset_id, "chart_id": chart_id, "task_id": task_id, "task_results": []}

    def _save_task_results_file(self, dataset_id: str, chart_id: str, task_id: str, data: dict[str, Any]) -> None:
        path = self._get_task_results_path(dataset_id, chart_id, task_id)
        path.parent.mkdir(parents=True, exist_ok=True)
        with open(path, "w") as f:
            json.dump(data, f, indent=2)

    def _build_entry(
        self,
        model_info: dict[str, Any],
        benchmark_config: dict[str, Any],
        task_result: TaskResult,
    ) -> dict[str, Any]:
        """Build an entry for the task_results array."""
        vlm_evaluations = task_result.metadata.get("_vlm_evaluations", [])

        annotation_images = task_result.metadata.get("annotation_images", {})
        images: dict[str, Any] = {}
        for key in ("annotated", "original", "diff"):
            if key in annotation_images:
                images[key] = annotation_images[key]
        if "input_images" in annotation_images:
            images["input_images"] = annotation_images["input_images"]

        result_dict = _strip_root_fields_from_result_dict(task_result.to_dict())
        bc = {k: v for k, v in benchmark_config.items() if k not in _BENCHMARK_CONFIG_RUN_ONLY}

        return {
            "model_info": model_info,
            "benchmark_config": bc,
            "result": result_dict,
            "images": images,
            "vlm_evaluations": vlm_evaluations,
        }

    # ------------------------------------------------------------------
    # Run index helpers
    # ------------------------------------------------------------------

    def _build_run_index(self, run: BenchmarkRun) -> dict[str, Any]:
        tasks: list[dict[str, str]] = []
        for cr in run.chart_results:
            for tr in cr.task_results:
                tasks.append({
                    "dataset_id": cr.dataset_id or "unknown",
                    "chart_id": cr.chart_id,
                    "task_id": tr.task_id,
                })
        return {
            "run_id": run.run_id,
            "timestamp": run.timestamp,
            "duration_seconds": run.duration_seconds,
            "model_info": run.model_info,
            "benchmark_config": run.benchmark_config,
            "summary": run.summary.to_dict(),
            "status": "completed",
            "vlm_judges": [],
            "tasks": tasks,
        }

    def _save_run_index(self, run_id: str, data: dict[str, Any]) -> None:
        path = self._get_run_index_path(run_id)
        path.parent.mkdir(parents=True, exist_ok=True)
        with open(path, "w") as f:
            json.dump(data, f, indent=2)

    def _load_run_index(self, run_id: str) -> dict[str, Any]:
        path = self._get_run_index_path(run_id)
        if not path.exists():
            raise RunNotFoundError(f"Run not found: {run_id}")
        return load_json_file(path)

    # ------------------------------------------------------------------
    # Save / Load
    # ------------------------------------------------------------------

    def save_run(self, run: BenchmarkRun) -> None:
        """
        Save a benchmark run:
        1. Upsert each task result into its per-task results.json.
        2. Write the run index to runs/<run_id>.json.
        3. Compute VLM judge summaries from carried-over evaluations.
        """
        all_vlm_evals: list[dict[str, Any]] = []

        for chart_result in run.chart_results:
            dataset_id = chart_result.dataset_id or "unknown"
            chart_id = chart_result.chart_id
            for task_result in chart_result.task_results:
                task_id = task_result.task_id
                task_data = self._load_task_results_file(dataset_id, chart_id, task_id)
                _ensure_root_fields(task_data, task_result)
                entry = self._build_entry(run.model_info, run.benchmark_config, task_result)
                _upsert_entry(task_data, entry)
                self._save_task_results_file(dataset_id, chart_id, task_id, task_data)
                all_vlm_evals.extend(entry.get("vlm_evaluations", []))

        run_index = self._build_run_index(run)
        run_index["vlm_judges"] = _summarise_vlm_judges(all_vlm_evals)
        self._save_run_index(run.run_id, run_index)
        self._invalidate_cache()

    def save_task_result(
        self,
        run: BenchmarkRun,
        dataset_id: str,
        chart_id: str,
        task_result: TaskResult,
    ) -> None:
        """Save/update a single task result and refresh the run index."""
        task_id = task_result.task_id
        task_data = self._load_task_results_file(dataset_id, chart_id, task_id)
        _ensure_root_fields(task_data, task_result)
        entry = self._build_entry(run.model_info, run.benchmark_config, task_result)
        _upsert_entry(task_data, entry)
        self._save_task_results_file(dataset_id, chart_id, task_id, task_data)

        run_index_path = self._get_run_index_path(run.run_id)
        if run_index_path.exists():
            run_index = load_json_file(run_index_path)
            run_index["summary"] = run.summary.to_dict()
            self._save_run_index(run.run_id, run_index)
        else:
            self._save_run_index(run.run_id, self._build_run_index(run))
        self._invalidate_cache()

    # ------------------------------------------------------------------
    # Incremental save (used during benchmark runs)
    # ------------------------------------------------------------------

    def init_run_index(
        self,
        run_id: str,
        timestamp: str,
        model_info: dict[str, Any],
        benchmark_config: dict[str, Any],
    ) -> None:
        """Create the run index at the start of a benchmark run."""
        run_index = {
            "run_id": run_id,
            "timestamp": timestamp,
            "duration_seconds": 0.0,
            "model_info": model_info,
            "benchmark_config": benchmark_config,
            "summary": BenchmarkSummary(
                total_tasks=0, total_correct=0, accuracy=0.0,
                total_score=0.0, max_possible_score=0.0, score_percentage=0.0,
                total_charts=0,
            ).to_dict(),
            "status": "running",
            "vlm_judges": [],
            "tasks": [],
        }
        self._save_run_index(run_id, run_index)

    def save_task_incremental(
        self,
        model_info: dict[str, Any],
        benchmark_config: dict[str, Any],
        run_id: str,
        dataset_id: str,
        chart_id: str,
        task_result: TaskResult,
    ) -> list[dict[str, Any]]:
        """Save a single task result to disk and register it in the run index.

        Returns the VLM evaluations carried over (if any).
        """
        task_id = task_result.task_id
        task_data = self._load_task_results_file(dataset_id, chart_id, task_id)
        _ensure_root_fields(task_data, task_result)
        entry = self._build_entry(model_info, benchmark_config, task_result)
        _upsert_entry(task_data, entry)
        self._save_task_results_file(dataset_id, chart_id, task_id, task_data)

        run_index = self._load_run_index(run_id)
        run_index.setdefault("tasks", []).append({
            "dataset_id": dataset_id,
            "chart_id": chart_id,
            "task_id": task_id,
        })
        self._save_run_index(run_id, run_index)
        self._invalidate_cache()
        return entry.get("vlm_evaluations", [])

    def finalize_run(
        self,
        run_id: str,
        summary: BenchmarkSummary,
        duration_seconds: float,
        status: str = "completed",
        vlm_judges: list[dict[str, Any]] | None = None,
    ) -> None:
        """Update the run index with final summary, duration, and status."""
        try:
            run_index = self._load_run_index(run_id)
        except RunNotFoundError:
            return
        run_index["summary"] = summary.to_dict()
        run_index["duration_seconds"] = duration_seconds
        run_index["status"] = status
        if vlm_judges is not None:
            run_index["vlm_judges"] = vlm_judges
        self._save_run_index(run_id, run_index)
        self._invalidate_cache()

    def get_run(self, run_id: str) -> BenchmarkRun:
        """
        Reconstruct a BenchmarkRun from the run index + per-task results.
        """
        run_index = self._load_run_index(run_id)
        run_mi = run_index.get("model_info", {})
        run_bc = run_index.get("benchmark_config", {})

        tasks_by_key: dict[tuple[str, str], list[TaskResult]] = {}
        chart_meta: dict[tuple[str, str], dict[str, Any]] = {}

        for task_ref in run_index.get("tasks", []):
            ds = task_ref["dataset_id"]
            cid = task_ref["chart_id"]
            tid = task_ref["task_id"]

            task_data = self._load_task_results_file(ds, cid, tid)
            entry = _find_entry_by_config_key(task_data, run_mi, run_bc)
            if entry is None:
                continue

            result_dict = entry.get("result", {})
            _merge_root_into_result(task_data, result_dict)
            images = entry.get("images", {})
            vlm_evals = entry.get("vlm_evaluations", [])
            md = dict(result_dict.get("metadata", {}))
            if images:
                md["annotation_images"] = images
            if vlm_evals:
                md["vlm_evaluations"] = vlm_evals
            result_dict["metadata"] = md

            task_result = TaskResult.from_dict(result_dict)
            key = (ds, cid)
            tasks_by_key.setdefault(key, []).append(task_result)

            if key not in chart_meta:
                chart_meta[key] = {
                    "chart_type": "",
                    "description": "",
                    "chart_descriptions": [],
                }

        chart_results = []
        for (ds, cid), trs in tasks_by_key.items():
            meta = chart_meta[(ds, cid)]
            chart_results.append(ChartResult(
                chart_id=cid,
                chart_type=meta["chart_type"],
                task_results=trs,
                dataset_id=ds,
                description=meta["description"],
                chart_descriptions=meta["chart_descriptions"],
            ))

        return BenchmarkRun(
            run_id=run_index["run_id"],
            timestamp=run_index.get("timestamp", ""),
            duration_seconds=run_index.get("duration_seconds", 0.0),
            model_info=run_mi,
            benchmark_config=run_bc,
            summary=BenchmarkSummary.from_dict(run_index.get("summary", {})),
            chart_results=chart_results,
        )

    def get_latest_run(self) -> BenchmarkRun | None:
        runs = self.list_runs()
        if not runs:
            return None
        return self.get_run(runs[0].run_id)

    # ------------------------------------------------------------------
    # Listing
    # ------------------------------------------------------------------

    def _load_run_summary(self, run_id: str, data: dict[str, Any]) -> RunSummary | None:
        try:
            model_info = data.get("model_info", {})
            summary_data = data.get("summary", {})
            config = data.get("benchmark_config") or {}
            vlm_judges = data.get("vlm_judges") if isinstance(data.get("vlm_judges"), list) else None
            task_list = data.get("tasks", [])
            chart_ids = {t["chart_id"] for t in task_list if "chart_id" in t}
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
                charts_count=len(chart_ids),
                filename=f"{data['run_id']}.json",
                dataset_ids=config.get("dataset_ids"),
                vlm_judges=vlm_judges or None,
                input_types=config.get("input_types"),
                output_type=config.get("output_type"),
                chart_description_levels=config.get("chart_description_levels"),
                prompt_level=config.get("prompt_level"),
                status=data.get("status", "completed"),
            )
        except (KeyError, TypeError) as e:
            warnings.warn(f"Error reading run index for {run_id}: {e}")
            return None

    def _refresh_cache(self) -> None:
        if not self._runs_dir.exists():
            self._cache_run_ids = set()
            return

        current_ids: set[str] = set()
        for item in self._runs_dir.iterdir():
            if item.suffix == ".json":
                current_ids.add(item.stem)

        if self._cache_run_ids == current_ids:
            return

        stale = set(self._summary_cache) - current_ids
        for rid in stale:
            del self._summary_cache[rid]

        new = current_ids - set(self._summary_cache)
        for rid in new:
            try:
                data = load_json_file(self._runs_dir / f"{rid}.json")
                summary = self._load_run_summary(rid, data)
                if summary is not None:
                    self._summary_cache[rid] = summary
            except (JSONParseError, OSError) as e:
                warnings.warn(f"Error reading run index {rid}: {e}")

        self._cache_run_ids = current_ids

    def _invalidate_cache(self) -> None:
        self._summary_cache.clear()
        self._cache_run_ids = None

    def list_runs(
        self,
        model_name: str | None = None,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
        min_accuracy: float | None = None,
        limit: int | None = None,
    ) -> list[RunSummary]:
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

    def _iter_dataset_ids(self) -> list[str]:
        """List dataset directory names, excluding the runs index directory."""
        return [
            d.name for d in self.results_dir.iterdir()
            if d.is_dir() and d.name != "runs"
        ]

    def get_runs_for_chart(
        self,
        chart_id: str,
        dataset_id: str | None = None,
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        """
        Get all runs that contain results for a specific chart.
        Scans run indexes and loads per-task entries by config key.
        """
        if dataset_id:
            dataset_ids = [dataset_id]
        else:
            dataset_ids = self._iter_dataset_ids()

        self._refresh_cache()
        runs_map: dict[str, dict[str, Any]] = {}

        for run_id, summary in self._summary_cache.items():
            try:
                run_index = self._load_run_index(run_id)
            except RunNotFoundError:
                continue

            run_mi = run_index.get("model_info", {})
            run_bc = run_index.get("benchmark_config", {})

            task_refs = [
                t for t in run_index.get("tasks", [])
                if t.get("chart_id") == chart_id and t.get("dataset_id") in dataset_ids
            ]
            if not task_refs:
                continue

            runs_map[run_id] = {
                "run_id": run_id,
                "model_info": run_mi,
                "timestamp": run_index.get("timestamp", ""),
                "duration_seconds": run_index.get("duration_seconds", 0.0),
                "dataset_id": task_refs[0]["dataset_id"],
                "vlm_judges": run_index.get("vlm_judges", []),
                "chart_result": {
                    "chart_id": chart_id,
                    "chart_type": "",
                    "description": "",
                    "chart_descriptions": [],
                    "task_results": [],
                },
            }

            for tref in task_refs:
                ds = tref["dataset_id"]
                tid = tref["task_id"]
                task_data = self._load_task_results_file(ds, chart_id, tid)
                entry = _find_entry_by_config_key(task_data, run_mi, run_bc)
                if entry is None:
                    continue
                result_dict = dict(entry.get("result", {}))
                _merge_root_into_result(task_data, result_dict)
                images = entry.get("images", {})
                if images:
                    md = dict(result_dict.get("metadata", {}))
                    md["annotation_images"] = images
                    result_dict["metadata"] = md
                runs_map[run_id]["chart_result"]["task_results"].append(result_dict)

        runs = sorted(runs_map.values(), key=lambda x: x["timestamp"], reverse=True)
        if limit is not None:
            runs = runs[:limit]
        return runs

    # ------------------------------------------------------------------
    # VLM Judge
    # ------------------------------------------------------------------

    def append_vlm_judge(
        self,
        run_id: str,
        judge_model: dict[str, Any],
        task_scores: list[dict[str, Any]],
        summary: dict[str, Any],
    ) -> None:
        """
        Embed VLM evaluations into each task's results.json and
        update the run index with a judge summary entry.
        """
        try:
            run_index = self._load_run_index(run_id)
        except RunNotFoundError:
            return

        run_mi = run_index.get("model_info", {})
        run_bc = run_index.get("benchmark_config", {})

        scores_by_task: dict[tuple[str, str], dict] = {}
        for ts in task_scores:
            key = (ts.get("chart_id", ""), ts.get("task_id", ""))
            scores_by_task[key] = ts

        for task_ref in run_index.get("tasks", []):
            ds = task_ref["dataset_id"]
            cid = task_ref["chart_id"]
            tid = task_ref["task_id"]
            score_entry = scores_by_task.get((cid, tid))
            if score_entry is None:
                continue
            if score_entry.get("reused"):
                continue
            task_data = self._load_task_results_file(ds, cid, tid)
            entry = _find_entry_by_config_key(task_data, run_mi, run_bc)
            if entry is None:
                continue
            vlm_eval = {
                "judge_model": judge_model,
                "scores": score_entry.get("scores", {}),
                "weighted_score": score_entry.get("weighted_score", 0.0),
                "max_score": score_entry.get("max_score", 0),
                "explanation": score_entry.get("explanation", ""),
                "issues": score_entry.get("issues", []),
            }
            entry.setdefault("vlm_evaluations", []).append(vlm_eval)
            self._save_task_results_file(ds, cid, tid, task_data)

        judge_entry = {
            "provider": judge_model.get("provider"),
            "model_name": judge_model.get("model_name"),
            "average_score": summary.get("average_score"),
            "timestamp": judge_model.get("timestamp"),
        }
        vlm_judges = run_index.get("vlm_judges")
        if not isinstance(vlm_judges, list):
            vlm_judges = []
        vlm_judges.append(judge_entry)
        run_index["vlm_judges"] = vlm_judges
        self._save_run_index(run_id, run_index)
        self._invalidate_cache()

    def append_vlm_eval_to_task(
        self,
        dataset_id: str,
        chart_id: str,
        task_id: str,
        model_info: dict[str, Any],
        benchmark_config: dict[str, Any],
        vlm_eval: dict[str, Any],
    ) -> None:
        """Append a single VLM evaluation to a task's entry."""
        task_data = self._load_task_results_file(dataset_id, chart_id, task_id)
        entry = _find_entry_by_config_key(task_data, model_info, benchmark_config)
        if entry is None:
            return
        entry.setdefault("vlm_evaluations", []).append(vlm_eval)
        self._save_task_results_file(dataset_id, chart_id, task_id, task_data)

    def get_vlm_judges_for_run(self, run_id: str) -> list[dict[str, Any]]:
        """Return VLM judge summary entries from the run index."""
        try:
            run_index = self._load_run_index(run_id)
        except RunNotFoundError:
            return []
        return run_index.get("vlm_judges", [])

    def get_vlm_evaluations_for_task(
        self,
        dataset_id: str,
        chart_id: str,
        task_id: str,
        model_info: dict[str, Any],
        benchmark_config: dict[str, Any],
    ) -> list[dict[str, Any]]:
        """Return VLM evaluations for a task entry matching the given config."""
        task_data = self._load_task_results_file(dataset_id, chart_id, task_id)
        entry = _find_entry_by_config_key(task_data, model_info, benchmark_config)
        if entry is None:
            return []
        return entry.get("vlm_evaluations", [])

    # ------------------------------------------------------------------
    # Create run (compute summary)
    # ------------------------------------------------------------------

    def create_run(
        self,
        model_info: dict[str, Any],
        benchmark_config: dict[str, Any],
        chart_results: list[ChartResult],
        start_time: datetime,
        end_time: datetime,
        run_id: str | None = None,
    ) -> BenchmarkRun:
        model_name = model_info.get("model_name", "unknown")
        if run_id is None:
            run_id = self._generate_run_id(model_name, start_time)
        duration = (end_time - start_time).total_seconds()
        summary = self.compute_summary(chart_results)
        return BenchmarkRun(
            run_id=run_id,
            timestamp=start_time.isoformat(),
            duration_seconds=duration,
            model_info=model_info,
            benchmark_config=benchmark_config,
            summary=summary,
            chart_results=chart_results,
        )

    def find_error_results(self) -> list[dict[str, Any]]:
        """Scan all task results.json files and return entries that contain errors."""
        errors: list[dict[str, Any]] = []
        for results_file in self.results_dir.rglob("results.json"):
            if "runs" in results_file.parts:
                continue
            try:
                task_data = load_json_file(results_file)
            except (JSONParseError, OSError):
                continue
            dataset_id = task_data.get("dataset_id", "")
            chart_id = task_data.get("chart_id", "")
            task_id = task_data.get("task_id", "")
            for idx, entry in enumerate(task_data.get("task_results", [])):
                result = entry.get("result", {})
                evaluation = result.get("evaluation", {})
                metadata = result.get("metadata", {})
                eval_error = evaluation.get("error", "")
                meta_error = metadata.get("error", "")
                if eval_error or meta_error:
                    mi = entry.get("model_info", {})
                    bc = entry.get("benchmark_config", {})
                    errors.append({
                        "dataset_id": dataset_id,
                        "chart_id": chart_id,
                        "task_id": task_id,
                        "index": idx,
                        "model_name": mi.get("model_name", "unknown"),
                        "model_type": mi.get("model_type", ""),
                        "input_types": bc.get("input_types", []),
                        "output_type": bc.get("output_type", ""),
                        "prompt_level": bc.get("prompt_level", ""),
                        "eval_error": eval_error,
                        "meta_error": meta_error,
                        "duration_seconds": result.get("duration_seconds", 0),
                    })
        return errors

    def remove_error_result(
        self,
        dataset_id: str,
        chart_id: str,
        task_id: str,
        index: int,
    ) -> bool:
        """Remove a specific task result entry by index. Returns True if removed."""
        task_data = self._load_task_results_file(dataset_id, chart_id, task_id)
        entries = task_data.get("task_results", [])
        if index < 0 or index >= len(entries):
            return False
        entries.pop(index)
        self._save_task_results_file(dataset_id, chart_id, task_id, task_data)
        return True

    def compute_summary(self, chart_results: list[ChartResult]) -> BenchmarkSummary:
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
                score, max_score, source = task_result.get_effective_score()
                if source != "none":
                    tasks_counted += 1
                    total_score += score
                    max_possible_score += max_score
                    if source == "manual":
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

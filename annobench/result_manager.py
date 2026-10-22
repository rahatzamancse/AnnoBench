"""
Result Manager for AnnoBench.

Per-task storage model: results are stored under
  results/<dataset_id>/<chart_id>/<task_id>/results.json
with rasters in
  results/<dataset_id>/<chart_id>/<task_id>/<rasters_id>/*.png

A lightweight run index lives under results/runs/<run_id>.json
for fast run listing without scanning every task file.

Task-level fields (task_type, expected_answers, expected_annotations,
tags, manual_evaluation_questions) are stored at the root of
results.json.  Per-entry data is stored in a "task_results" array,
each entry identified by its (model_info, benchmark_config) pair.
"""

import json
import os
import re
import tempfile
import threading
import uuid
import warnings
from dataclasses import dataclass, field, asdict
from datetime import datetime
from pathlib import Path
from typing import Any

from annobench.result_health import RENDER_MODEL, classify_entry, entry_error_message, is_reusable
from annobench.json_utils import load_json_file, JSONParseError
from annobench.scoring_rubrics import complete_scores


def latest_vlm_scores(vlm_evaluations: Any, task_type: str) -> dict[str, float] | None:
    """Raw rubric scores of the most recent VLM evaluation that scored every dimension."""
    valid = [
        (str((ev.get("judge_model") or {}).get("timestamp") or ""), i, scores)
        for i, ev in enumerate(vlm_evaluations or [])
        if isinstance(ev, dict) and (scores := complete_scores(ev.get("scores"), task_type)) is not None
    ]
    return max(valid)[2] if valid else None


def has_vlm_evaluation(vlm_evaluations: Any, task_type: str, judge_model_name: str) -> bool:
    """Whether *judge_model_name* already scored every rubric dimension."""
    return any(
        isinstance(ev, dict)
        and (ev.get("judge_model") or {}).get("model_name") == judge_model_name
        and complete_scores(ev.get("scores"), task_type) is not None
        for ev in vlm_evaluations or []
    )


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
    manual_evaluations: dict[str, dict[str, Any]] | None = None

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
            "manual_evaluations": self.manual_evaluations,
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
            manual_evaluations=data.get("manual_evaluations"),
        )

    def get_effective_rubric_scores(self) -> tuple[dict[str, float], str]:
        """
        Return per-rubric-dimension normalized (0-1) scores and their source.
        Priority: manual > VLM judge (latest complete evaluation) > automatic > none.
        For manual evaluations, scores are averaged across all participants.
        Returns ({keyword: normalized_score, ...}, source).
        """
        from annobench.scoring_rubrics import get_max_scores_by_keyword, get_keywords

        max_by_kw = get_max_scores_by_keyword(self.task_type)

        # 1. Manual evaluations (averaged across all participants)
        if self.manual_evaluations:
            kw_sums: dict[str, float] = {}
            kw_counts: dict[str, int] = {}
            for participant_eval in self.manual_evaluations.values():
                mer = participant_eval.get("manual_evaluation_results")
                if not mer:
                    continue
                responses = mer.get("responses", [])
                for resp in responses:
                    qid = resp.get("question_id", "")
                    raw_val = resp.get("value")
                    if raw_val is None:
                        continue
                    for kw, max_s in max_by_kw.items():
                        if qid == kw.lower().replace(" ", "_"):
                            try:
                                normalized = float(raw_val) / max_s if max_s > 0 else 0.0
                                kw_sums[kw] = kw_sums.get(kw, 0.0) + normalized
                                kw_counts[kw] = kw_counts.get(kw, 0) + 1
                            except (TypeError, ValueError):
                                pass
                            break
            if kw_sums:
                scores: dict[str, float] = {
                    kw: kw_sums[kw] / kw_counts[kw] for kw in kw_sums
                }
                return scores, "manual"

        # 2. VLM judge (most recent evaluation with a complete set of scores)
        judged = latest_vlm_scores(self.metadata.get("vlm_evaluations"), self.task_type)
        if judged is not None:
            return {kw: judged[kw] / max_s if max_s > 0 else 0.0 for kw, max_s in max_by_kw.items()}, "vlm_judge"

        # 3. Automatic evaluation
        if self.evaluation and not self.evaluation.get("error"):
            if not self.evaluation.get("manual_evaluation_required", False):
                eval_score = self.evaluation.get("score", 0.0)
                keywords = get_keywords(self.task_type)
                if keywords:
                    return {keywords[0]: float(eval_score)}, "automatic"

        return {}, "none"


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
    total_charts: int
    qa_tasks: int = 0
    annotation_tasks: int = 0
    errors: int = 0
    rubric_averages: dict[str, float] = field(default_factory=dict)
    rubric_counts: dict[str, int] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "BenchmarkSummary":
        return cls(
            total_tasks=data.get("total_tasks", 0),
            total_charts=data.get("total_charts", 0),
            qa_tasks=data.get("qa_tasks", 0),
            annotation_tasks=data.get("annotation_tasks", 0),
            errors=data.get("errors", 0),
            rubric_averages=data.get("rubric_averages", {}),
            rubric_counts=data.get("rubric_counts", {}),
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


@dataclass
class RunSummary:
    run_id: str
    timestamp: str
    duration_seconds: float
    model_name: str
    model_type: str
    total_tasks: int
    charts_count: int
    filename: str
    rubric_averages: dict[str, float] = field(default_factory=dict)
    rubric_counts: dict[str, int] = field(default_factory=dict)
    dataset_ids: list[str] | None = None
    input_types: list[str] | None = None
    output_type: str | None = None
    chart_description_levels: list[str] | None = None
    prompt_level: str | None = None
    status: str = "completed"
    model_names: list[str] = field(default_factory=list)
    task_keys: list[list[str]] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


# ======================================================================
# Unified matching keys (mirrored in frontend #lib/utils.ts)
# ======================================================================

_SUB_RUN_SUFFIX_RE = re.compile(r"_m\d+$")


def batch_run_id_of(sub_run_id: str) -> str:
    """Batch run id of a per-model sub-run id (``<batch>_m<index>``)."""
    return _SUB_RUN_SUFFIX_RE.sub("", sub_run_id)


def chart_key(dataset_id: str, chart_id: str) -> tuple[str, str]:
    """Canonical identity for a chart: (dataset_id, chart_id)."""
    return (dataset_id, chart_id)


def task_key(dataset_id: str, chart_id: str, task_id: str) -> tuple[str, str, str]:
    """Canonical identity for a task: (dataset_id, chart_id, task_id)."""
    return (dataset_id, chart_id, task_id)


def task_result_key(
    dataset_id: str,
    chart_id: str,
    task_id: str,
    model_name: str,
    input_types: list[str] | tuple[str, ...],
    output_type: str,
    prompt_level: str,
    chart_description_levels: list[str] | tuple[str, ...],
) -> tuple:
    """Canonical identity for a task result across the whole project.

    Matches by: (dataset_id, chart_id, task_id, model_name,
    input_types (sorted set), output_type, prompt_level,
    chart_description_levels (sorted set)).
    """
    return (
        dataset_id,
        chart_id,
        task_id,
        model_name,
        tuple(sorted(input_types)),
        output_type,
        prompt_level,
        tuple(sorted(chart_description_levels)),
    )


# ======================================================================
# Internal config key (per-task-file entry dedup, includes temperature)
# ======================================================================

def _build_config_key(model_info: dict[str, Any], benchmark_config: dict[str, Any]) -> tuple:
    """Build a hashable key from model and benchmark configuration for dedup matching.

    Only includes fields that semantically affect the task output:
    model identity, generation parameters, and benchmark configuration.
    Excludes model capability flags (supports_vision, supports_raster_generation)
    that may change between code versions without affecting the task,
    and operational limits (max_tokens, raster_generation_quality).
    """
    mi = model_info or {}
    config = mi.get("config") or {}
    bc = benchmark_config or {}
    return (
        mi.get("model_name", ""),
        config.get("temperature"),
        config.get("raster_generation_model", ""),
        tuple(sorted(bc.get("input_types") or ["vegalite"])),
        bc.get("output_type", "d3"),
        bc.get("prompt_level", "Execution"),
        tuple(sorted(bc.get("chart_description_levels") or [])),
        bc.get("playground_prompt_digest") or "",
    )


def _model_infos_from_run_index(run_index: dict[str, Any]) -> list[dict[str, Any]]:
    """Models participating in the run (from the run index only; tasks do not repeat this)."""
    mi_root = run_index.get("model_info") or {}
    models_info = mi_root.get("models_info")
    if models_info:
        return [dict(x) for x in models_info if x]
    if mi_root.get("model_name"):
        return [dict(mi_root)]
    return []


def _expand_batch_task_index_entries(run_index: dict[str, Any]) -> list[dict[str, Any]]:
    """Expand to one dict per (dataset, chart, task, model) using run-level model_info."""
    tasks = run_index.get("tasks", [])
    mis = _model_infos_from_run_index(run_index)
    out: list[dict[str, Any]] = []
    for t in tasks:
        ds = t["dataset_id"]
        cid = t["chart_id"]
        tid = t["task_id"]
        if mis:
            for mi in mis:
                out.append({"dataset_id": ds, "chart_id": cid, "task_id": tid, "model_info": dict(mi)})
        else:
            out.append({"dataset_id": ds, "chart_id": cid, "task_id": tid, "model_info": {}})
    return out


def _task_refs_for_run_side_effects(run_index: dict[str, Any]) -> list[dict[str, Any]]:
    """Refs with model_info for delete_run / clear_run_evaluations."""
    return _expand_batch_task_index_entries(run_index)


# ======================================================================
# Task-level root field helpers
# ======================================================================

_ROOT_FIELDS_IN_TASK_RESULT = ("task_id", "task_type", "expected_answers", "expected_annotations")
_ROOT_FIELDS_IN_METADATA = ("tags", "_vlm_evaluations")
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
        from annobench.evaluators import ManualEvaluator
        evaluator = ManualEvaluator.from_task_metadata(
            task_result.metadata, task_result.evaluation, task_result.task_type,
        )
        task_data["manual_evaluation_questions"] = evaluator.get_questions()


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
        ev.pop("manual_evaluation_questions", None)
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
      results/<ds>/<chart>/<task>/<id>/*.png    -- rasters per result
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

        self._file_locks: dict[Path, threading.Lock] = {}
        self._file_locks_guard = threading.Lock()

        self._batch_index_locks: dict[str, threading.Lock] = {}
        self._batch_locks_guard = threading.Lock()

    def _get_file_lock(self, path: Path) -> threading.Lock:
        """Return a per-path lock, creating one on first access."""
        with self._file_locks_guard:
            if path not in self._file_locks:
                self._file_locks[path] = threading.Lock()
            return self._file_locks[path]

    @staticmethod
    def _atomic_json_write(path: Path, data: dict[str, Any]) -> None:
        """Write JSON to *path* atomically via a temp file + os.replace."""
        fd, tmp_path = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
        try:
            with os.fdopen(fd, "w") as f:
                json.dump(data, f, indent=2)
            os.replace(tmp_path, path)
        except BaseException:
            try:
                os.unlink(tmp_path)
            except OSError:
                pass
            raise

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

    def get_result_counts_by_chart(self, dataset_id: str) -> dict[str, dict[str, int]]:
        """Return {chart_id: {results, manual_evaluations}} for every chart with results."""
        ds_dir = self.results_dir / dataset_id
        if not ds_dir.is_dir():
            return {}
        counts: dict[str, dict[str, int]] = {}
        for chart_dir in ds_dir.iterdir():
            if not chart_dir.is_dir():
                continue
            chart_id = chart_dir.name
            total_results = 0
            total_manual = 0
            for task_dir in chart_dir.iterdir():
                if not task_dir.is_dir():
                    continue
                results_file = task_dir / "results.json"
                if not results_file.exists():
                    continue
                try:
                    task_data = load_json_file(results_file)
                    for entry in task_data.get("task_results", []):
                        total_results += 1
                        manual_evals = entry.get("result", {}).get("manual_evaluations")
                        if manual_evals:
                            total_manual += len(manual_evals)
                except (JSONParseError, OSError):
                    continue
            if total_results > 0:
                counts[chart_id] = {"results": total_results, "manual_evaluations": total_manual}
        return counts

    def _sanitize_model_name(self, model_name: str) -> str:
        sanitized = re.sub(r'[/\\:*?"<>|]', '_', model_name)
        sanitized = re.sub(r'_+', '_', sanitized)
        return sanitized.strip('_')

    def _format_timestamp(self, dt: datetime) -> str:
        return dt.strftime("%Y-%m-%dT%H-%M-%S")

    def _generate_run_id(self, model_name: str, timestamp: datetime) -> str:
        return f"{self._sanitize_model_name(model_name)}_{self._format_timestamp(timestamp)}"

    def generate_batch_run_id(self, timestamp: datetime) -> str:
        return f"batch_{self._format_timestamp(timestamp)}_{uuid.uuid4().hex[:8]}"

    def _batch_lock(self, batch_run_id: str) -> threading.Lock:
        with self._batch_locks_guard:
            if batch_run_id not in self._batch_index_locks:
                self._batch_index_locks[batch_run_id] = threading.Lock()
            return self._batch_index_locks[batch_run_id]

    def init_run_index(
        self,
        batch_run_id: str,
        timestamp: str,
        benchmark_config: dict[str, Any],
        llm_configs: list[dict[str, Any]],
        parallel: bool,
    ) -> None:
        models_info: list[dict[str, Any]] = []
        for c in llm_configs:
            models_info.append({
                "provider": c.get("provider", ""),
                "model_name": c.get("model_name", ""),
            })
        display_names = [c.get("model_name", "?") for c in llm_configs]
        model_info = {
            "models_info": models_info,
            "model_name": " · ".join(display_names),
            "batch": True,
        }
        run_index: dict[str, Any] = {
            "run_id": batch_run_id,
            "batch": True,
            "parallel": parallel,
            "timestamp": timestamp,
            "duration_seconds": 0.0,
            "model_info": model_info,
            "benchmark_config": benchmark_config,
            "summary": BenchmarkSummary(
                total_tasks=0,
                total_charts=0,
                qa_tasks=0,
                annotation_tasks=0,
                errors=0,
                rubric_averages={},
                rubric_counts={},
            ).to_dict(),
            "status": "running",
            "tasks": [],
            "batch_expected_sub_runs": len(llm_configs),
            "batch_completed_sub_runs": 0,
            "sub_run_summaries": [],
        }
        self._save_run_index(batch_run_id, run_index)
        self._invalidate_cache()

    def register_batch_sub_model_info(
        self,
        batch_run_id: str,
        model_index: int,
        model_info: dict[str, Any],
    ) -> None:
        with self._batch_lock(batch_run_id):
            try:
                run_index = self._load_run_index(batch_run_id)
            except RunNotFoundError:
                return
            mi_root = run_index.setdefault("model_info", {})
            models_info = mi_root.setdefault("models_info", [])
            while len(models_info) <= model_index:
                models_info.append({})
            models_info[model_index] = dict(model_info)
            display = [m.get("model_name", "?") for m in models_info if m]
            mi_root["model_name"] = " · ".join(display)
            self._save_run_index(batch_run_id, run_index)

    def save_task_incremental(
        self,
        batch_run_id: str,
        model_info: dict[str, Any],
        benchmark_config: dict[str, Any],
        dataset_id: str,
        chart_id: str,
        task_result: TaskResult,
        *,
        sub_run_id: str | None = None,
    ) -> None:
        task_id = task_result.task_id
        path = self._get_task_results_path(dataset_id, chart_id, task_id)
        with self._get_file_lock(path):
            task_data = self._load_task_results_file(dataset_id, chart_id, task_id)
            _ensure_root_fields(task_data, task_result)
            entry = self._build_entry(
                model_info, benchmark_config, task_result, run_id=sub_run_id
            )
            _upsert_entry(task_data, entry)
            self._save_task_results_file(dataset_id, chart_id, task_id, task_data)

        with self._batch_lock(batch_run_id):
            run_index = self._load_run_index(batch_run_id)
            tasks = list(run_index.get("tasks", []))
            key3 = (dataset_id, chart_id, task_id)
            if not any(
                (t.get("dataset_id"), t.get("chart_id"), t.get("task_id")) == key3
                for t in tasks
            ):
                tasks.append({
                    "dataset_id": dataset_id,
                    "chart_id": chart_id,
                    "task_id": task_id,
                })
                run_index["tasks"] = tasks
                self._save_run_index(batch_run_id, run_index)

    def finalize_sub_run(
        self,
        batch_run_id: str,
        model_index: int,
        model_info: dict[str, Any],
        summary: BenchmarkSummary,
        duration_seconds: float,
        status: str,
    ) -> None:
        with self._batch_lock(batch_run_id):
            try:
                run_index = self._load_run_index(batch_run_id)
            except RunNotFoundError:
                return
            subs = run_index.setdefault("sub_run_summaries", [])
            while len(subs) <= model_index:
                subs.append({})
            subs[model_index] = {
                "model_info": dict(model_info),
                "summary": summary.to_dict(),
                "duration_seconds": duration_seconds,
                "status": status,
            }
            run_index["batch_completed_sub_runs"] = int(run_index.get("batch_completed_sub_runs", 0)) + 1
            expected = int(run_index.get("batch_expected_sub_runs", 0))
            done = run_index["batch_completed_sub_runs"]
            if done >= expected and expected > 0:
                agg = self._aggregate_batch_summaries(subs)
                run_index["summary"] = agg.to_dict()
                durs = [float(s.get("duration_seconds", 0.0)) for s in subs if s]
                if run_index.get("parallel"):
                    run_index["duration_seconds"] = max(durs) if durs else 0.0
                else:
                    run_index["duration_seconds"] = sum(durs)
                run_index["status"] = "completed"
                for s in subs:
                    if s.get("status") == "error":
                        run_index["status"] = "error"
                        break
                    if s.get("status") == "stopped":
                        run_index["status"] = "stopped"
                        break
            self._save_run_index(batch_run_id, run_index)
            self._invalidate_cache()

    def _aggregate_batch_summaries(self, sub_summaries: list[dict[str, Any]]) -> BenchmarkSummary:
        total_tasks = 0
        total_charts = 0
        errors = 0
        qa_tasks = 0
        annotation_tasks = 0
        rubric_sums: dict[str, float] = {}
        rubric_counts: dict[str, int] = {}
        for s in sub_summaries:
            if not s:
                continue
            sd = s.get("summary") or {}
            total_tasks += int(sd.get("total_tasks", 0))
            total_charts += int(sd.get("total_charts", 0))
            errors += int(sd.get("errors", 0))
            qa_tasks += int(sd.get("qa_tasks", 0))
            annotation_tasks += int(sd.get("annotation_tasks", 0))
            for kw, val in (sd.get("rubric_averages") or {}).items():
                cnt = (sd.get("rubric_counts") or {}).get(kw, 0)
                rubric_sums[kw] = rubric_sums.get(kw, 0.0) + float(val) * int(cnt)
                rubric_counts[kw] = rubric_counts.get(kw, 0) + int(cnt)
        rubric_averages: dict[str, float] = {}
        for kw, ssum in rubric_sums.items():
            c = rubric_counts.get(kw, 0)
            rubric_averages[kw] = ssum / c if c else 0.0
        return BenchmarkSummary(
            total_tasks=total_tasks,
            total_charts=total_charts,
            qa_tasks=qa_tasks,
            annotation_tasks=annotation_tasks,
            errors=errors,
            rubric_averages=rubric_averages,
            rubric_counts=rubric_counts,
        )

    def build_batch_run_rest_payload(self, run_id: str) -> dict[str, Any]:
        """Full REST shape for a run."""
        run_index = self._load_run_index(run_id)
        run_bc = run_index.get("benchmark_config", {})
        tasks = _expand_batch_task_index_entries(run_index)
        by_model: dict[tuple, list[dict[str, Any]]] = {}
        for tref in tasks:
            mi = tref.get("model_info") or {}
            key = _build_config_key(mi, run_bc)
            by_model.setdefault(key, []).append(tref)

        subs: list[dict[str, Any]] = list(run_index.get("sub_run_summaries") or [])
        mi_root = run_index.get("model_info") or {}
        placeholders: list[dict[str, Any]] = list(mi_root.get("models_info") or [])
        n_expected = int(run_index.get("batch_expected_sub_runs", 0))
        n = n_expected if n_expected > 0 else max(len(subs), len(by_model), len(placeholders), 1)

        def _summary_from_stored_sub(sd: dict[str, Any]) -> dict[str, Any]:
            tt = int(sd.get("total_tasks", 0))
            err = int(sd.get("errors", 0))
            return {
                "total_tasks": tt,
                "completed": tt - err,
                "errors": err,
                "qa_tasks": int(sd.get("qa_tasks", 0)),
                "annotation_tasks": int(sd.get("annotation_tasks", 0)),
                "rubric_averages": dict(sd.get("rubric_averages") or {}),
                "rubric_counts": dict(sd.get("rubric_counts") or {}),
                "tasks_pending_manual": 0,
            }

        model_runs: list[dict[str, Any]] = []
        all_flat: list[dict[str, Any]] = []
        for i in range(n):
            sub = subs[i] if i < len(subs) else {}
            smi = dict(sub.get("model_info") or {})
            if not smi.get("model_name") and i < len(placeholders):
                ph = placeholders[i]
                smi = {**smi, **ph}
            key = _build_config_key(smi, run_bc) if smi.get("model_name") else None
            refs = by_model.get(key, []) if key is not None else []

            chart_results = self._chart_results_from_task_refs(refs, run_bc)
            slice_results = self._flatten_chart_results_to_task_dicts(chart_results)
            display_mi = refs[0].get("model_info", smi) if refs else smi
            for row in slice_results:
                row["model_info"] = dict(display_mi)
                row["benchmark_config"] = dict(run_bc)
            if slice_results:
                sub_summary = self._summary_from_task_dicts(slice_results)
            elif sub.get("summary"):
                sub_summary = _summary_from_stored_sub(sub["summary"])
            else:
                sub_summary = self._summary_from_task_dicts([])

            model_runs.append({
                "run_id": f"{run_id}_m{i}",
                "model_info": display_mi,
                "summary": sub_summary,
                "results": slice_results,
            })
            all_flat.extend(slice_results)

        agg_summary = self._summary_from_task_dicts(all_flat)
        return {
            "run_id": run_id,
            "batch": True,
            "results": all_flat,
            "model_runs": model_runs,
            "summary": agg_summary,
            "model_info": run_index.get("model_info", {}),
            "timestamp": run_index.get("timestamp", ""),
            "duration_seconds": run_index.get("duration_seconds", 0.0),
            "benchmark_config": run_bc,
            "tasks_rerunning": [],
        }

    def _chart_results_from_task_refs(
        self,
        task_refs: list[dict[str, Any]],
        benchmark_config: dict[str, Any],
    ) -> list[ChartResult]:
        tasks_by_key: dict[tuple[str, str], list[TaskResult]] = {}
        chart_meta: dict[tuple[str, str], dict[str, Any]] = {}

        for task_ref in task_refs:
            ds = task_ref["dataset_id"]
            cid = task_ref["chart_id"]
            tid = task_ref["task_id"]
            mi = task_ref.get("model_info") or {}

            task_data = self._load_task_results_file(ds, cid, tid)
            entry = _find_entry_by_config_key(task_data, mi, benchmark_config)
            if entry is None:
                continue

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

            task_result = TaskResult.from_dict(result_dict)
            key = (ds, cid)
            tasks_by_key.setdefault(key, []).append(task_result)

            if key not in chart_meta:
                chart_meta[key] = {
                    "chart_type": "",
                    "description": "",
                    "chart_descriptions": [],
                }

        chart_results: list[ChartResult] = []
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
        return chart_results

    def _flatten_chart_results_to_task_dicts(self, chart_results: list[ChartResult]) -> list[dict[str, Any]]:
        """Match api._format_task_results_from_chart_result output shape."""
        out: list[dict[str, Any]] = []
        questions_cache: dict[tuple[str, str, str], list[dict[str, Any]]] = {}

        def manual_questions_for(ds: str, chart_id: str, task_id: str) -> list[dict[str, Any]]:
            key = (ds, chart_id, task_id)
            if key not in questions_cache:
                if ds and chart_id and task_id:
                    root = self._load_task_results_file(ds, chart_id, task_id)
                    questions_cache[key] = list(root.get("manual_evaluation_questions") or [])
                else:
                    questions_cache[key] = []
            return questions_cache[key]

        for cr in chart_results:
            d = cr.to_dict()
            ds = cr.dataset_id or ""
            cid = cr.chart_id
            for tr in d.get("task_results", []):
                tid = tr.get("task_id", "")
                evaluation = tr.get("evaluation", {}) or {}
                has_error = "error" in evaluation
                if has_error:
                    effective_rubric_scores: dict[str, float] = {}
                    score_source = "none"
                else:
                    task_row = TaskResult.from_dict(tr)
                    effective_rubric_scores, score_source = task_row.get_effective_rubric_scores()
                out.append({
                    "chart_id": cr.chart_id,
                    "task_id": tid,
                    "task_type": tr.get("task_type", ""),
                    "dataset_id": ds,
                    "chart_description": (tr.get("metadata") or {}).get("chart_description"),
                    "prompt": tr.get("prompt", ""),
                    "full_prompt": tr.get("full_prompt"),
                    "model_output": tr.get("model_output", ""),
                    "input_code": tr.get("input_code"),
                    "output_type": (tr.get("metadata") or {}).get("output_type"),
                    "evaluation": evaluation,
                    "inputs_used": (tr.get("metadata") or {}).get("inputs_used", []),
                    "status": "error" if has_error else "completed",
                    "error": evaluation.get("error") if has_error else None,
                    "annotation_rasters": (tr.get("metadata") or {}).get("annotation_rasters"),
                    "output_render_error": (tr.get("metadata") or {}).get("output_render_error"),
                    "input_render_errors": (tr.get("metadata") or {}).get("input_render_errors"),
                    "duration_seconds": tr.get("duration_seconds"),
                    "manual_evaluations": tr.get("manual_evaluations") or {},
                    "manual_evaluation_questions": manual_questions_for(ds, cid, tid),
                    "effective_rubric_scores": effective_rubric_scores,
                    "score_source": score_source,
                    "reused": (tr.get("metadata") or {}).get("reused", False),
                    "vlm_evaluations": (tr.get("metadata") or {}).get("vlm_evaluations", []),
                })
        return out

    def _summary_from_task_dicts(self, task_results: list[dict[str, Any]]) -> dict[str, Any]:
        rubric_sums: dict[str, float] = {}
        rubric_counts: dict[str, int] = {}
        for tr in task_results:
            for kw, val in (tr.get("effective_rubric_scores") or {}).items():
                rubric_sums[kw] = rubric_sums.get(kw, 0.0) + float(val)
                rubric_counts[kw] = rubric_counts.get(kw, 0) + 1
        rubric_averages = {
            kw: rubric_sums[kw] / rubric_counts[kw]
            for kw in rubric_sums
        }
        total = len(task_results)
        errors = sum(1 for tr in task_results if tr.get("status") == "error")
        qa_tasks = sum(1 for tr in task_results if tr.get("task_type") == "qa")
        annotation_tasks = sum(1 for tr in task_results if tr.get("task_type") == "annotation")
        return {
            "total_tasks": total,
            "completed": total - errors,
            "errors": errors,
            "qa_tasks": qa_tasks,
            "annotation_tasks": annotation_tasks,
            "rubric_averages": rubric_averages,
            "rubric_counts": rubric_counts,
            "tasks_pending_manual": sum(1 for tr in task_results if tr.get("score_source") == "none"),
        }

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
        Find an existing reusable task result matching the model and config.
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
            if not is_reusable(entry):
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
        self._atomic_json_write(path, data)

    def _build_entry(
        self,
        model_info: dict[str, Any],
        benchmark_config: dict[str, Any],
        task_result: TaskResult,
        *,
        run_id: str | None = None,
    ) -> dict[str, Any]:
        """Build an entry for the task_results array."""
        vlm_evaluations = task_result.metadata.get("_vlm_evaluations", [])

        annotation_rasters = task_result.metadata.get("annotation_rasters", {})
        rasters: dict[str, Any] = {}
        for key in ("annotated", "original", "diff"):
            if key in annotation_rasters:
                rasters[key] = annotation_rasters[key]
        if "input_rasters" in annotation_rasters:
            rasters["input_rasters"] = annotation_rasters["input_rasters"]

        result_dict = _strip_root_fields_from_result_dict(task_result.to_dict())
        bc = {k: v for k, v in benchmark_config.items() if k not in _BENCHMARK_CONFIG_RUN_ONLY}

        entry: dict[str, Any] = {
            "model_info": model_info,
            "benchmark_config": bc,
            "result": result_dict,
            "rasters": rasters,
            "vlm_evaluations": vlm_evaluations,
        }
        if run_id:
            entry["run_id"] = run_id
        return entry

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
            "tasks": tasks,
        }

    def _save_run_index(self, run_id: str, data: dict[str, Any]) -> None:
        path = self._get_run_index_path(run_id)
        path.parent.mkdir(parents=True, exist_ok=True)
        self._atomic_json_write(path, data)

    def _load_run_index(self, run_id: str) -> dict[str, Any]:
        path = self._get_run_index_path(run_id)
        if not path.exists():
            raise RunNotFoundError(f"Run not found: {run_id}")
        return load_json_file(path)

    # ------------------------------------------------------------------
    # Save / Load
    # ------------------------------------------------------------------

    def save_task_result_direct(
        self,
        dataset_id: str,
        chart_id: str,
        model_info: dict[str, Any],
        benchmark_config: dict[str, Any],
        task_result: TaskResult,
        *,
        run_id: str | None = None,
    ) -> None:
        """Save/update a single task result identified by config key (no run index)."""
        task_id = task_result.task_id
        path = self._get_task_results_path(dataset_id, chart_id, task_id)
        with self._get_file_lock(path):
            task_data = self._load_task_results_file(dataset_id, chart_id, task_id)
            _ensure_root_fields(task_data, task_result)
            entry = self._build_entry(model_info, benchmark_config, task_result, run_id=run_id)
            _upsert_entry(task_data, entry)
            self._save_task_results_file(dataset_id, chart_id, task_id, task_data)

    # ------------------------------------------------------------------
    # Incremental save (used during benchmark runs)
    # ------------------------------------------------------------------


    def get_run(self, run_id: str) -> BenchmarkRun:
        """Reconstruct a BenchmarkRun from the run index + per-task results."""
        run_index = self._load_run_index(run_id)
        run_mi = run_index.get("model_info", {})
        run_bc = run_index.get("benchmark_config", {})

        expanded = _expand_batch_task_index_entries(run_index)
        chart_results = self._chart_results_from_task_refs(expanded, run_bc)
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
            task_list = data.get("tasks", [])
            chart_ids = {t["chart_id"] for t in task_list if "chart_id" in t}

            display_name = model_info.get("model_name", "batch")
            models_info = model_info.get("models_info", [])
            individual_names = [m.get("model_name", "") for m in models_info if m.get("model_name")]
            model_names = individual_names if individual_names else [display_name]

            run_mis = _model_infos_from_run_index(data)
            tk: list[list[str]] = []
            for t in task_list:
                ds = t.get("dataset_id", "")
                ch = t.get("chart_id", "")
                tid = t.get("task_id", "")
                for mi in run_mis:
                    mn = mi.get("model_name", "")
                    if mn:
                        tk.append([ds, ch, tid, mn])

            return RunSummary(
                run_id=data["run_id"],
                timestamp=data.get("timestamp", ""),
                duration_seconds=data.get("duration_seconds", 0.0),
                model_name=display_name,
                model_type="batch",
                total_tasks=summary_data.get("total_tasks", 0),
                charts_count=len(chart_ids),
                filename=f"{data['run_id']}.json",
                rubric_averages=summary_data.get("rubric_averages", {}),
                rubric_counts=summary_data.get("rubric_counts", {}),
                dataset_ids=config.get("dataset_ids"),
                input_types=config.get("input_types"),
                output_type=config.get("output_type"),
                chart_description_levels=config.get("chart_description_levels"),
                prompt_level=config.get("prompt_level"),
                status=data.get("status", "completed"),
                model_names=model_names,
                task_keys=tk,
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
            summaries.append(s)

        summaries.sort(key=lambda x: x.timestamp, reverse=True)
        if limit is not None:
            summaries = summaries[:limit]
        return summaries

    def get_dashboard_aggregate(self) -> dict[str, Any]:
        """Unique models from run index, VLM judge models, and manual evaluator identities from task files.

        Manual identities prefer ``manual_evaluation_results.evaluator_id`` when set; otherwise the
        ``participant_id`` key under ``manual_evaluations`` (one row per completed submission).
        """
        run_models: set[str] = set()

        def add_benchmark_models_from_summary(s: RunSummary) -> None:
            labels = [str(n).strip() for n in (s.model_names or []) if n and str(n).strip()]
            if not labels and s.model_name and str(s.model_name).strip():
                labels = [str(s.model_name).strip()]
            for raw in labels:
                if "·" in raw:
                    for part in re.split(r"\s*·\s*", raw):
                        p = part.strip()
                        if p:
                            run_models.add(p)
                else:
                    run_models.add(raw)

        for s in self.list_runs():
            add_benchmark_models_from_summary(s)
        vlm_models: set[str] = set()
        manual_evaluator_ids: set[str] = set()
        for results_file in self.results_dir.rglob("results.json"):
            if "runs" in results_file.parts:
                continue
            try:
                task_data = load_json_file(results_file)
            except (JSONParseError, OSError):
                continue
            for entry in task_data.get("task_results", []):
                for vlm_eval in entry.get("vlm_evaluations", []) or []:
                    judge = vlm_eval.get("judge_model") or {}
                    name = judge.get("model_name")
                    if isinstance(name, str) and name.strip():
                        vlm_models.add(name.strip())
                    else:
                        legacy = vlm_eval.get("vlm_model")
                        if isinstance(legacy, str) and legacy.strip():
                            vlm_models.add(legacy.strip())
                result_block = entry.get("result") or {}
                evaluations = result_block.get("manual_evaluations") or {}
                for participant_id, ev in evaluations.items():
                    if not isinstance(ev, dict):
                        continue
                    mer = ev.get("manual_evaluation_results")
                    if not isinstance(mer, dict):
                        continue
                    responses = mer.get("responses") or []
                    if not responses:
                        continue
                    eid = mer.get("evaluator_id")
                    if isinstance(eid, str) and eid.strip():
                        manual_evaluator_ids.add(eid.strip())
                    elif isinstance(participant_id, str) and participant_id.strip():
                        manual_evaluator_ids.add(participant_id.strip())
        return {
            "run_model_names": sorted(run_models, key=str.lower),
            "vlm_judge_model_names": sorted(vlm_models, key=str.lower),
            "manual_evaluator_ids": sorted(manual_evaluator_ids, key=str.lower),
        }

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
                t for t in _expand_batch_task_index_entries(run_index)
                if t.get("chart_id") == chart_id and t.get("dataset_id") in dataset_ids
            ]
            if not task_refs:
                continue

            runs_map[run_id] = {
                "run_id": run_id,
                "model_info": run_mi,
                "benchmark_config": run_bc,
                "timestamp": run_index.get("timestamp", ""),
                "duration_seconds": run_index.get("duration_seconds", 0.0),
                "dataset_id": task_refs[0]["dataset_id"],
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
                entry_mi = tref.get("model_info") or run_mi
                task_data = self._load_task_results_file(ds, chart_id, tid)
                entry = _find_entry_by_config_key(task_data, entry_mi, run_bc)
                if entry is None:
                    continue
                result_dict = dict(entry.get("result", {}))
                _merge_root_into_result(task_data, result_dict)
                rasters = entry.get("rasters", {})
                if rasters:
                    md = dict(result_dict.get("metadata", {}))
                    md["annotation_rasters"] = rasters
                    result_dict["metadata"] = md
                row = dict(result_dict)
                row["model_info"] = dict(entry.get("model_info") or entry_mi)
                row["benchmark_config"] = dict(entry.get("benchmark_config") or run_bc)
                runs_map[run_id]["chart_result"]["task_results"].append(row)

        runs = sorted(runs_map.values(), key=lambda x: x["timestamp"], reverse=True)
        if limit is not None:
            runs = runs[:limit]
        return runs

    # ------------------------------------------------------------------
    # VLM Judge (task-level storage only)
    # ------------------------------------------------------------------

    def set_vlm_eval_for_task(
        self,
        dataset_id: str,
        chart_id: str,
        task_id: str,
        model_info: dict[str, Any],
        benchmark_config: dict[str, Any],
        vlm_eval: dict[str, Any],
        *,
        annotated_raster: str | None = None,
    ) -> None:
        """Store a VLM evaluation on a task's entry, replacing any earlier one by the same judge model.

        Entries stored before runs were tracked can share a config key; *annotated_raster*
        selects the one whose annotated output it is."""
        judge_name = vlm_eval["judge_model"]["model_name"]
        path = self._get_task_results_path(dataset_id, chart_id, task_id)
        with self._get_file_lock(path):
            task_data = self._load_task_results_file(dataset_id, chart_id, task_id)
            if annotated_raster is None:
                entry = _find_entry_by_config_key(task_data, model_info, benchmark_config)
            else:
                target = _build_config_key(model_info, benchmark_config)
                entry = next((
                    e for e in task_data.get("task_results", [])
                    if (e.get("rasters") or {}).get("annotated") == annotated_raster
                    and _build_config_key(e.get("model_info", {}), e.get("benchmark_config", {})) == target
                ), None)
            if entry is None:
                return
            entry["vlm_evaluations"] = [
                ev for ev in entry.get("vlm_evaluations") or []
                if (ev.get("judge_model") or {}).get("model_name") != judge_name
            ] + [vlm_eval]
            self._save_task_results_file(dataset_id, chart_id, task_id, task_data)

    def save_manual_evaluation_direct(
        self,
        dataset_id: str,
        chart_id: str,
        task_id: str,
        model_info: dict[str, Any],
        benchmark_config: dict[str, Any],
        participant_id: str,
        manual_evaluation: dict[str, Any],
    ) -> TaskResult | None:
        """Save a participant's manual evaluation to a task entry identified by config key."""
        path = self._get_task_results_path(dataset_id, chart_id, task_id)
        with self._get_file_lock(path):
            task_data = self._load_task_results_file(dataset_id, chart_id, task_id)
            entry = _find_entry_by_config_key(task_data, model_info, benchmark_config)
            if entry is None:
                return None
            result_dict = entry.get("result", {})
            evaluations = result_dict.get("manual_evaluations") or {}
            evaluations[participant_id] = manual_evaluation
            result_dict["manual_evaluations"] = evaluations
            entry["result"] = result_dict
            self._save_task_results_file(dataset_id, chart_id, task_id, task_data)

        md = dict(result_dict.get("metadata", {}))
        rasters = entry.get("rasters", {})
        vlm_evals = entry.get("vlm_evaluations", [])
        if rasters:
            md["annotation_rasters"] = rasters
        if vlm_evals:
            md["vlm_evaluations"] = vlm_evals
        result_dict["metadata"] = md
        _merge_root_into_result(task_data, result_dict)
        return TaskResult.from_dict(result_dict)

    def delete_manual_evaluation(
        self,
        dataset_id: str,
        chart_id: str,
        task_id: str,
        model_info: dict[str, Any],
        benchmark_config: dict[str, Any],
        participant_id: str,
    ) -> TaskResult | None:
        """Remove a single participant's manual evaluation from a task entry."""
        path = self._get_task_results_path(dataset_id, chart_id, task_id)
        with self._get_file_lock(path):
            task_data = self._load_task_results_file(dataset_id, chart_id, task_id)
            entry = _find_entry_by_config_key(task_data, model_info, benchmark_config)
            if entry is None:
                return None
            result_dict = entry.get("result", {})
            evaluations = result_dict.get("manual_evaluations") or {}
            if participant_id not in evaluations:
                return None
            del evaluations[participant_id]
            result_dict["manual_evaluations"] = evaluations if evaluations else None
            entry["result"] = result_dict
            self._save_task_results_file(dataset_id, chart_id, task_id, task_data)

        md = dict(result_dict.get("metadata", {}))
        rasters = entry.get("rasters", {})
        vlm_evals = entry.get("vlm_evaluations", [])
        if rasters:
            md["annotation_rasters"] = rasters
        if vlm_evals:
            md["vlm_evaluations"] = vlm_evals
        result_dict["metadata"] = md
        _merge_root_into_result(task_data, result_dict)
        return TaskResult.from_dict(result_dict)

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

    def get_config_timestamps(self) -> dict[tuple, str]:
        """Build a mapping from config_key -> latest run timestamp.

        Scans all run index files and returns the most recent timestamp
        for each unique (model_info, benchmark_config) combination.
        """
        self._refresh_cache()
        timestamps: dict[tuple, str] = {}
        for run_id in list(self._summary_cache):
            try:
                run_index = self._load_run_index(run_id)
            except RunNotFoundError:
                continue
            bc = run_index.get("benchmark_config", {})
            ts = run_index.get("timestamp", "")
            if not ts:
                continue

            seen: set[tuple] = set()
            for sub in run_index.get("sub_run_summaries") or []:
                smi = (sub or {}).get("model_info") or {}
                if not smi.get("model_name"):
                    continue
                key = _build_config_key(smi, bc)
                seen.add(key)
                if key not in timestamps or ts > timestamps[key]:
                    timestamps[key] = ts
            for pmi in (run_index.get("model_info") or {}).get("models_info") or []:
                if not pmi.get("model_name"):
                    continue
                key = _build_config_key(pmi, bc)
                if key in seen:
                    continue
                if key not in timestamps or ts > timestamps[key]:
                    timestamps[key] = ts
        return timestamps

    def get_all_task_results(self) -> list[dict[str, Any]]:
        """Scan all task results.json files and return every task_results entry.

        Includes completed and error rows; callers filter by status if needed.
        Each returned dict includes dataset_id, chart_id, task_id,
        model_info, benchmark_config, and the full entry data.
        """
        results: list[dict[str, Any]] = []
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
                results.append({
                    "dataset_id": dataset_id,
                    "chart_id": chart_id,
                    "task_id": task_id,
                    "model_info": entry.get("model_info", {}),
                    "benchmark_config": entry.get("benchmark_config", {}),
                    "result": result_dict,
                    "run_id": entry.get("run_id"),
                    "entry_index": idx,
                })
        return results

    def find_error_results(self) -> list[dict[str, Any]]:
        """Scan all task results.json files and return entries that need attention."""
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
                category = classify_entry(entry)
                if category is None or category == RENDER_MODEL:
                    continue
                result = entry.get("result", {})
                metadata = result.get("metadata", {})
                mi = entry.get("model_info", {})
                bc = entry.get("benchmark_config", {})
                errors.append({
                    "dataset_id": dataset_id,
                    "chart_id": chart_id,
                    "task_id": task_id,
                    "index": idx,
                    "category": category,
                    "run_id": entry.get("run_id"),
                    "model_name": mi.get("model_name", "unknown"),
                    "model_type": mi.get("model_type", ""),
                    "input_types": bc.get("input_types", []),
                    "output_type": bc.get("output_type", ""),
                    "prompt_level": bc.get("prompt_level", ""),
                    "eval_error": result.get("evaluation", {}).get("error", ""),
                    "meta_error": metadata.get("error", "")
                        or metadata.get("output_render_error", "")
                        or "; ".join((metadata.get("input_render_errors") or {}).values()),
                    "duration_seconds": result.get("duration_seconds", 0),
                    "model_info": mi,
                    "benchmark_config": bc,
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
        path = self._get_task_results_path(dataset_id, chart_id, task_id)
        with self._get_file_lock(path):
            task_data = self._load_task_results_file(dataset_id, chart_id, task_id)
            entries = task_data.get("task_results", [])
            if index < 0 or index >= len(entries):
                return False
            entries.pop(index)
            self._save_task_results_file(dataset_id, chart_id, task_id, task_data)
            return True


    def find_vlm_judge_errors(self) -> list[dict[str, Any]]:
        """Scan all task results and return VLM judge evaluations without a complete set of scores."""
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
                vlm_evals = entry.get("vlm_evaluations", [])
                for vi, vlm_eval in enumerate(vlm_evals):
                    if complete_scores(vlm_eval.get("scores"), task_data.get("task_type", "qa")) is not None:
                        continue
                    issues = vlm_eval.get("issues", [])
                    mi = entry.get("model_info", {})
                    bc = entry.get("benchmark_config", {})
                    judge = vlm_eval.get("judge_model", {})
                    errors.append({
                        "dataset_id": dataset_id,
                        "chart_id": chart_id,
                        "task_id": task_id,
                        "entry_index": idx,
                        "vlm_eval_index": vi,
                        "model_name": mi.get("model_name", "unknown"),
                        "model_type": mi.get("model_type", ""),
                        "input_types": bc.get("input_types", []),
                        "output_type": bc.get("output_type", ""),
                        "prompt_level": bc.get("prompt_level", ""),
                        "judge_provider": judge.get("provider", ""),
                        "judge_model": judge.get("model_name", ""),
                        "explanation": vlm_eval.get("explanation", ""),
                        "issues": issues,
                    })
        return errors

    def remove_vlm_judge_error(
        self,
        dataset_id: str,
        chart_id: str,
        task_id: str,
        entry_index: int,
        vlm_eval_index: int,
    ) -> bool:
        """Remove a specific VLM judge evaluation entry. Returns True if removed."""
        path = self._get_task_results_path(dataset_id, chart_id, task_id)
        with self._get_file_lock(path):
            task_data = self._load_task_results_file(dataset_id, chart_id, task_id)
            entries = task_data.get("task_results", [])
            if entry_index < 0 or entry_index >= len(entries):
                return False
            vlm_evals = entries[entry_index].get("vlm_evaluations", [])
            if vlm_eval_index < 0 or vlm_eval_index >= len(vlm_evals):
                return False
            vlm_evals.pop(vlm_eval_index)
            self._save_task_results_file(dataset_id, chart_id, task_id, task_data)
            return True

    def normalize_entry_errors(self, dataset_id: str, chart_id: str, task_id: str) -> int:
        """Record failures that only live in metadata (provider errors, truncation)
        in ``evaluation.error`` so they count as errors and are never reused.
        Returns the number of entries changed."""
        path = self._get_task_results_path(dataset_id, chart_id, task_id)
        if not path.exists():
            return 0
        changed = 0
        with self._get_file_lock(path):
            task_data = self._load_task_results_file(dataset_id, chart_id, task_id)
            for entry in task_data.get("task_results", []):
                evaluation = entry.setdefault("result", {}).setdefault("evaluation", {})
                message = entry_error_message(entry)
                if message and not evaluation.get("error"):
                    evaluation.update({"correct": False, "score": 0, "explanation": message, "error": message})
                    changed += 1
            if changed:
                self._save_task_results_file(dataset_id, chart_id, task_id, task_data)
        return changed

    def refresh_run_index(
        self,
        run_id: str,
        expected_tasks: list[tuple[str, str, str]] | None = None,
    ) -> dict[str, Any]:
        """Recompute per-model summaries and statuses of a run from its task entries.

        With *expected_tasks* the run's task list is replaced by it, and a model's
        slice is "completed" only when every expected task has an entry.
        """
        with self._batch_lock(run_id):
            run_index = self._load_run_index(run_id)
            bc = run_index.get("benchmark_config", {})
            if expected_tasks is not None:
                run_index["tasks"] = [
                    {"dataset_id": ds, "chart_id": cid, "task_id": tid} for ds, cid, tid in expected_tasks
                ]
            task_refs = [
                (t["dataset_id"], t["chart_id"], t["task_id"]) for t in run_index.get("tasks", [])
            ]
            task_files = {ref: self._load_task_results_file(*ref) for ref in task_refs}

            subs = run_index.setdefault("sub_run_summaries", [])
            models = _model_infos_from_run_index(run_index)
            for i, mi in enumerate(models):
                by_chart: dict[tuple[str, str], list[TaskResult]] = {}
                missing = 0
                for ref, task_data in task_files.items():
                    entry = _find_entry_by_config_key(task_data, mi, bc)
                    if entry is None:
                        missing += 1
                        continue
                    rd = dict(entry.get("result", {}))
                    _merge_root_into_result(task_data, rd)
                    by_chart.setdefault((ref[0], ref[1]), []).append(TaskResult.from_dict(rd))
                summary = self.compute_summary([
                    ChartResult(chart_id=cid, chart_type="", task_results=trs, dataset_id=ds)
                    for (ds, cid), trs in by_chart.items()
                ])
                while len(subs) <= i:
                    subs.append({})
                sub = dict(subs[i] or {})
                sub["model_info"] = sub.get("model_info") or dict(mi)
                sub["summary"] = summary.to_dict()
                sub.setdefault("duration_seconds", 0.0)
                if expected_tasks is not None:
                    sub["status"] = "completed" if missing == 0 else (
                        "error" if sub.get("status") == "error" else "stopped"
                    )
                subs[i] = sub

            run_index["batch_expected_sub_runs"] = len(models)
            run_index["batch_completed_sub_runs"] = len(models)
            run_index["summary"] = self._aggregate_batch_summaries(subs).to_dict()
            statuses = {s.get("status") for s in subs if s}
            run_index["status"] = (
                "error" if "error" in statuses
                else "stopped" if statuses - {"completed"}
                else "completed"
            )
            self._save_run_index(run_id, run_index)
        self._invalidate_cache()
        return run_index

    def delete_run(self, run_id: str, delete_results: bool = False) -> bool:
        """Delete a run index file. If delete_results, also remove matching task entries."""
        try:
            run_index = self._load_run_index(run_id)
        except RunNotFoundError:
            return False

        if delete_results:
            run_bc = run_index.get("benchmark_config", {})
            for task_ref in _task_refs_for_run_side_effects(run_index):
                ds = task_ref["dataset_id"]
                cid = task_ref["chart_id"]
                tid = task_ref["task_id"]
                entry_mi = task_ref.get("model_info") or {}
                path = self._get_task_results_path(ds, cid, tid)
                with self._get_file_lock(path):
                    task_data = self._load_task_results_file(ds, cid, tid)
                    entry = _find_entry_by_config_key(task_data, entry_mi, run_bc)
                    if entry is None:
                        continue
                    self._cleanup_entry_rasters(ds, cid, tid, entry)
                    task_data["task_results"].remove(entry)
                    self._save_task_results_file(ds, cid, tid, task_data)

        self._get_run_index_path(run_id).unlink(missing_ok=True)
        self._invalidate_cache()
        return True

    def clear_run_evaluations(
        self,
        run_id: str,
        clear_vlm: bool = False,
        clear_manual: bool = False,
    ) -> int:
        """Clear VLM and/or manual evaluations from task entries matching a run's config.

        Returns the number of entries modified.
        """
        try:
            run_index = self._load_run_index(run_id)
        except RunNotFoundError:
            return 0

        run_bc = run_index.get("benchmark_config", {})
        modified = 0

        for task_ref in _task_refs_for_run_side_effects(run_index):
            ds = task_ref["dataset_id"]
            cid = task_ref["chart_id"]
            tid = task_ref["task_id"]
            entry_mi = task_ref.get("model_info") or {}
            path = self._get_task_results_path(ds, cid, tid)
            with self._get_file_lock(path):
                task_data = self._load_task_results_file(ds, cid, tid)
                entry = _find_entry_by_config_key(task_data, entry_mi, run_bc)
                if entry is None:
                    continue
                changed = False
                if clear_vlm and entry.get("vlm_evaluations"):
                    entry["vlm_evaluations"] = []
                    changed = True
                if clear_manual and entry.get("manual_evaluations"):
                    entry["manual_evaluations"] = {}
                    changed = True
                if changed:
                    self._save_task_results_file(ds, cid, tid, task_data)
                    modified += 1

        self._invalidate_cache()
        return modified

    def delete_task_result_entry(
        self,
        dataset_id: str,
        chart_id: str,
        task_id: str,
        entry_index: int,
    ) -> bool:
        """Delete a specific task result entry by index, including its rasters."""
        path = self._get_task_results_path(dataset_id, chart_id, task_id)
        with self._get_file_lock(path):
            task_data = self._load_task_results_file(dataset_id, chart_id, task_id)
            entries = task_data.get("task_results", [])
            if entry_index < 0 or entry_index >= len(entries):
                return False
            self._cleanup_entry_rasters(dataset_id, chart_id, task_id, entries[entry_index])
            entries.pop(entry_index)
            self._save_task_results_file(dataset_id, chart_id, task_id, task_data)
            return True

    def clear_task_evaluations(
        self,
        dataset_id: str,
        chart_id: str,
        task_id: str,
        clear_vlm: bool = False,
        clear_manual: bool = False,
    ) -> int:
        """Clear VLM and/or manual evaluations from all entries of a task.

        Returns the number of entries modified.
        """
        path = self._get_task_results_path(dataset_id, chart_id, task_id)
        modified = 0
        with self._get_file_lock(path):
            task_data = self._load_task_results_file(dataset_id, chart_id, task_id)
            for entry in task_data.get("task_results", []):
                changed = False
                if clear_vlm and entry.get("vlm_evaluations"):
                    entry["vlm_evaluations"] = []
                    changed = True
                if clear_manual and entry.get("manual_evaluations"):
                    entry["manual_evaluations"] = {}
                    changed = True
                if changed:
                    modified += 1
            if modified:
                self._save_task_results_file(dataset_id, chart_id, task_id, task_data)
        self._invalidate_cache()
        return modified

    def clear_vlm_evaluations(
        self,
        dataset_id: str,
        chart_id: str,
        task_id: str,
        entry_index: int,
    ) -> bool:
        """Clear all VLM evaluations for a specific entry."""
        path = self._get_task_results_path(dataset_id, chart_id, task_id)
        with self._get_file_lock(path):
            task_data = self._load_task_results_file(dataset_id, chart_id, task_id)
            entries = task_data.get("task_results", [])
            if entry_index < 0 or entry_index >= len(entries):
                return False
            entries[entry_index]["vlm_evaluations"] = []
            self._save_task_results_file(dataset_id, chart_id, task_id, task_data)
            return True

    def remove_vlm_evaluation(
        self,
        dataset_id: str,
        chart_id: str,
        task_id: str,
        entry_index: int,
        vlm_index: int,
    ) -> bool:
        """Remove a single VLM evaluation by index."""
        path = self._get_task_results_path(dataset_id, chart_id, task_id)
        with self._get_file_lock(path):
            task_data = self._load_task_results_file(dataset_id, chart_id, task_id)
            entries = task_data.get("task_results", [])
            if entry_index < 0 or entry_index >= len(entries):
                return False
            vlm_evals = entries[entry_index].get("vlm_evaluations", [])
            if vlm_index < 0 or vlm_index >= len(vlm_evals):
                return False
            vlm_evals.pop(vlm_index)
            self._save_task_results_file(dataset_id, chart_id, task_id, task_data)
            return True

    def list_all_task_locations(self) -> list[dict[str, str]]:
        """Fast directory scan to list all tasks that have results."""
        tasks = []
        for ds_dir in sorted(self.results_dir.iterdir()):
            if not ds_dir.is_dir() or ds_dir.name == "runs":
                continue
            for chart_dir in sorted(ds_dir.iterdir()):
                if not chart_dir.is_dir():
                    continue
                for task_dir in sorted(chart_dir.iterdir()):
                    if not task_dir.is_dir():
                        continue
                    if (task_dir / "results.json").exists():
                        tasks.append({
                            "dataset_id": ds_dir.name,
                            "chart_id": chart_dir.name,
                            "task_id": task_dir.name,
                        })
        return tasks

    def _cleanup_entry_rasters(
        self,
        dataset_id: str,
        chart_id: str,
        task_id: str,
        entry: dict[str, Any],
    ) -> None:
        """Remove the raster directory for a task result entry."""
        import shutil
        rasters = entry.get("rasters", {})
        for val in rasters.values():
            img_path = val if isinstance(val, str) else None
            if img_path and "/" in img_path:
                img_dir_name = img_path.split("/")[0]
                img_dir = self.get_task_dir(dataset_id, chart_id, task_id) / img_dir_name
                if img_dir.is_dir():
                    shutil.rmtree(img_dir, ignore_errors=True)
                return

    def compute_summary(self, chart_results: list[ChartResult]) -> BenchmarkSummary:
        total_tasks = 0
        qa_tasks = 0
        annotation_tasks = 0
        errors = 0
        rubric_sums: dict[str, float] = {}
        rubric_counts: dict[str, int] = {}

        for chart_result in chart_results:
            for task_result in chart_result.task_results:
                total_tasks += 1
                if task_result.evaluation.get("error"):
                    errors += 1
                    continue
                if task_result.task_type == "annotation":
                    annotation_tasks += 1
                else:
                    qa_tasks += 1
                scores, source = task_result.get_effective_rubric_scores()
                for kw, val in scores.items():
                    rubric_sums[kw] = rubric_sums.get(kw, 0.0) + val
                    rubric_counts[kw] = rubric_counts.get(kw, 0) + 1

        rubric_averages = {
            kw: rubric_sums[kw] / rubric_counts[kw]
            for kw in rubric_sums
        }

        return BenchmarkSummary(
            total_tasks=total_tasks,
            total_charts=len(chart_results),
            qa_tasks=qa_tasks,
            annotation_tasks=annotation_tasks,
            errors=errors,
            rubric_averages=rubric_averages,
            rubric_counts=rubric_counts,
        )

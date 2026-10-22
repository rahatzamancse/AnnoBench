"""
Inspect stored benchmark runs and repair their failed task results.

A run is checked against the tasks it was configured to execute, so tasks
that never produced an entry show up as ``missing``. Repairs call the model
again (``rerun``) or re-render the stored model output (``rerender``) and
replace the entry in place, attributed to the run's per-model sub-run, then
the run's summaries are recomputed.
"""

import logging
import threading
import time
import traceback
from collections import Counter
from collections.abc import Callable, Iterable
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

from annobench.dataset_manager import MultiDatasetManager
from annobench.models import ProviderAccountError
from annobench.models.openai_compatible import gateway_get
from annobench.result_health import (
    RERENDER_CATEGORIES,
    TRUNCATED,
    classify_entry,
    token_budget,
)
from annobench.result_manager import (
    ResultManager,
    TaskResult,
    _find_entry_by_config_key,
    _merge_root_into_result,
    _model_infos_from_run_index,
)
from annobench.run_manager import process_task_result_after_run, runner_config_from_model_info
from annobench.runners import LLMRunner
from annobench.task_executor import TaskExecutor, TaskExecutorConfig, build_chart_description

logger = logging.getLogger(__name__)

TaskRef = tuple[str, str, str]

OPENROUTER_MODELS_URL = "https://openrouter.ai/api/v1/models"


@dataclass
class RunHealth:
    """Failure category of every (task, model) pair a run is expected to cover."""
    run_id: str
    benchmark_config: dict[str, Any]
    models: list[dict[str, Any]]
    expected_tasks: list[TaskRef]
    categories: dict[tuple[TaskRef, int], str | None]
    entries: dict[tuple[TaskRef, int], dict[str, Any] | None]

    def counts_by_model(self) -> dict[int, Counter]:
        counts: dict[int, Counter] = {i: Counter() for i in range(len(self.models))}
        for (_, i), category in self.categories.items():
            counts[i][category or "ok"] += 1
        return counts


@dataclass
class RepairJob:
    run_id: str
    model_index: int
    model_info: dict[str, Any]
    task: TaskRef
    category: str
    mode: str


@dataclass
class RepairOutcome:
    job: RepairJob
    category: str | None = None
    skipped: str | None = None
    crashed: str | None = None
    seconds: float = 0.0


@dataclass
class RepairReport:
    outcomes: list[RepairOutcome] = field(default_factory=list)
    account_errors: dict[str, str] = field(default_factory=dict)

    def summary(self) -> Counter:
        c: Counter = Counter()
        for o in self.outcomes:
            if o.crashed:
                c["crashed"] += 1
            elif o.skipped:
                c["skipped"] += 1
            else:
                c[o.category or "ok"] += 1
        return c


def run_ids(rm: ResultManager) -> list[str]:
    return sorted(p.stem for p in (rm.results_dir / "runs").glob("*.json"))


def expected_tasks(run_index: dict[str, Any], datasets: MultiDatasetManager) -> list[TaskRef]:
    """Tasks the run was configured to execute, resolved against the current datasets."""
    bc = run_index.get("benchmark_config") or {}
    by_dataset = bc.get("task_ids_by_dataset")
    out: list[TaskRef] = []
    for dataset_id in bc.get("dataset_ids") or []:
        dm = datasets.get_manager(dataset_id)
        pairs = None if by_dataset is None else by_dataset.get(dataset_id) or []
        for chart, tasks in dm.list_runnable_tasks(bc.get("input_types"), bc.get("prompt_level"), pairs):
            out.extend((dataset_id, chart.chart_id, t.task_id) for t in tasks)
    return out


def inspect_run(rm: ResultManager, datasets: MultiDatasetManager, run_id: str) -> RunHealth:
    run_index = rm._load_run_index(run_id)
    bc = run_index.get("benchmark_config") or {}
    models = _model_infos_from_run_index(run_index)
    tasks = expected_tasks(run_index, datasets)
    categories: dict[tuple[TaskRef, int], str | None] = {}
    entries: dict[tuple[TaskRef, int], dict[str, Any] | None] = {}
    for ref in tasks:
        task_data = rm._load_task_results_file(*ref)
        for i, mi in enumerate(models):
            entry = _find_entry_by_config_key(task_data, mi, bc) if mi.get("config") else None
            entries[(ref, i)] = entry
            categories[(ref, i)] = classify_entry(entry)
    return RunHealth(run_id, bc, models, tasks, categories, entries)


def normalize_run(rm: ResultManager, tasks: Iterable[TaskRef]) -> int:
    return sum(rm.normalize_entry_errors(*ref) for ref in tasks)


def openrouter_catalog() -> dict[str, dict[str, Any]]:
    """Public OpenRouter catalog keyed by model id."""
    payload = gateway_get(OPENROUTER_MODELS_URL, None)
    return {m["id"]: m for m in payload.get("data", []) if m.get("id")}


def output_token_limit(model_info: dict[str, Any], catalog: dict[str, dict[str, Any]]) -> int | None:
    if (model_info.get("config") or {}).get("type") != "openrouter":
        return None
    item = catalog.get(model_info.get("model_name", ""))
    return ((item or {}).get("top_provider") or {}).get("max_completion_tokens")


def effective_max_tokens(
    model_info: dict[str, Any], requested: int | None, catalog: dict[str, dict[str, Any]],
) -> int:
    budget = requested or (model_info.get("config") or {}).get("max_tokens") or 0
    limit = output_token_limit(model_info, catalog)
    return min(budget, limit) if limit else budget


def plan_repairs(
    health: RunHealth,
    categories: set[str],
    *,
    model_filter: list[str] | None = None,
    exclude_charts: set[str] | None = None,
    max_tokens_by_model: dict[int, int] | None = None,
) -> list[RepairJob]:
    """Jobs for every pair whose category is in *categories*.

    Each job's model config carries its output budget from *max_tokens_by_model*.
    Truncated results are only rerun when the new budget is larger than the
    one they were generated with.
    """
    jobs: list[RepairJob] = []
    for (ref, i), category in health.categories.items():
        if category is None or category not in categories:
            continue
        if exclude_charts and ref[1] in exclude_charts:
            continue
        mi = health.models[i]
        if not mi.get("config"):
            continue
        if model_filter and not any(f in mi.get("model_name", "") for f in model_filter):
            continue
        entry = health.entries[(ref, i)]
        budget = (max_tokens_by_model or {}).get(i)
        if category == TRUNCATED and max_tokens_by_model is not None:
            previous = token_budget(entry) or 0
            if (budget or 0) <= previous:
                continue
        if budget:
            mi = {**mi, "config": {**mi["config"], "max_tokens": budget}}
        mode = "rerender" if category in RERENDER_CATEGORIES else "rerun"
        jobs.append(RepairJob(health.run_id, i, mi, ref, category, mode))
    by_model: dict[int, list[RepairJob]] = {}
    for job in jobs:
        by_model.setdefault(job.model_index, []).append(job)
    interleaved: list[RepairJob] = []
    queues = list(by_model.values())
    while queues:
        interleaved.extend(q.pop(0) for q in queues)
        queues = [q for q in queues if q]
    return interleaved


def estimate_cost(
    jobs: list[RepairJob],
    health: RunHealth,
    catalog: dict[str, dict[str, Any]],
    max_tokens_by_model: dict[int, int],
) -> dict[str, float]:
    """Rough USD estimate per model from the run's healthy results' token usage."""
    usage: dict[int, list[tuple[int, int]]] = {}
    for (ref, i), category in health.categories.items():
        entry = health.entries[(ref, i)]
        if category is None and entry:
            md = entry.get("result", {}).get("metadata", {})
            usage.setdefault(i, []).append((md.get("input_tokens") or 0, md.get("output_tokens") or 0))
    pooled = [u for lst in usage.values() for u in lst] or [(5000, 8000)]
    cost: dict[str, float] = {}
    for job in jobs:
        if job.mode != "rerun":
            continue
        name = job.model_info.get("model_name", "")
        pricing = (catalog.get(name) or {}).get("pricing") or {}
        samples = usage.get(job.model_index) or pooled
        inp = sum(s[0] for s in samples) / len(samples)
        out = sum(s[1] for s in samples) / len(samples)
        if job.category == TRUNCATED:
            out = max(out, token_budget(health.entries[(job.task, job.model_index)]) or 0)
        out = min(out, max_tokens_by_model.get(job.model_index, out))
        cost[name] = cost.get(name, 0.0) + inp * float(pricing.get("prompt") or 0) + out * float(pricing.get("completion") or 0)
    return cost


def execute_repairs(
    jobs: list[RepairJob],
    rm: ResultManager,
    datasets: MultiDatasetManager,
    *,
    workers: int = 6,
    api_key: str | None = None,
    log: Callable[[str], None] = print,
    stop_event: threading.Event | None = None,
) -> RepairReport:
    """Execute *jobs* concurrently, saving every result as soon as it is done.

    Jobs may span several runs; they share one ResultManager, whose per-file
    locks serialize writes to task result files that the runs have in common.
    """
    report = RepairReport()
    lock = threading.Lock()
    dead_models: dict[str, str] = {}
    runners: dict[tuple[str, int], LLMRunner] = {}
    run_configs: dict[str, dict[str, Any]] = {}
    done = 0

    def runner_for(job: RepairJob, mi: dict[str, Any]) -> LLMRunner:
        key = (job.run_id, job.model_index)
        with lock:
            if key not in runners:
                runners[key] = LLMRunner.from_config(runner_config_from_model_info(mi, api_key))
            return runners[key]

    def benchmark_config(run_id: str) -> dict[str, Any]:
        with lock:
            if run_id not in run_configs:
                run_configs[run_id] = rm._load_run_index(run_id).get("benchmark_config") or {}
            return run_configs[run_id]

    def execute(job: RepairJob) -> RepairOutcome:
        name = job.model_info.get("model_name", "")
        if stop_event is not None and stop_event.is_set():
            return RepairOutcome(job, skipped="stopped")
        if name in dead_models:
            return RepairOutcome(job, skipped="provider account error")
        started = time.time()
        ds, chart_id, task_id = job.task
        bc = benchmark_config(job.run_id)
        mi = job.model_info
        dm = datasets.get_manager(ds)
        chart = dm.get_chart(chart_id)
        task = dm.get_task(chart_id, task_id)
        levels = bc.get("chart_description_levels")
        executor = TaskExecutor(dm, TaskExecutorConfig(
            input_types=bc.get("input_types") or None,
            output_type=bc.get("output_type") or "d3",
            prompt_level=bc.get("prompt_level") or "Execution",
            chart_description_levels=levels,
        ))
        task_data = rm._load_task_results_file(ds, chart_id, task_id)
        old_entry = _find_entry_by_config_key(task_data, mi, bc)

        old_task_result: TaskResult | None = None
        if job.mode == "rerender":
            rd = dict(old_entry["result"])
            _merge_root_into_result(task_data, rd)
            old_task_result = TaskResult.from_dict(rd)
            exec_result = executor.rerender_task(
                task.raw_config,
                chart_id,
                old_task_result,
                supports_vision=bool(mi.get("supports_vision")),
                model_name=name,
            )
        else:
            try:
                exec_result = executor.run_task(runner_for(job, mi), task.raw_config, chart_id)
            except ProviderAccountError as e:
                with lock:
                    dead_models.setdefault(name, str(e))
                return RepairOutcome(job, skipped="provider account error", seconds=time.time() - started)

        description = build_chart_description(chart.chart_descriptions, levels) if levels else None
        task_result = process_task_result_after_run(
            exec_result,
            rm.get_task_dir(ds, chart_id, task_id),
            chart_id,
            task_id,
            chart.chart_dir,
            chart.chart_descriptions,
            exec_result.task_result.metadata.get("inputs_used", []),
            description,
            old_task_result,
        )
        rm.save_task_incremental(
            job.run_id, mi, bc, ds, chart_id, task_result, sub_run_id=f"{job.run_id}_m{job.model_index}",
        )
        if old_entry is not None:
            rm._cleanup_entry_rasters(ds, chart_id, task_id, old_entry)
        category = classify_entry({"result": task_result.to_dict(), "model_info": mi})
        return RepairOutcome(job, category=category, seconds=time.time() - started)

    def guarded(job: RepairJob) -> RepairOutcome:
        try:
            return execute(job)
        except Exception:
            return RepairOutcome(job, crashed=traceback.format_exc())

    with ThreadPoolExecutor(max_workers=max(1, workers)) as pool:
        futures = [pool.submit(guarded, job) for job in jobs]
        try:
            for future in as_completed(futures):
                outcome = future.result()
                done += 1
                report.outcomes.append(outcome)
                job = outcome.job
                status = (
                    "CRASH" if outcome.crashed
                    else f"skip ({outcome.skipped})" if outcome.skipped
                    else outcome.category or "ok"
                )
                log(
                    f"[{done}/{len(jobs)}] {job.mode:8s} {job.model_info.get('model_name', '')} "
                    f"{'/'.join(job.task)} ({job.category}) -> {status} {outcome.seconds:.0f}s"
                )
                if outcome.crashed:
                    log(outcome.crashed)
        except KeyboardInterrupt:
            if stop_event is not None:
                stop_event.set()
            for f in futures:
                f.cancel()
            raise

    report.account_errors = dict(dead_models)
    return report


def refresh_runs(
    rm: ResultManager, datasets: MultiDatasetManager, run_ids_: Iterable[str],
) -> None:
    for run_id in run_ids_:
        run_index = rm._load_run_index(run_id)
        tasks = expected_tasks(run_index, datasets)
        normalize_run(rm, tasks)
        rm.refresh_run_index(run_id, tasks)


def create_batch_run(
    rm: ResultManager,
    llm_configs: list[dict[str, Any]],
    benchmark_config: dict[str, Any],
    api_key: str | None = None,
) -> str:
    """Register a new batch run with fully resolved model infos; tasks are filled in by repairs."""
    start = datetime.now()
    run_id = rm.generate_batch_run_id(start)
    rm.init_run_index(run_id, start.isoformat(), benchmark_config, llm_configs, parallel=True)
    for i, cfg in enumerate(llm_configs):
        runner_cfg = {
            "type": cfg["provider"],
            **{k: v for k, v in cfg.items() if k != "provider"},
        }
        if api_key:
            runner_cfg["api_key"] = api_key
        model_info = LLMRunner.from_config(runner_cfg).get_model_info()
        rm.register_batch_sub_model_info(run_id, i, model_info)
    return run_id


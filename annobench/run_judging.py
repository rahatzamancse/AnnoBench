"""
VLM-judge scoring of whole benchmark runs.

Judges every successful (task, model) result of a run that the judge model
has not scored yet and appends the evaluation to the result entry.  Replies
the judge cannot score are retried and never stored, so a failed judgment
is picked up again by the next invocation.
"""

import json
import threading
import time
from collections import Counter
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

from annobench.evaluators import VLMJudge, VLMJudgeError
from annobench.models import ProviderAccountError
from annobench.result_health import classify_entry
from annobench.result_manager import ResultManager, has_vlm_evaluation
from annobench.run_manager import _resolve_api_key
from annobench.run_repair import RunHealth, TaskRef

JUDGE_ATTEMPTS = 3

# Measured with google/gemini-4-argon on annotation tasks (two chart rasters).
JUDGE_INPUT_TOKENS = 3400
JUDGE_OUTPUT_TOKENS = 250


@dataclass
class JudgeJob:
    run_id: str
    model_index: int
    model_name: str
    task: TaskRef
    entry: dict[str, Any]


@dataclass
class JudgeReport:
    counts: Counter = field(default_factory=Counter)
    failures: list[tuple[JudgeJob, str]] = field(default_factory=list)
    account_error: str | None = None


def judge_config(provider: str, model_name: str, *, max_tokens: int | None = None) -> dict[str, Any]:
    config = {
        "type": provider,
        "model_name": model_name,
        "supports_vision": True,
        "temperature": 0.0,
        "max_tokens": max_tokens,
    }
    config["api_key"] = _resolve_api_key(config)
    return config


def plan_judging(
    health: RunHealth,
    judge_model_name: str,
    *,
    task_types: dict[TaskRef, str],
    model_filter: list[str] | None = None,
    rejudge_before: str | None = None,
) -> list[JudgeJob]:
    """Healthy results with an annotated raster that *judge_model_name* has not scored,
    or scored before the ISO timestamp *rejudge_before*."""
    jobs: list[JudgeJob] = []
    for (ref, i), category in health.categories.items():
        entry = health.entries[(ref, i)]
        if category is not None or entry is None:
            continue
        name = health.models[i].get("model_name", "")
        if model_filter and not any(f in name for f in model_filter):
            continue
        task_type = task_types[ref]
        if task_type == "annotation" and not (entry.get("rasters") or {}).get("annotated"):
            continue
        evals = entry.get("vlm_evaluations") or []
        if rejudge_before:
            evals = [ev for ev in evals if str((ev.get("judge_model") or {}).get("timestamp") or "") >= rejudge_before]
        if has_vlm_evaluation(evals, task_type, judge_model_name):
            continue
        jobs.append(JudgeJob(health.run_id, i, name, ref, entry))
    return jobs


def plan_judging_stored(
    rm: ResultManager,
    judge_model_name: str,
    *,
    task_refs: set[TaskRef] | None = None,
    model_filter: list[str] | None = None,
    rejudge_before: str | None = None,
) -> tuple[list[JudgeJob], dict[TaskRef, dict[str, Any]]]:
    """Like plan_judging, over every stored result instead of one run's, including results
    made before runs were tracked. Also returns the task roots of the planned jobs."""
    jobs: list[JudgeJob] = []
    roots: dict[TaskRef, dict[str, Any]] = {}
    for path in sorted(rm.results_dir.glob("*/*/*/results.json")):
        root = json.loads(path.read_text())
        ref = (root["dataset_id"], root["chart_id"], root["task_id"])
        if task_refs is not None and ref not in task_refs:
            continue
        task_type = root.get("task_type", "qa")
        for entry in root.get("task_results") or []:
            name = (entry.get("model_info") or {}).get("model_name", "")
            if classify_entry(entry) is not None:
                continue
            if model_filter and not any(f in name for f in model_filter):
                continue
            if task_type == "annotation" and not (entry.get("rasters") or {}).get("annotated"):
                continue
            evals = entry.get("vlm_evaluations") or []
            if rejudge_before:
                evals = [ev for ev in evals if str((ev.get("judge_model") or {}).get("timestamp") or "") >= rejudge_before]
            if has_vlm_evaluation(evals, task_type, judge_model_name):
                continue
            jobs.append(JudgeJob(entry.get("run_id") or "", -1, name, ref, entry))
            roots[ref] = root
    return jobs, roots


def estimate_judging_cost(jobs: list[JudgeJob], pricing: dict[str, Any] | None) -> float | None:
    if not pricing:
        return None
    per_job = (
        JUDGE_INPUT_TOKENS * float(pricing.get("prompt") or 0)
        + JUDGE_OUTPUT_TOKENS * float(pricing.get("completion") or 0)
    )
    return per_job * len(jobs)


def execute_judging(
    jobs: list[JudgeJob],
    rm: ResultManager,
    config: dict[str, Any],
    *,
    provider: str,
    task_roots: dict[TaskRef, dict[str, Any]],
    workers: int = 8,
    log: Callable[[str], None] = print,
    stop_event: threading.Event | None = None,
) -> JudgeReport:
    judge = VLMJudge(config)
    report = JudgeReport()
    stop = stop_event or threading.Event()
    lock = threading.Lock()
    done = 0

    def judge_one(job: JudgeJob) -> dict[str, Any]:
        root = task_roots[job.task]
        result = job.entry.get("result") or {}
        task_data = {
            "task_id": job.task[2],
            "chart_id": job.task[1],
            "task_type": root.get("task_type", "qa"),
            "prompt": result.get("prompt", ""),
            "model_output": result.get("model_output", ""),
            "expected_answers": root.get("expected_answers"),
            "expected_annotations": root.get("expected_annotations"),
            "annotation_rasters": job.entry.get("rasters"),
        }
        task_dir = str(rm.get_task_dir(*job.task))
        attempt = 1
        while True:
            try:
                return judge.judge_task(task_data, task_dir=task_dir)
            except VLMJudgeError:
                if attempt >= JUDGE_ATTEMPTS:
                    raise
                time.sleep(2 * attempt)
                attempt += 1

    def run(job: JudgeJob) -> None:
        nonlocal done
        if stop.is_set():
            return
        started = time.monotonic()
        try:
            judged = judge_one(job)
        except ProviderAccountError as e:
            with lock:
                report.account_error = str(e)
                report.counts["account_error"] += 1
            stop.set()
            return
        except Exception as e:
            with lock:
                report.counts["failed"] += 1
                report.failures.append((job, str(e)))
                done += 1
                log(f"[{done}/{len(jobs)}] FAILED {job.model_name} {'/'.join(job.task)}: {str(e)[:200]}")
            return
        rm.set_vlm_eval_for_task(
            *job.task,
            job.entry["model_info"],
            job.entry["benchmark_config"],
            {
                "judge_model": {
                    "provider": provider,
                    "model_name": config["model_name"],
                    "timestamp": datetime.now().isoformat(),
                },
                "scores": judged["scores"],
                "explanation": judged.get("explanation", ""),
                "issues": judged.get("issues", []),
            },
            annotated_raster=(job.entry.get("rasters") or {}).get("annotated"),
        )
        with lock:
            report.counts["judged"] += 1
            done += 1
            scores = " ".join(f"{k[:4]}={v:g}" for k, v in judged["scores"].items())
            log(f"[{done}/{len(jobs)}] {job.model_name} {'/'.join(job.task)} {scores} "
                f"{time.monotonic() - started:.0f}s")

    with ThreadPoolExecutor(max_workers=workers) as pool:
        for future in as_completed([pool.submit(run, job) for job in jobs]):
            future.result()
    return report

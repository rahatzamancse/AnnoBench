"""Tidy views of stored AnnoBench results for the paper analysis.

Every stored task-result entry becomes one row of ``load_entries``. Entries
that failed because of the model (output that does not parse or render, is
cut off at the output limit, is refused, or whose input exceeds the context
window) score 0 on every rubric dimension for every evaluator, the
benchmark's scoring policy. Entries that failed because of the provider or the
rendering environment are not model behavior and are dropped.
"""

import hashlib
import itertools
import json
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from annobench.result_health import (
    BAD_FORMAT,
    EMPTY_OUTPUT,
    INPUT_TOO_LARGE,
    REFUSED,
    RENDER_MODEL,
    TRUNCATED,
    classify_entry,
)

DIMS = ["Precise", "Visible", "Relevant", "Preservant", "Consistent"]
MODEL_FAILURES = frozenset({RENDER_MODEL, BAD_FORMAT, EMPTY_OUTPUT, REFUSED, TRUNCATED, INPUT_TOO_LARGE})

HUMAN_RATED_MODELS = ["gpt-5.2", "claude-sonnet-4-20250514", "gemini-2.5-flash", "gemma3:27b", "deepseek-r1:14b"]
HUMAN_RATED_JUDGES = ["gpt-5.2", "claude-sonnet-4-20250514", "gemini-2.5-flash"]
JUDGE_RATED_MODELS = [
    "anthropic/claude-opus-5.5",
    "~openai/gpt-sol-latest",
    "moonshotai/kimi-k3",
    "x-ai/grok-4.7",
    "meta/muse-spark-1.3",
    "z-ai/glm-5.3",
]
JUDGE_RATED_JUDGES = ["google/gemini-4-argon", "anthropic/claude-opus-5.5"]
JUDGE_RATED_RUN_PREFIX = "batch_2026-10"

FULL_DESCRIPTION = ("basic-description", "elemental-and-encoding", "perceptual-cognitive", "statistical-and-relational")
MID_DESCRIPTION = ("basic-description", "elemental-and-encoding")
REPRESENTATION_LABELS = {"d3": "D3", "vega": "Vega", "svg": "SVG", "raster": "Raster", "vegalite": "Vega-Lite"}


def description_condition(levels: list[str] | None) -> str:
    key = tuple(sorted(levels or []))
    if not key:
        return "none"
    if key == FULL_DESCRIPTION:
        return "full"
    if key == MID_DESCRIPTION:
        return "mid"
    if key == ("basic-description",):
        return "basic"
    return "other"


def _manual_scores(result: dict) -> dict[str, dict[str, float]]:
    out = {}
    for rater, ev in (result.get("manual_evaluations") or {}).items():
        responses = ((ev or {}).get("manual_evaluation_results") or {}).get("responses") or []
        scores = {r["question_id"].capitalize(): float(r["value"]) for r in responses if r.get("value") is not None}
        if set(DIMS) <= set(scores):
            out[rater] = {d: scores[d] for d in DIMS}
    return out


def _vlm_scores(entry: dict) -> dict[str, dict[str, float]]:
    out = {}
    for ev in entry.get("vlm_evaluations") or []:
        scores = ev.get("scores") or {}
        if set(DIMS) <= set(scores) and all(scores[d] is not None for d in DIMS):
            out[ev["judge_model"]["model_name"]] = {d: float(scores[d]) for d in DIMS}
    return out


def load_entries(results_dir: str | Path) -> pd.DataFrame:
    """All stored entries except those that failed for provider or infrastructure reasons."""
    rows = []
    for path in sorted(Path(results_dir).glob("*/*/*/results.json")):
        root = json.loads(path.read_text())
        for entry in root.get("task_results") or []:
            result = entry.get("result") or {}
            md = result.get("metadata") or {}
            bc = entry.get("benchmark_config") or {}
            run_id = entry.get("run_id") or ""
            category = classify_entry(entry)
            if category is not None and category not in MODEL_FAILURES:
                continue
            rows.append({
                "dataset": root["dataset_id"],
                "chart": root["chart_id"],
                "task": root["task_id"],
                "task_ref": f"{root['dataset_id']}/{root['chart_id']}/{root['task_id']}",
                "tags": root.get("tags") or {},
                "model": (entry.get("model_info") or {}).get("model_name", ""),
                "run_id": run_id,
                "sample": "judge-rated" if run_id.startswith(JUDGE_RATED_RUN_PREFIX) else "human-rated",
                "input": "+".join(bc.get("input_types") or []),
                "output": bc.get("output_type"),
                "prompt_level": bc.get("prompt_level"),
                "description": description_condition(bc.get("chart_description_levels")),
                "failure": category,
                "failed": category is not None,
                "input_tokens": md.get("input_tokens") or 0,
                "output_tokens": md.get("output_tokens") or 0,
                "output_digest": _digest(result.get("model_output")),
                "prompt_digest": _digest(result.get("prompt")),
                "human": _manual_scores(result),
                "vlm": _vlm_scores(entry),
            })
    df = pd.DataFrame(rows)
    df["representation"] = [
        REPRESENTATION_LABELS.get(o, o) if i == o else f"{REPRESENTATION_LABELS.get(i, i)}->{REPRESENTATION_LABELS.get(o, o)}"
        for i, o in zip(df["input"], df["output"])
    ]
    return df


HUMAN_STUDIES = {
    "representation": "annobench-e1-representation-part-[1-5]_all.json",
    "prompt-description": "e2-e3/annobench-e2-description-e3-prompt-level-part-*_all.json",
}
_QUESTION_DIMS = {
    "Is the annotation targeting the right visual element and correctly placed?": "Precise",
    "Is the annotation clearly visible without overlap or blurriness?": "Visible",
    "Is the annotation relevant and accurate for the annotation task?": "Relevant",
    "Is the original chart preserved while adding these annotations?": "Preservant",
    "Are the annotations stylistically consistent with the original chart design?": "Consistent",
}


def _digest(text: str | None) -> str | None:
    return hashlib.sha1(text.encode()).hexdigest() if text else None


def _study_trials(misc_dir: Path) -> list[dict]:
    trials = []
    for study, pattern in HUMAN_STUDIES.items():
        for path in sorted(misc_dir.glob(pattern)):
            for participant in json.loads(path.read_text()):
                for answer in participant["answers"].values():
                    params = answer.get("parameters") or {}
                    if not params.get("configGroup"):
                        continue
                    meta = params["meta"]
                    bc = meta["benchmarkConfig"]
                    ratings = (answer.get("answer") or {}).get("ratings") or {}
                    trials.append({
                        "study": study,
                        "participant": participant["participantId"],
                        "model": meta["modelInfo"]["model_name"],
                        "task_ref": f"{meta['datasetId']}/{params['chartId']}/{params['taskId']}",
                        "dataset": meta["datasetId"],
                        "output": bc["output_type"],
                        "prompt_level": bc["prompt_level"],
                        "description": description_condition(bc.get("chart_description_levels")),
                        "digest": _digest(params.get("modelOutput")),
                        "scores": {_QUESTION_DIMS[q]: float(v) for q, v in ratings.items()},
                    })
    return trials


def _candidates(trial: dict, rated: pd.DataFrame) -> list[int]:
    """Stored entries the trial may have shown; library charts store only the descriptions they have."""
    same = rated[
        (rated["model"] == trial["model"]) & (rated["task_ref"] == trial["task_ref"])
        & (rated["output"] == trial["output"]) & (rated["prompt_level"] == trial["prompt_level"])
    ]
    if trial["digest"]:
        same = same[same["output_digest"] == trial["digest"]]
    elif trial["description"] == "none":
        same = same[same["description"] == "none"]
    elif trial["dataset"] == "professional-charts":
        same = same[same["description"] == trial["description"]]
    else:
        same = same[same["description"] == "basic"]
    return list(same.index)


def load_human_study(misc_dir: str | Path, entries: pd.DataFrame) -> pd.DataFrame:
    """Human ratings from the ReVISit exports, one row per (trial, rater, dimension).

    A trial's condition is the configuration the study requested. Its stored
    entry (failure status, VLM scores) is the one with that configuration; when
    a library chart has two such entries (its mid and full descriptions are the
    same text), the one whose imported ratings match the trial is used. Raters
    get the stable ids under which their ratings were imported.
    """
    rated = entries[entries["sample"] == "human-rated"]
    trials = _study_trials(Path(misc_dir))
    for t in trials:
        t["candidates"] = _candidates(t, rated)
    raters = _stable_rater_ids(trials, entries)
    for t in trials:
        t["rater"] = raters[t["participant"]]
        t["entry"] = t["candidates"][0] if len(t["candidates"]) == 1 else None
    _assign_shared_candidates([t for t in trials if len(t["candidates"]) > 1], entries)
    rows = []
    for t in trials:
        entry, rater = t["entry"], t["rater"]
        for dim, score in t["scores"].items():
            rows.append({
                **{k: t[k] for k in ("study", "participant", "model", "task_ref", "dataset", "prompt_level", "description")},
                "representation": REPRESENTATION_LABELS[t["output"]],
                "rater": rater,
                "entry": entry,
                "dim": dim,
                "score": score,
            })
    return pd.DataFrame(rows)


def _agreement(group: list[dict], condition: tuple, entry: int, entries: pd.DataFrame) -> int:
    """Ratings of *group*'s trials in *condition* that equal the ratings imported into *entry*."""
    return sum(
        entries.at[entry, "human"].get(t["rater"], {}).get(d) == s
        for t in group if (t["study"], t["description"]) == condition
        for d, s in t["scores"].items()
    )


def _assign_shared_candidates(trials: list[dict], entries: pd.DataFrame) -> None:
    """Give conditions that share candidate entries distinct entries, by best rating agreement."""
    groups: dict[tuple, list[dict]] = {}
    for t in trials:
        groups.setdefault(tuple(t["candidates"]), []).append(t)
    for candidates, group in groups.items():
        conditions = sorted({(t["study"], t["description"]) for t in group})
        if len(conditions) > len(candidates):
            continue
        best = max(
            itertools.permutations(candidates, len(conditions)),
            key=lambda perm, g=group, c=conditions: sum(_agreement(g, ci, e, entries) for ci, e in zip(c, perm)),
        )
        for t in group:
            t["entry"] = best[conditions.index((t["study"], t["description"]))]


def _stable_rater_ids(trials: list[dict], entries: pd.DataFrame) -> dict[str, str]:
    """Map each study participant to the imported rater id whose stored ratings it matches most."""
    votes: dict[str, dict[str, int]] = {}
    for t in trials:
        if len(t["candidates"]) != 1:
            continue
        for rater, scores in entries.at[t["candidates"][0], "human"].items():
            agree = sum(scores[d] == s for d, s in t["scores"].items())
            votes.setdefault(t["participant"], {}).setdefault(rater, 0)
            votes[t["participant"]][rater] += agree
    return {p: max(v, key=v.get) for p, v in votes.items()}

"""Numbers, tables, and figures of the AnnoBench paper, computed from stored results.

    uv run --group paper python scripts/paper/report.py --results-dir RESULTS --out ../Paper

Writes ``generated/*.tex`` (macros and tables), ``generated/analysis.json``,
and ``figs/generated/*.pdf`` under --out.
"""

import argparse
import json
import os
import re
import sys
from collections import Counter
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from data import (
    DIMS,
    HUMAN_RATED_JUDGES,
    HUMAN_RATED_MODELS,
    JUDGE_RATED_JUDGES,
    JUDGE_RATED_MODELS,
    load_entries,
    load_human_study,
)
from figures import (
    plot_factorial,
    plot_factorial_paired,
    plot_factorial_ridge,
    plot_human_rated,
    plot_models,
)
from stats import (
    art_anova,
    cluster_bootstrap,
    cohen_kappa,
    friedman,
    holm,
    spearman,
    wilcoxon,
)

from annobench.run_repair import openrouter_catalog

REPO = Path(__file__).resolve().parents[2]
OVERALL = "Overall"
SCORES = DIMS + [OVERALL]
SCORE_HEADER = "Prec. & Vis. & Rel. & Pres. & Cons. & All"

MODEL_LABELS = {
    "gpt-5.2": "GPT-5.2",
    "claude-sonnet-4-20250514": "Claude Sonnet 4",
    "gemini-2.5-flash": "Gemini 2.5 Flash",
    "gemma3:27b": "Gemma 3 27B",
    "deepseek-r1:14b": "DeepSeek-R1 14B",
    "anthropic/claude-opus-5.5": "Claude Opus 5.5",
    "~openai/gpt-sol-latest": "GPT-6.1 Sol",
    "moonshotai/kimi-k3": "Kimi K3",
    "x-ai/grok-4.7": "Grok 4.7",
    "meta/muse-spark-1.3": "Muse Spark 1.3",
    "z-ai/glm-5.3": "GLM-5.3",
    "google/gemini-4-argon": "Gemini 4 Argon",
}
JUDGE_OF_MODEL = {"gpt-5.2": "gpt-5.2", "claude-sonnet-4-20250514": "claude-sonnet-4-20250514",
                  "gemini-2.5-flash": "gemini-2.5-flash", "anthropic/claude-opus-5.5": "anthropic/claude-opus-5.5"}
REPRESENTATIONS = ["D3", "Vega", "SVG", "Raster"]
FACTORIAL_CELLS = [(r, p) for p in ("Execution", "Intent") for r in ("D3", "Vega", "SVG")]
FACTORIAL_FACTORS = ["representation", "prompt_level", "description"]
FACTORIAL_DESCRIPTIONS = ["none", "full"]
PARTIAL_CELLS = {("meta/muse-spark-1.3", "D3", "Intent"), ("meta/muse-spark-1.3", "Vega", "Intent")}
CROSS_GENERATION_MODELS = ["gpt-5.2", "gemini-2.5-flash", "anthropic/claude-opus-5.5", "~openai/gpt-sol-latest",
                           "moonshotai/kimi-k3", "x-ai/grok-4.7", "z-ai/glm-5.3"]
PAIR = ["task_ref", "representation", "prompt_level", "description", "prompt_digest"]


# ---------------------------------------------------------------------------
# Score frames
# ---------------------------------------------------------------------------

def _with_overall(frame: pd.DataFrame, value_cols: list[str], keys: list[str]) -> pd.DataFrame:
    overall = frame.groupby(keys, dropna=False)[value_cols].mean().reset_index().assign(dim=OVERALL)
    return pd.concat([frame, overall], ignore_index=True)


def _vlm_mean(entry: pd.Series, judges: list[str], dim: str) -> float:
    if entry["failed"]:
        return 0.0
    scores = [entry["vlm"][j][dim] for j in judges if j in entry["vlm"]]
    return float(np.mean(scores)) if scores else np.nan


def human_outputs(study: pd.DataFrame, entries: pd.DataFrame) -> pd.DataFrame:
    """One row per rated (condition, output, dimension): raw rater mean, reconciled consensus, VLM judge mean."""
    s = study.dropna(subset=["entry"]).astype({"entry": int})
    keys = ["study", "model", "task_ref", "dataset", "representation", "prompt_level", "description", "entry", "dim"]
    frame = s.groupby(keys).agg(raw=("score", "mean"), raters=("rater", "nunique")).reset_index()
    frame["consensus"] = [
        float(np.mean([r[d] for r in entries.at[e, "human"].values()])) if entries.at[e, "human"] else np.nan
        for e, d in zip(frame["entry"], frame["dim"])
    ]
    frame["vlm"] = [_vlm_mean(entries.loc[e], HUMAN_RATED_JUDGES, d) for e, d in zip(frame["entry"], frame["dim"])]
    frame["vlm_current"] = [_vlm_mean(entries.loc[e], JUDGE_RATED_JUDGES, d) for e, d in zip(frame["entry"], frame["dim"])]
    for j in HUMAN_RATED_JUDGES + JUDGE_RATED_JUDGES:
        frame[j] = [
            0.0 if entries.at[e, "failed"] else entries.at[e, "vlm"].get(j, {}).get(d, np.nan)
            for e, d in zip(frame["entry"], frame["dim"])
        ]
    frame["failed"] = frame["entry"].map(entries["failed"])
    value_cols = ["raw", "consensus", "vlm", "vlm_current"] + HUMAN_RATED_JUDGES + JUDGE_RATED_JUDGES
    out = _with_overall(frame, value_cols, [k for k in keys if k != "dim"] + ["failed"])
    out["tags"] = out["entry"].map(entries["tags"])
    return out


def judge_rated_outputs(entries: pd.DataFrame) -> pd.DataFrame:
    """One row per (output, dimension) with the mean score of the current judges; failures score 0.
    Covers the current models' runs and the earlier models' outputs."""
    e = entries[((entries["sample"] == "judge-rated") & entries["model"].isin(JUDGE_RATED_MODELS))
                | ((entries["sample"] == "human-rated") & entries["model"].isin(HUMAN_RATED_MODELS))]
    rows = []
    for idx, row in e.iterrows():
        for d in DIMS:
            rows.append({
                "entry": idx, "sample": row["sample"], "model": row["model"], "task_ref": row["task_ref"],
                "dataset": row["dataset"], "representation": row["representation"], "prompt_level": row["prompt_level"],
                "description": row["description"], "prompt_digest": row["prompt_digest"], "dim": d,
                "failed": row["failed"], "failure": row["failure"], "tags": row["tags"],
                "vlm": _vlm_mean(row, JUDGE_RATED_JUDGES, d),
                **{j: (0.0 if row["failed"] else row["vlm"].get(j, {}).get(d, np.nan)) for j in JUDGE_RATED_JUDGES},
            })
    frame = pd.DataFrame(rows)
    keys = ["entry", "sample", "model", "task_ref", "dataset", "representation", "prompt_level", "description",
            "prompt_digest", "failed", "failure"]
    out = _with_overall(frame, ["vlm"] + JUDGE_RATED_JUDGES, keys)
    out["tags"] = out["entry"].map(entries["tags"])
    return out


def main_sample(frame: pd.DataFrame) -> pd.DataFrame:
    """Current models' rows of the 60-task sample: no descriptions, and no (model, representation, prompt level)
    cell that covers only some of the professional tasks."""
    partial = np.array([key in PARTIAL_CELLS for key in zip(frame["model"], frame["representation"], frame["prompt_level"])],
                       dtype=bool)
    return frame[(frame["sample"] == "judge-rated") & (frame["description"] == "none") & ~partial]


def current_runs(frame: pd.DataFrame) -> pd.DataFrame:
    return frame[frame["sample"] == "judge-rated"]


def shared_conditions(frame: pd.DataFrame) -> pd.DataFrame:
    """Rows of the conditions (representation, prompt level, description) that every model of the frame has."""
    cond = [c for c in ("representation", "prompt_level", "description") if c in frame.columns]
    models = frame["model"].nunique()
    per = frame.groupby(cond)["model"].nunique()
    keep = per.index[per == models]
    return frame.set_index(cond).loc[keep].reset_index()


# ---------------------------------------------------------------------------
# Analyses
# ---------------------------------------------------------------------------

def inter_rater(study: pd.DataFrame) -> dict:
    """Agreement of the two raters' independent ratings over all rated trials, per dimension."""
    trial = ["study", "model", "task_ref", "representation", "prompt_level", "description", "dim"]
    wide = study.pivot_table(index=trial, columns="rater", values="score").dropna()
    a_col, b_col = wide.columns[:2]
    out = {}
    for d in DIMS:
        x = wide.xs(d, level="dim")
        a, b = x[a_col].to_numpy(), x[b_col].to_numpy()
        out[d] = {
            "n": len(a),
            "exact": float((a == b).mean()),
            "within1": float((np.abs(a - b) <= 1).mean()),
            "kappa": cohen_kappa(a, b),
            "kappa_quadratic": cohen_kappa(a, b, "quadratic"),
            "mad": float(np.abs(a - b).mean()),
        }
    return out


def reconciliation(study: pd.DataFrame, entries: pd.DataFrame) -> dict:
    s = study.dropna(subset=["entry"]).astype({"entry": int}).drop_duplicates(["entry", "dim", "rater"])
    changed = sum(
        entries.at[e, "human"].get(r, {}).get(d, v) != v
        for e, d, r, v in zip(s["entry"], s["dim"], s["rater"], s["score"])
    )
    trials = study.groupby(["study", "model", "task_ref", "representation", "prompt_level", "description"]).ngroups
    return {"ratings": len(s), "changed": int(changed), "outputs": int(s["entry"].nunique()), "trials": int(trials)}


def describe(frame: pd.DataFrame, by: list[str], values: list[str]) -> list[dict]:
    rows = []
    for key, g in frame.groupby(by, dropna=False):
        key = key if isinstance(key, tuple) else (key,)
        row = dict(zip(by, key))
        row["n"] = int(g["entry"].nunique())
        for v in values:
            vals = g[v].dropna()
            if len(vals):
                m, lo, hi = cluster_bootstrap(vals, g.loc[vals.index, "task_ref"])
                row[v] = {"mean": m, "lo": lo, "hi": hi}
        rows.append(row)
    return rows


def _paired(frame: pd.DataFrame, condition: str, levels: list[str], value: str, block: list[str]) -> pd.DataFrame:
    sub = frame[frame[condition].isin(levels)]
    return sub.pivot_table(index=block, columns=condition, values=value, aggfunc="mean")[levels]


def condition_tests(frame: pd.DataFrame, condition: str, levels: list[str], value: str, block: list[str]) -> dict:
    """Per dimension: Friedman across *levels* (or Wilcoxon for two), and Holm-corrected pairwise Wilcoxon.

    Empty when a level has no rows yet.
    """
    if not set(levels) <= set(frame[condition]):
        return {}
    out = {}
    for d in SCORES:
        table = _paired(frame[frame["dim"] == d], condition, levels, value, block).dropna()
        entry = {"blocks": len(table)}
        if len(levels) > 2:
            entry["friedman"] = friedman(table)
        pairs = [(a, b) for i, a in enumerate(levels) for b in levels[i + 1:]]
        tests = [wilcoxon(table[a].to_numpy(), table[b].to_numpy()) for a, b in pairs]
        for (a, b), t, p in zip(pairs, tests, holm([t["p"] for t in tests])):
            entry[f"{a} vs {b}"] = {**t, "p_holm": p}
        out[d] = entry
    return out


def human_vlm_agreement(frame: pd.DataFrame, condition: str, levels: list[str]) -> dict:
    """Spearman rho between human consensus and VLM judges on outputs that rendered."""
    ok = frame[~frame["failed"]]
    out = {}
    for level in levels:
        sub = ok[ok[condition] == level]
        out[level] = {}
        for d in SCORES:
            q = sub[sub["dim"] == d].dropna(subset=["consensus"])
            row = {"n": len(q)}
            for judge in ["vlm", "vlm_current"] + HUMAN_RATED_JUDGES + JUDGE_RATED_JUDGES:
                v = q[judge].notna()
                row[judge] = spearman(q.loc[v, "consensus"], q.loc[v, judge])
            out[level][d] = row
    return out


def vlm_bias(frame: pd.DataFrame, condition: str, levels: list[str], value: str = "vlm") -> dict:
    """Mean VLM (*value*) minus human consensus on rendered outputs, with task-cluster intervals."""
    ok = frame[~frame["failed"]].dropna(subset=["consensus", value])
    out = {}
    for level in levels:
        out[level] = {}
        for d in SCORES:
            q = ok[(ok[condition] == level) & (ok["dim"] == d)]
            if len(q):
                m, lo, hi = cluster_bootstrap(q[value] - q["consensus"], q["task_ref"])
                out[level][d] = {"mean": m, "lo": lo, "hi": hi, "n": len(q)}
    return out


def self_preference_with_humans(frame: pd.DataFrame) -> dict:
    """For each judge that also generated outputs: (judge - human) on its own outputs vs on other models' outputs."""
    ok = frame[(~frame["failed"]) & (frame["dim"] == OVERALL)].dropna(subset=["consensus"])
    out = {}
    for model, judge in JUDGE_OF_MODEL.items():
        if model not in HUMAN_RATED_MODELS:
            continue
        q = ok.dropna(subset=[judge])
        own, other = q[q["model"] == model], q[q["model"] != model]
        bo = cluster_bootstrap(own[judge] - own["consensus"], own["task_ref"])
        bt = cluster_bootstrap(other[judge] - other["consensus"], other["task_ref"])
        out[judge] = {"own": bo, "other": bt, "n_own": len(own), "n_other": len(other),
                      "difference": bo[0] - bt[0], "mannwhitney_p": _mannwhitney(own[judge] - own["consensus"],
                                                                                other[judge] - other["consensus"])}
    return out


def _mannwhitney(a: pd.Series, b: pd.Series) -> float:
    from scipy.stats import mannwhitneyu
    return float(mannwhitneyu(a, b).pvalue)


def dimension_correlations(frame: pd.DataFrame, value: str) -> dict:
    ok = frame[(~frame["failed"]) & (frame["dim"].isin(DIMS))]
    wide = ok.pivot_table(index="entry", columns="dim", values=value, aggfunc="mean")[DIMS].dropna()
    corr = wide.corr(method="spearman")
    off = corr.to_numpy()[np.triu_indices(len(DIMS), 1)]
    return {"n": len(wide), "matrix": corr.round(3).to_dict(), "min": float(off.min()), "max": float(off.max()),
            "median": float(np.median(off))}


def tag_value(tags, prefix: str) -> list[str]:
    return [t.split("-", 1)[1] for t in tags or [] if t.startswith(prefix + "-")]


def by_tier(frame: pd.DataFrame, value: str) -> dict:
    sub = frame[frame["dim"] == OVERALL].copy()
    sub["difficulty"] = [(tag_value(t, "difficulty") or ["unknown"])[0] for t in sub["tags"]]
    sub["source"] = [(tag_value(t, "annotation_source") or ["unknown"])[0] for t in sub["tags"]]
    sub["corpus"] = np.where(sub["dataset"] == "professional-charts", "professional", "library")
    out = {}
    for col in ("difficulty", "source", "corpus"):
        out[col] = {}
        for level, g in sub.groupby(col):
            vals = g[value].dropna()
            if len(vals):
                m, lo, hi = cluster_bootstrap(vals, g.loc[vals.index, "task_ref"])
                out[col][level] = {"mean": m, "lo": lo, "hi": hi, "outputs": len(vals), "tasks": int(g["task_ref"].nunique()),
                                   "failure_rate": float(g["failed"].mean())}
    return out


def task_spread(frame: pd.DataFrame, value: str) -> dict:
    """How many tasks every model solves well, and how many no model does, at the task level."""
    sub = frame[frame["dim"] == OVERALL]
    per = sub.groupby(["task_ref", "model"])[value].mean().unstack()
    best = per.max(axis=1)
    worst = per.min(axis=1)
    return {
        "tasks": len(per),
        "all_models_at_least_2_5": int((worst >= 2.5).sum()),
        "no_model_reaches_2": int((best < 2).sum()),
        "median_task_range": float((best - worst).median()),
        "task_mean_quartiles": [float(q) for q in per.mean(axis=1).quantile([0.25, 0.5, 0.75])],
    }


def judge_agreement(frame: pd.DataFrame) -> dict:
    ok = frame[(~frame["failed"])].dropna(subset=JUDGE_RATED_JUDGES)
    a, b = JUDGE_RATED_JUDGES
    out = {}
    for d in SCORES:
        q = ok[ok["dim"] == d]
        row = {"n": len(q), "spearman": spearman(q[a], q[b]),
               "mean_difference": float((q[b] - q[a]).mean())}
        if d in DIMS:
            row["kappa_quadratic"] = cohen_kappa(q[a].round().to_numpy(), q[b].round().to_numpy(), "quadratic")
            row["exact"] = float((q[a] == q[b]).mean())
        out[d] = row
    return out


def self_preference_between_judges(frame: pd.DataFrame) -> dict:
    """Claude Opus 5.5 as judge minus Gemini 4 Argon, on Opus outputs vs on the other models' outputs."""
    gemini, opus = JUDGE_RATED_JUDGES
    ok = frame[(~frame["failed"]) & (frame["dim"] == OVERALL)].dropna(subset=JUDGE_RATED_JUDGES)
    own = ok[ok["model"] == opus]
    other = ok[ok["model"] != opus]
    bo = cluster_bootstrap(own[opus] - own[gemini], own["task_ref"])
    bt = cluster_bootstrap(other[opus] - other[gemini], other["task_ref"])
    ranks = {}
    for judge in JUDGE_RATED_JUDGES:
        means = ok.groupby("model")[judge].mean().sort_values(ascending=False)
        ranks[judge] = {m: int(i + 1) for i, m in enumerate(means.index)}
    return {"own": bo, "other": bt, "difference": bo[0] - bt[0], "n_own": len(own), "n_other": len(other),
            "mannwhitney_p": _mannwhitney(own[opus] - own[gemini], other[opus] - other[gemini]), "ranks": ranks}


def failures(entries: pd.DataFrame) -> dict:
    out = {}
    for sample, models in (("human_rated", HUMAN_RATED_MODELS), ("judge_rated", JUDGE_RATED_MODELS)):
        e = entries[(entries["sample"] == sample.replace("_", "-")) & entries["model"].isin(models)]
        e = e[e["human"].map(len) > 0] if sample == "human_rated" else main_sample(e)
        rows = []
        for (model, rep, level), g in e.groupby(["model", "representation", "prompt_level"]):
            rows.append({"model": model, "representation": rep, "prompt_level": level, "outputs": len(g),
                         "failed": int(g["failed"].sum()), "categories": dict(Counter(g["failure"].dropna()))})
        out[sample] = rows
    return out


def factorial(frame: pd.DataFrame) -> dict:
    """ART ANOVA over representation x prompt level x description on the professional tasks.

    Uses the models run in every cell and the tasks each of them has in every cell; the
    models' scores are averaged per task and cell, so tasks are the repeated-measures unit.
    """
    sub = frame[(frame["dataset"] == "professional-charts") & frame["description"].isin(FACTORIAL_DESCRIPTIONS)]
    n_cells = len(FACTORIAL_CELLS) * len(FACTORIAL_DESCRIPTIONS)
    overall = sub[sub["dim"] == OVERALL]
    per_model = overall.groupby("model")[FACTORIAL_FACTORS].apply(lambda g: len(g.drop_duplicates()))
    models = sorted(per_model.index[per_model == n_cells])
    sub = sub[sub["model"].isin(models)]
    per_task = sub[sub["dim"] == OVERALL].groupby("task_ref")[["model", *FACTORIAL_FACTORS]].apply(
        lambda g: len(g.drop_duplicates()))
    tasks = per_task.index[per_task == len(models) * n_cells]
    sub = sub[sub["task_ref"].isin(tasks)]
    block = ["model", "task_ref"]
    out = {"models": models, "tasks": len(tasks), "outputs": int(sub["entry"].nunique()), "anova": {}, "cells": {}}
    for d in SCORES:
        q = sub[sub["dim"] == d].groupby(["task_ref", *FACTORIAL_FACTORS], as_index=False)["vlm"].mean()
        out["anova"][d] = art_anova(q, "vlm", "task_ref", FACTORIAL_FACTORS).to_dict("records")
        cells = describe(sub[sub["dim"] == d], FACTORIAL_FACTORS, ["vlm"])
        for c in cells:
            m = (
                (q["representation"] == c["representation"])
                & (q["prompt_level"] == c["prompt_level"])
                & (q["description"] == c["description"])
            )
            c["task_means"] = [float(x) for x in q.loc[m, "vlm"]]
        out["cells"][d] = cells
    out["margins"] = {f: describe(sub, [f, "dim"], ["vlm"]) for f in FACTORIAL_FACTORS}
    out["description_tests"] = {
        "all": condition_tests(sub, "description", FACTORIAL_DESCRIPTIONS, "vlm", [*block, "representation", "prompt_level"]),
        "rendered": condition_tests(sub[~sub["failed"]], "description", FACTORIAL_DESCRIPTIONS, "vlm",
                                    [*block, "representation", "prompt_level"]),
        **{f"{r} {p}": condition_tests(sub[(sub["representation"] == r) & (sub["prompt_level"] == p)], "description",
                                       FACTORIAL_DESCRIPTIONS, "vlm", block) for r, p in FACTORIAL_CELLS},
    }
    out["failure_rates"] = [{"representation": r, "prompt_level": p, "description": d, "rate": float(g["failed"].mean()),
                             "outputs": len(g)} for (r, p, d), g in sub[sub["dim"] == OVERALL].groupby(FACTORIAL_FACTORS)]
    return out


def ranking_stability(frame: pd.DataFrame) -> dict:
    """Kendall's W of model ranks across conditions (higher is more stable)."""
    sub = frame[frame["dim"] == OVERALL]
    means = sub.groupby(["representation", "prompt_level", "model"])["vlm"].mean().unstack("model").dropna(axis=1)
    ranks = means.rank(axis=1, ascending=False)
    m, n = ranks.shape
    s = ((ranks.sum(axis=0) - m * (n + 1) / 2) ** 2).sum()
    return {"conditions": int(m), "models": int(n), "kendall_w": float(12 * s / (m ** 2 * (n ** 3 - n)))}


def generation_comparison(frame: pd.DataFrame) -> dict:
    """Both generations on the task-condition pairs that every model of CROSS_GENERATION_MODELS has with the
    same prompt, scored by the current judges. Repeated outputs of a model for a pair are averaged."""
    sub = frame[frame["model"].isin(CROSS_GENERATION_MODELS)]
    scored = sub[(sub["dim"] == OVERALL) & sub["vlm"].notna()]
    have = scored.groupby(PAIR)["model"].nunique()
    pairs = have.index[have == len(CROSS_GENERATION_MODELS)]
    sub = sub.set_index(PAIR).loc[pairs].reset_index()
    per = sub.groupby(["model", *PAIR, "dataset", "dim"], as_index=False).agg(vlm=("vlm", "mean"), failed=("failed", "mean"))
    per["entry"] = per.groupby(["model", *PAIR]).ngroup()
    overall = per[per["dim"] == OVERALL]
    conditions = overall[overall["model"] == CROSS_GENERATION_MODELS[0]].groupby(
        ["dataset", "representation", "prompt_level", "description"]).size()
    return {
        "models": CROSS_GENERATION_MODELS,
        "earlier": [m for m in CROSS_GENERATION_MODELS if m in HUMAN_RATED_MODELS],
        "pairs": len(pairs),
        "tasks": int(per["task_ref"].nunique()),
        "conditions": [{"dataset": k[0], "representation": k[1], "prompt_level": k[2], "description": k[3], "pairs": int(n)}
                       for k, n in conditions.items()],
        "describe": describe(per, ["model", "dim"], ["vlm"]),
        "by_condition": describe(overall, ["model", "representation", "prompt_level", "description"], ["vlm"]),
        "tests": condition_tests(per, "model", CROSS_GENERATION_MODELS, "vlm", PAIR),
        "failure_rates": {m: float(g["failed"].mean()) for m, g in overall.groupby("model")},
    }


def token_costs(entries: pd.DataFrame) -> dict:
    catalog = openrouter_catalog()
    e = main_sample(entries[(entries["sample"] == "judge-rated") & entries["model"].isin(JUDGE_RATED_MODELS)])
    rows, total = [], 0.0
    for (model, rep, level), g in e.groupby(["model", "representation", "prompt_level"]):
        pricing = (catalog.get(model) or {}).get("pricing") or {}
        cost = float(g["input_tokens"].sum()) * float(pricing.get("prompt") or 0) + float(g["output_tokens"].sum()) * float(pricing.get("completion") or 0)
        total += cost
        rows.append({"model": model, "representation": rep, "prompt_level": level, "outputs": len(g),
                     "mean_input_tokens": float(g["input_tokens"].mean()), "mean_output_tokens": float(g["output_tokens"].mean()),
                     "cost": cost})
    opus_model = "anthropic/claude-opus-5.5"
    opus = (catalog.get(opus_model) or {}).get("pricing") or {}
    o = e[e["model"] == opus_model]
    per_output = (float(o["input_tokens"].mean()) * float(opus.get("prompt") or 0)
                  + float(o["output_tokens"].mean()) * float(opus.get("completion") or 0))
    tasks = sum(len(list((REPO / "datasets" / ds / "tasks").glob("*/*.json"))) for ds in ("professional-charts", "vega", "vega-lite"))
    outputs = tasks * 4 * 2 * 5
    return {"cells": rows, "total_generation_cost": total,
            "mean_input_tokens": float(e["input_tokens"].mean()), "mean_output_tokens": float(e["output_tokens"].mean()),
            "opus_price_per_mtok": [float(opus.get("prompt") or 0) * 1e6, float(opus.get("completion") or 0) * 1e6],
            "full_matrix": {"tasks": tasks, "outputs_per_model": outputs, "opus_cost_per_output": per_output,
                            "opus_cost": outputs * per_output, "rating_hours_per_model": outputs * 30 / 3600}}


_OPEN_EXECUTION = re.compile(r"^(Annotate|Show|Indicate)\b")
_FORM_INTENT = re.compile(r"^(Highlight|Add|Label|Draw|Circle|Place|Shade)\b")


def swapped_prompt_levels() -> list[str]:
    """Task refs whose execution prompt is a short open request while the intent prompt names the form."""
    refs = []
    for ds in ("professional-charts", "vega", "vega-lite"):
        for path in sorted((REPO / "datasets" / ds / "tasks").glob("*/*.json")):
            task = json.loads(path.read_text())
            prompts = {p["level"]: p["text"] for p in task.get("prompts") or []}
            execution, intent = prompts.get("Execution", ""), prompts.get("Intent", "")
            if _OPEN_EXECUTION.match(execution) and len(execution) < 90 and _FORM_INTENT.match(intent):
                refs.append(f"{ds}/{path.parent.name}/{task['task_id']}")
    return refs


def dataset_statistics() -> dict:
    out = {}
    for ds in ("professional-charts", "vega", "vega-lite"):
        tasks = [json.loads(p.read_text()) for p in sorted((REPO / "datasets" / ds / "tasks").glob("*/*.json"))]
        types, difficulty, source, ensemble = Counter(), Counter(), Counter(), []
        for t in tasks:
            tags = t.get("tags") or []
            for v in set(tag_value(tags, "annotation_type")):
                types[v] += 1
            difficulty.update(tag_value(tags, "difficulty"))
            source.update(tag_value(tags, "annotation_source"))
            ensemble += [int(v) for v in tag_value(tags, "annotation_ensemble")]
        charts = {p.parent.name for p in (REPO / "datasets" / ds / "tasks").glob("*/*.json")}
        out[ds] = {"tasks": len(tasks), "charts": len(charts), "types": dict(types), "difficulty": dict(difficulty),
                   "source": dict(source), "ensemble_median": float(np.median(ensemble)),
                   "ensemble_iqr": [float(np.percentile(ensemble, 25)), float(np.percentile(ensemble, 75))]}
    out["swapped_prompt_levels"] = swapped_prompt_levels()
    prof = []
    for chart in sorted({p.parent.name for p in (REPO / "datasets/professional-charts/tasks").glob("*/*.json")}):
        meta = json.loads((REPO / "datasets/professional-charts/charts" / chart / "metadata.json").read_text())
        prof.append({"chart": chart, "outlet": chart.split("_")[1], "type": meta.get("chart_type")})
    out["professional-charts"]["outlets"] = dict(Counter(c["outlet"] for c in prof))
    out["professional-charts"]["chart_types"] = dict(Counter(c["type"] for c in prof))
    return out


# ---------------------------------------------------------------------------
# LaTeX output
# ---------------------------------------------------------------------------

def _fmt(x, digits=2) -> str:
    if x is None or (isinstance(x, float) and np.isnan(x)):
        return "--"
    return f"{x:.{digits}f}"


def _p(p: float) -> str:
    return "$<$.001" if p < 0.001 else f"{p:.3f}".lstrip("0")


def _macro_name(name: str) -> str:
    words = re.split(r"[^A-Za-z]+", name)
    return "".join(w[:1].upper() + w[1:] for w in words if w)


def write_macros(numbers: dict[str, str], path: Path) -> None:
    lines = ["% Generated by AnnoBench scripts/paper/report.py; do not edit."]
    lines += [f"\\newcommand{{\\{_macro_name(k)}}}{{{v}}}" for k, v in numbers.items()]
    path.write_text("\n".join(lines) + "\n")


def table_irr(irr: dict, rec: dict) -> str:
    rows = [f"{d} & {_fmt(v['exact'])} & {_fmt(v['within1'])} & {_fmt(v['kappa'])} & {_fmt(v['kappa_quadratic'])} & {_fmt(v['mad'])} \\\\"
            for d, v in irr.items()]
    return "\n".join([
        "\\begin{tabular}{lccccc}", "\\toprule",
        "Dimension & Exact & $\\le$1 apart & $\\kappa$ & $\\kappa_{q}$ & MAD \\\\", "\\midrule", *rows, "\\bottomrule", "\\end{tabular}",
    ])


def table_human_vlm(agreements: list[tuple[str, dict]]) -> str:
    rows = []
    for title, agreement in agreements:
        rows.append(f"\\multicolumn{{7}}{{l}}{{\\textit{{{title}}}}} \\\\")
        for level, dims in agreement.items():
            n = dims[OVERALL]["n"]
            cells = " & ".join(f"\\autoscore{{{_fmt(dims[d]['vlm'])}}}" if not np.isnan(dims[d]['vlm']) else "--" for d in SCORES)
            rows.append(f"\\quad {level} ({n}) & {cells} \\\\")
    header = SCORE_HEADER
    return "\n".join([
        "\\begin{tabular}{lcccccc}", "\\toprule", f"Condition ($n$) & {header} \\\\", "\\midrule", *rows, "\\bottomrule", "\\end{tabular}",
    ])


def table_tests(blocks: list[tuple[str, dict, list[str]]]) -> str:
    """Per experiment and dimension: omnibus test and the Holm-corrected pairwise comparisons."""
    rows = []
    for title, tests, comparisons in blocks:
        rows.append(f"\\multicolumn{{7}}{{l}}{{\\textit{{{title}}}}} \\\\")
        for comp in comparisons:
            cells = []
            for d in SCORES:
                t = tests[d][comp]
                star = "$^{*}$" if t["p_holm"] < 0.05 else ""
                cells.append(f"{t['mean_diff']:+.2f}{star}")
            rows.append(f"\\quad {comp} & " + " & ".join(cells) + " \\\\")
        if "friedman" in tests[DIMS[0]]:
            cells = [f"{tests[d]['friedman']['W']:.2f}" + ("$^{*}$" if tests[d]["friedman"]["p"] < 0.05 else "") for d in SCORES]
            rows.append("\\quad Kendall's $W$ & " + " & ".join(cells) + " \\\\")
    header = SCORE_HEADER
    return "\n".join(["\\begin{tabular}{lcccccc}", "\\toprule", f"Comparison & {header} \\\\", "\\midrule", *rows, "\\bottomrule", "\\end{tabular}"])


def table_judge_rated_cells(frame: pd.DataFrame) -> str:
    sub = frame[frame["dim"] == OVERALL]
    means = sub.groupby(["model", "representation", "prompt_level"])["vlm"].mean()
    fails = sub.groupby(["model", "representation", "prompt_level"])["failed"].mean()
    rows = []
    order = sub.groupby("model")["vlm"].mean().sort_values(ascending=False).index
    for m in order:
        cells = []
        for rep, level in FACTORIAL_CELLS:
            key = (m, rep, level)
            cells.append(f"{means[key]:.2f} ({100 * fails[key]:.0f})" if key in means.index else "--")
        rows.append(f"{MODEL_LABELS[m]} & " + " & ".join(cells) + " \\\\")
    pooled = [f"{sub[(sub.representation == r) & (sub.prompt_level == p)]['vlm'].mean():.2f}"
              if len(sub[(sub.representation == r) & (sub.prompt_level == p)]) else "--" for r, p in FACTORIAL_CELLS]
    rows += ["\\midrule", "All models & " + " & ".join(pooled) + " \\\\"]
    return "\n".join([
        "\\begin{tabular}{lcccccc}", "\\toprule",
        " & \\multicolumn{3}{c}{Execution} & \\multicolumn{3}{c}{Intent} \\\\",
        "\\cmidrule(lr){2-4}\\cmidrule(lr){5-7}",
        "Model & D3 & Vega & SVG & D3 & Vega & SVG \\\\", "\\midrule", *rows, "\\bottomrule", "\\end{tabular}",
    ])


def table_failures(failure_rows: dict) -> str:
    """Share of outputs that failed to render or parse, by model and representation (Execution prompts)."""
    columns = [("D3", "Execution"), ("Vega", "Execution"), ("SVG", "Execution"), ("Raster", "Execution")]
    rows = []
    for sample, title in (("human_rated", "Earlier models"), ("judge_rated", "Current models")):
        rows.append(f"\\multicolumn{{5}}{{l}}{{\\textit{{{title}}}}} \\\\")
        by = {(r["model"], r["representation"], r["prompt_level"]): r for r in failure_rows[sample]}
        models = HUMAN_RATED_MODELS if sample == "human_rated" else JUDGE_RATED_MODELS
        for m in models:
            cells = []
            for rep, level in columns:
                r = by.get((m, rep, level))
                cells.append(f"{100 * r['failed'] / r['outputs']:.0f}" if r else "--")
            rows.append(f"\\quad {MODEL_LABELS[m]} & " + " & ".join(cells) + " \\\\")
    return "\n".join([
        "\\begin{tabular}{lcccc}", "\\toprule", "Model & D3 & Vega & SVG & Raster \\\\", "\\midrule", *rows,
        "\\bottomrule", "\\end{tabular}",
    ])


def table_factorial(fact: dict) -> str:
    effects = ["representation", "prompt_level", "description", "representation x prompt_level",
               "representation x description", "prompt_level x description", "representation x prompt_level x description"]
    names = {"representation": "Representation (R)", "prompt_level": "Prompt level (P)", "description": "Description (D)",
             "representation x prompt_level": "R $\\times$ P", "representation x description": "R $\\times$ D",
             "prompt_level x description": "P $\\times$ D",
             "representation x prompt_level x description": "R $\\times$ P $\\times$ D"}
    rows = []
    for e in effects:
        cells = []
        for d in SCORES:
            r = next(x for x in fact["anova"][d] if x["effect"] == e)
            star = "$^{*}$" if r["p"] < 0.05 else ""
            cells.append(f"{r['partial_eta2']:.2f}{star}")
        rows.append(f"{names[e]} & " + " & ".join(cells) + " \\\\")
    header = SCORE_HEADER
    return "\n".join(["\\begin{tabular}{lcccccc}", "\\toprule", f"Effect & {header} \\\\", "\\midrule", *rows, "\\bottomrule", "\\end{tabular}"])


def table_annotation_types(ds: dict) -> str:
    types = ["text", "connector", "indicator", "highlight", "enclosure"]
    names = {"professional-charts": "Professional", "vega": "Vega", "vega-lite": "Vega-Lite"}
    rows = []
    for key, name in names.items():
        d = ds[key]
        cells = [f"{100 * d['types'].get(t, 0) / d['tasks']:.0f}" for t in types]
        ext = f"{100 * d['source'].get('external', 0) / d['tasks']:.0f}"
        ens = f"{d['ensemble_median']:.0f}"
        rows.append(f"{name} ({d['tasks']}) & " + " & ".join(cells) + f" & {ens} & {ext} \\\\")
    return "\n".join([
        "\\begin{tabular}{lccccccc}", "\\toprule",
        " & \\multicolumn{5}{c}{Tasks with annotation type (\\%)} & & \\\\", "\\cmidrule(lr){2-6}",
        "Corpus (tasks) & Text & Conn. & Ind. & High. & Encl. & Ens. & Ext.\\,\\% \\\\",
        "\\midrule", *rows, "\\bottomrule", "\\end{tabular}",
    ])


def table_tiers(human_rated: dict, judge_rated: dict) -> str:
    rows = []
    labels = {"difficulty": ["easy", "medium", "hard"], "source": ["internal", "external"], "corpus": ["professional", "library"]}
    titles = {"difficulty": "Difficulty", "source": "Annotation source", "corpus": "Corpus"}
    for col, levels in labels.items():
        rows.append(f"\\multicolumn{{3}}{{l}}{{\\textit{{{titles[col]}}}}} \\\\")
        for level in levels:
            o, n = human_rated[col].get(level), judge_rated[col].get(level)
            fmt = lambda x: f"{x['mean']:.2f} [{x['lo']:.2f}, {x['hi']:.2f}]" if x else "--"
            rows.append(f"\\quad {level.capitalize()} & {fmt(o)} & {fmt(n)} \\\\")
    return "\n".join([
        "\\begin{tabular}{lcc}", "\\toprule", " & Earlier models (human) & Current models (VLM) \\\\", "\\midrule", *rows,
        "\\bottomrule", "\\end{tabular}",
    ])


def table_judges(agree: dict, selfpref_new: dict, selfpref_old: dict) -> str:
    rows = [f"{d} & {_fmt(agree[d]['spearman'])} & {_fmt(agree[d].get('kappa_quadratic'))} & {agree[d]['mean_difference']:+.2f} \\\\"
            for d in SCORES]
    return "\n".join([
        "\\begin{tabular}{lccc}", "\\toprule", "Dimension & $\\rho$ & $\\kappa_{q}$ & Opus $-$ Gemini \\\\", "\\midrule",
        *rows, "\\bottomrule", "\\end{tabular}",
    ])


# ---------------------------------------------------------------------------

def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--results-dir", default=os.environ.get("ANNOBENCH_RESULTS_DIR"), required=os.environ.get("ANNOBENCH_RESULTS_DIR") is None)
    parser.add_argument("--misc-dir", default=str(REPO / "misc"))
    parser.add_argument("--out", required=True, help="paper directory")
    args = parser.parse_args()
    out = Path(args.out)
    (out / "generated").mkdir(parents=True, exist_ok=True)
    (out / "figs" / "generated").mkdir(parents=True, exist_ok=True)

    entries = load_entries(args.results_dir)
    study = load_human_study(args.misc_dir, entries)
    rated = human_outputs(study, entries)
    judged_all = judge_rated_outputs(entries)
    current = current_runs(judged_all)
    judged = main_sample(judged_all)

    e1 = rated[rated["study"] == "representation"]
    d3_full = e1[e1["representation"] == "D3"]
    pd_study = rated[rated["study"] == "prompt-description"]
    intent = pd_study[pd_study["prompt_level"] == "Intent"]
    intent_models = sorted(intent["model"].unique())
    e2 = pd.concat([intent, d3_full[d3_full["model"].isin(intent_models)]])
    e3 = pd.concat([pd_study[pd_study["prompt_level"] == "Execution"], d3_full])
    e3_prof = e3[e3["dataset"] == "professional-charts"]
    e3_lib = e3[e3["dataset"] != "professional-charts"]
    raster_models = sorted(e1[e1["representation"] == "Raster"]["model"].unique())
    e1_raster = e1[e1["model"].isin(raster_models)]
    block = ["model", "task_ref"]

    result = {
        "irr": inter_rater(study),
        "reconciliation": reconciliation(study, entries),
        "outputs": {"human_rated": int(rated["entry"].nunique()), "judge_rated": int(current["entry"].nunique())},
        "exp1": {
            "describe": describe(e1, ["representation", "dim"], ["consensus", "vlm"]),
            "tests": condition_tests(e1, "representation", ["D3", "Vega", "SVG"], "consensus", block),
            "raster_tests": condition_tests(e1_raster, "representation", ["D3", "Raster"], "consensus", block),
            "agreement": human_vlm_agreement(e1, "representation", REPRESENTATIONS),
            "bias": vlm_bias(e1, "representation", REPRESENTATIONS),
            "bias_current": vlm_bias(e1, "representation", REPRESENTATIONS, "vlm_current"),
            "raster_models": raster_models,
        },
        "exp2": {
            "models": intent_models,
            "describe": describe(e2, ["prompt_level", "dim"], ["consensus", "vlm", "vlm_current"]),
            "tests": condition_tests(e2, "prompt_level", ["Execution", "Intent"], "consensus", block),
            "vlm_tests": condition_tests(e2, "prompt_level", ["Execution", "Intent"], "vlm", block),
            "vlm_current_tests": condition_tests(e2, "prompt_level", ["Execution", "Intent"], "vlm_current", block),
            "agreement": human_vlm_agreement(e2, "prompt_level", ["Execution", "Intent"]),
        },
        "exp3": {
            "describe": describe(e3, ["description", "dim"], ["consensus", "vlm", "vlm_current"]),
            "tests": condition_tests(e3, "description", ["none", "mid", "full"], "consensus", block),
            "professional_tests": condition_tests(e3_prof, "description", ["none", "mid", "full"], "consensus", block),
            "professional_vlm_tests": condition_tests(e3_prof, "description", ["none", "mid", "full"], "vlm", block),
            "professional_vlm_current_tests": condition_tests(e3_prof, "description", ["none", "mid", "full"], "vlm_current", block),
            "library_retest": condition_tests(e3_lib, "description", ["mid", "full"], "consensus", block),
            "agreement": human_vlm_agreement(e3, "description", ["none", "mid", "full"]),
        },
        "human_vlm_pooled": human_vlm_agreement(rated.drop_duplicates(["entry", "dim"]).assign(pooled="all"), "pooled", ["all"]),
        "generations": generation_comparison(judged_all),
        "exp4": {
            "human_rated": describe(shared_conditions(rated), ["model", "dim"], ["consensus", "vlm", "vlm_current"]),
            "judge_rated": describe(shared_conditions(judged), ["model", "dim"], ["vlm"]),
            "tests": condition_tests(shared_conditions(rated), "model", HUMAN_RATED_MODELS, "consensus",
                                     ["task_ref", "representation", "prompt_level", "description"]),
        },
        "self_preference_human_rated": self_preference_with_humans(rated),
        "dimension_correlations": {"human_rated": dimension_correlations(rated.drop_duplicates(["entry", "dim"]), "consensus"),
                                   "judge_rated": dimension_correlations(judged, "vlm")},
        "tiers": {"human_rated": by_tier(rated.drop_duplicates(["entry", "dim"]), "consensus"), "judge_rated": by_tier(judged, "vlm")},
        "spread": task_spread(judged, "vlm"),
        "judge_rated": {
            "describe": describe(judged, ["representation", "prompt_level", "dim"], ["vlm"]),
            "representation_tests": condition_tests(judged[judged["prompt_level"] == "Execution"], "representation",
                                                    ["D3", "Vega", "SVG"], "vlm", block),
            "prompt_tests": {rep: condition_tests(judged[judged["representation"] == rep], "prompt_level",
                                                  ["Execution", "Intent"], "vlm", block) for rep in ("D3", "Vega", "SVG")},
            "prompt_tests_without_swapped": {
                rep: condition_tests(judged[(judged["representation"] == rep) & ~judged["task_ref"].isin(swapped_prompt_levels())],
                                     "prompt_level", ["Execution", "Intent"], "vlm", block)
                for rep in ("D3", "Vega", "SVG")},
            "swapped_in_sample": sorted(set(judged["task_ref"]) & set(swapped_prompt_levels())),
            "prompt_tests_rendered": {
                rep: condition_tests(judged[(judged["representation"] == rep) & ~judged["failed"]], "prompt_level",
                                     ["Execution", "Intent"], "vlm", block)
                for rep in ("D3", "Vega", "SVG")},
            "model_tests": condition_tests(shared_conditions(judged), "model", JUDGE_RATED_MODELS, "vlm",
                                           ["task_ref", "representation", "prompt_level"]),
            "judge_agreement": judge_agreement(judged),
            "self_preference": self_preference_between_judges(judged),
            "ranking": ranking_stability(judged),
            "factorial": factorial(current),
        },
        "failures": failures(entries),
        "costs": token_costs(entries),
        "dataset": dataset_statistics(),
    }
    (out / "generated" / "analysis.json").write_text(json.dumps(result, indent=1, default=float))

    gen = out / "generated"
    (gen / "tab-irr.tex").write_text(table_irr(result["irr"], result["reconciliation"]))
    (gen / "tab-human-vlm.tex").write_text(table_human_vlm([
        ("Experiment 1: representation", result["exp1"]["agreement"]),
        ("Experiment 2: prompt level", result["exp2"]["agreement"]),
        ("Experiment 3: description", result["exp3"]["agreement"]),
    ]))
    (gen / "tab-tests.tex").write_text(table_tests([
        ("Experiment 1: representation", result["exp1"]["tests"], ["D3 vs Vega", "D3 vs SVG", "Vega vs SVG"]),
        ("Experiment 1: raster (GPT-5.2, Gemini 2.5 Flash)", result["exp1"]["raster_tests"], ["D3 vs Raster"]),
        ("Experiment 2: prompt level", result["exp2"]["tests"], ["Execution vs Intent"]),
        ("Experiment 3: description (all charts)", result["exp3"]["tests"], ["none vs mid", "none vs full", "mid vs full"]),
        ("Experiment 3: description (professional charts)", result["exp3"]["professional_tests"], ["none vs mid", "none vs full", "mid vs full"]),
    ]))
    (gen / "tab-judge-rated-cells.tex").write_text(table_judge_rated_cells(judged))
    (gen / "tab-failures.tex").write_text(table_failures(result["failures"]))
    (gen / "tab-factorial.tex").write_text(table_factorial(result["judge_rated"]["factorial"]))
    (gen / "tab-annotation-types.tex").write_text(table_annotation_types(result["dataset"]))
    (gen / "tab-tiers.tex").write_text(table_tiers(result["tiers"]["human_rated"], result["tiers"]["judge_rated"]))
    (gen / "tab-judges.tex").write_text(table_judges(result["judge_rated"]["judge_agreement"],
                                                     result["judge_rated"]["self_preference"], result["self_preference_human_rated"]))
    write_macros(macros(result), gen / "numbers.tex")

    figs = out / "figs" / "generated"
    plot_human_rated(result, figs / "human-rated.pdf")
    plot_factorial(result, figs / "factorial.pdf")
    plot_factorial_paired(result, figs / "factorial-paired.pdf")
    plot_factorial_ridge(result, figs / "factorial-ridge.pdf")
    plot_models(result, MODEL_LABELS, figs / "models.pdf")
    print(f"wrote {gen} and {figs}")


def macros(r: dict) -> dict[str, str]:
    irr = r["irr"]
    m = {
        "nRatedTrials": str(r["reconciliation"]["trials"]),
        "nRatedOutputs": str(r["outputs"]["human_rated"]),
        "nJudgeRatedOutputs": str(r["outputs"]["judge_rated"]),
        "nReconciled": str(r["reconciliation"]["changed"]),
        "pctReconciled": f"{100 * r['reconciliation']['changed'] / r['reconciliation']['ratings']:.1f}",
        "kappaQMin": _fmt(min(v["kappa_quadratic"] for v in irr.values())),
        "kappaQMax": _fmt(max(v["kappa_quadratic"] for v in irr.values())),
        "kappaMin": _fmt(min(v["kappa"] for v in irr.values())),
        "kappaMax": _fmt(max(v["kappa"] for v in irr.values())),
        "exactMin": f"{100 * min(v['exact'] for v in irr.values()):.0f}",
        "exactMax": f"{100 * max(v['exact'] for v in irr.values()):.0f}",
        "withinOneMin": f"{100 * min(v['within1'] for v in irr.values()):.0f}",
    }
    for d in DIMS:
        m[f"kappaQ {d}"] = _fmt(irr[d]["kappa_quadratic"])
    dc = r["dimension_correlations"]["human_rated"]
    m["dimCorrMin"], m["dimCorrMax"], m["dimCorrMedian"] = _fmt(dc["min"]), _fmt(dc["max"]), _fmt(dc["median"])
    sp = r["judge_rated"]["self_preference"]
    m["selfPrefJudgeRated"] = f"{sp['difference']:+.2f}"
    m["judgeRhoOverall"] = _fmt(r["judge_rated"]["judge_agreement"][OVERALL]["spearman"])
    m["rankingW"] = _fmt(r["judge_rated"]["ranking"]["kendall_w"])
    m["judgeRatedCost"] = f"{r['costs']['total_generation_cost']:.0f}"
    fm = r["costs"]["full_matrix"]
    m["fullMatrixTasks"] = str(fm["tasks"])
    m["fullMatrixOutputs"] = f"{fm['outputs_per_model']:,}"
    m["fullMatrixOpusCost"] = f"{fm['opus_cost']:,.0f}"
    m["fullMatrixHours"] = f"{fm['rating_hours_per_model']:,.0f}"
    m["opusInputPrice"], m["opusOutputPrice"] = (f"{p:g}" for p in r["costs"]["opus_price_per_mtok"])
    mdd = [t[OVERALL][k]["mdd"] for t, k in (
        (r["exp1"]["tests"], "D3 vs Vega"), (r["exp1"]["tests"], "D3 vs SVG"), (r["exp1"]["raster_tests"], "D3 vs Raster"),
        (r["exp2"]["tests"], "Execution vs Intent"), (r["exp3"]["tests"], "none vs full"),
        (r["exp3"]["professional_tests"], "none vs full"))]
    m["mddMin"], m["mddMax"] = _fmt(min(mdd)), _fmt(max(mdd))
    m["nSwappedPrompts"] = str(len(r["dataset"]["swapped_prompt_levels"]))
    m["nSwappedInSample"] = str(len(r["judge_rated"]["swapped_in_sample"]))
    return m


if __name__ == "__main__":
    main()

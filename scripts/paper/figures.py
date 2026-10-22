"""Figures of the paper report (mean and 95% task-cluster bootstrap interval everywhere)."""

from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from data import DIMS
from scipy.stats import gaussian_kde

SCORES = DIMS + ["Overall"]
HUMAN, VLM = "#0072B2", "#E69F00"
EXECUTION, INTENT = "#0072B2", "#D55E00"
PROMPT_STYLE = {"Execution": (EXECUTION, "o"), "Intent": (INTENT, "s")}
DESCRIPTION_STYLE = {"none": (False, ":"), "full": (True, "-")}

plt.rcParams.update({
    "font.size": 7, "axes.titlesize": 7.5, "axes.labelsize": 7, "xtick.labelsize": 6.5, "ytick.labelsize": 6.5,
    "legend.fontsize": 6.5, "pdf.fonttype": 42, "svg.fonttype": "none", "axes.spines.top": False, "axes.spines.right": False,
    "axes.linewidth": 0.6, "xtick.major.width": 0.6, "ytick.major.width": 0.6,
})
FULL_WIDTH = 7.16


def _lookup(rows: list[dict], condition: str, level: str, dim: str) -> dict | None:
    return next((r for r in rows if r[condition] == level and r["dim"] == dim), None)


def _interval(ax, y, stat: dict, color: str, marker: str, filled: bool) -> None:
    ax.errorbar(stat["mean"], y, xerr=[[stat["mean"] - stat["lo"]], [stat["hi"] - stat["mean"]]], fmt=marker,
                color=color, ms=3.4, mfc=color if filled else "white", mew=0.8, elinewidth=0.8, capsize=0)


def plot_human_rated(result: dict, path: Path) -> None:
    experiments = [
        ("Exp. 1: representation", result["exp1"]["describe"], "representation", ["D3", "Vega", "SVG", "Raster"]),
        ("Exp. 2: prompt level", result["exp2"]["describe"], "prompt_level", ["Execution", "Intent"]),
        ("Exp. 3: description", result["exp3"]["describe"], "description", ["none", "mid", "full"]),
    ]
    heights = [len(levels) for *_, levels in experiments]
    fig, axes = plt.subplots(len(experiments), len(SCORES), figsize=(FULL_WIDTH, 3.5), sharex=True,
                             gridspec_kw={"height_ratios": heights, "hspace": 0.35, "wspace": 0.12})
    for row, (title, rows, condition, levels) in enumerate(experiments):
        for col, dim in enumerate(SCORES):
            ax = axes[row, col]
            for i, level in enumerate(levels):
                stat = _lookup(rows, condition, level, dim)
                if stat is None:
                    continue
                y = len(levels) - 1 - i
                _interval(ax, y + 0.13, stat["consensus"], HUMAN, "o", True)
                if "vlm" in stat:
                    _interval(ax, y - 0.13, stat["vlm"], VLM, "D", False)
            ax.set_yticks(range(len(levels)))
            labels = [f"{lvl} ({(_lookup(rows, condition, lvl, dim) or {}).get('n', 0)})" for lvl in reversed(levels)]
            ax.set_yticklabels(labels if col == 0 else [])
            ax.set_ylim(-0.6, len(levels) - 0.4)
            ax.set_xlim(0, 3)
            ax.set_xticks([0, 1, 2, 3])
            ax.grid(axis="x", lw=0.4, color="#dddddd")
            if row == 0:
                ax.set_title(dim)
            if col == 0:
                ax.set_ylabel(title, rotation=90, labelpad=2)
    handles = [plt.Line2D([], [], color=HUMAN, marker="o", ls="", ms=3.4, label="Human consensus"),
               plt.Line2D([], [], color=VLM, marker="D", ls="", ms=3.4, mfc="white", label="VLM judges (mean of 3)")]
    fig.supxlabel("Mean score (0-3)", y=0.0, fontsize=7)
    fig.legend(handles=handles, loc="upper center", ncol=2, frameon=False, bbox_to_anchor=(0.5, -0.025))
    fig.savefig(path, bbox_inches="tight")
    fig.savefig(path.with_suffix(".svg"), bbox_inches="tight")
    plt.close(fig)


def plot_factorial(result: dict, path: Path) -> None:
    fact = result["judge_rated"]["factorial"]
    representations = ["D3", "Vega", "SVG"]
    series = [(level, description) for level in PROMPT_STYLE for description in DESCRIPTION_STYLE]
    offsets = dict(zip(series, (-0.15, -0.05, 0.05, 0.15)))
    fig, axes = plt.subplots(1, len(SCORES), figsize=(FULL_WIDTH, 1.7), sharey=True, gridspec_kw={"wspace": 0.12})
    for col, dim in enumerate(SCORES):
        ax = axes[col]
        rows = fact["cells"][dim]
        for level, description in series:
            color, marker = PROMPT_STYLE[level]
            filled, ls = DESCRIPTION_STYLE[description]
            xs, means, err = [], [], [[], []]
            for x, rep in enumerate(representations):
                stat = next(r["vlm"] for r in rows if (r["representation"], r["prompt_level"], r["description"])
                            == (rep, level, description))
                xs.append(x + offsets[(level, description)])
                means.append(stat["mean"])
                err[0].append(stat["mean"] - stat["lo"])
                err[1].append(stat["hi"] - stat["mean"])
            ax.errorbar(xs, means, yerr=err, color=color, marker=marker, ls=ls, lw=0.9, ms=3.2, elinewidth=0.8,
                        mfc=color if filled else "white", mew=0.8,
                        label=f"{level}, {'full' if filled else 'no'} description")
        ax.set_xticks(range(len(representations)))
        ax.set_xticklabels(representations)
        ax.set_xlim(-0.4, len(representations) - 0.6)
        ax.set_title(dim)
        ax.grid(axis="y", lw=0.4, color="#dddddd")
    axes[0].set_ylabel("Mean VLM score (0-3)")
    handles, labels = axes[0].get_legend_handles_labels()
    fig.legend(handles, labels, loc="upper center", ncol=4, frameon=False, bbox_to_anchor=(0.5, 0.02))
    fig.savefig(path, bbox_inches="tight")
    fig.savefig(path.with_suffix(".svg"), bbox_inches="tight")
    plt.close(fig)


def plot_factorial_paired(result: dict, path: Path) -> None:
    fact = result["judge_rated"]["factorial"]
    representations = ["D3", "Vega", "SVG"]
    series = [(level, description) for level in PROMPT_STYLE for description in DESCRIPTION_STYLE]
    offsets = {
        ("Execution", "none"): -0.18,
        ("Execution", "full"): -0.06,
        ("Intent", "none"): 0.06,
        ("Intent", "full"): 0.18,
    }
    fig, axes = plt.subplots(1, len(SCORES), figsize=(FULL_WIDTH, 1.7), sharey=True, gridspec_kw={"wspace": 0.12})
    for col, dim in enumerate(SCORES):
        ax = axes[col]
        rows = fact["cells"][dim]
        for x, rep in enumerate(representations):
            for level, (color, _) in PROMPT_STYLE.items():
                pair_x, pair_y = [], []
                for description in ("none", "full"):
                    stat = next(r["vlm"] for r in rows if (r["representation"], r["prompt_level"], r["description"])
                                == (rep, level, description))
                    pair_x.append(x + offsets[(level, description)])
                    pair_y.append(stat["mean"])
                ax.plot(pair_x, pair_y, color=color, lw=0.8, alpha=0.55, zorder=2)
        for level, description in series:
            color, marker = PROMPT_STYLE[level]
            filled, _ = DESCRIPTION_STYLE[description]
            xs, means, err = [], [], [[], []]
            for x, rep in enumerate(representations):
                stat = next(r["vlm"] for r in rows if (r["representation"], r["prompt_level"], r["description"])
                            == (rep, level, description))
                xs.append(x + offsets[(level, description)])
                means.append(stat["mean"])
                err[0].append(stat["mean"] - stat["lo"])
                err[1].append(stat["hi"] - stat["mean"])
            ax.errorbar(xs, means, yerr=err, color=color, marker=marker, ls="", ms=3.2, elinewidth=0.8,
                        mfc=color if filled else "white", mew=0.8, zorder=3,
                        label=f"{level}, {'full' if filled else 'no'} description")
        for sep in (0.5, 1.5):
            ax.axvline(sep, color="#cccccc", lw=0.5, ls="--", zorder=1)
        ax.set_xticks(range(len(representations)))
        ax.set_xticklabels(representations)
        ax.set_xlim(-0.42, len(representations) - 0.58)
        ax.set_title(dim)
        ax.grid(axis="y", lw=0.4, color="#dddddd")
    axes[0].set_ylabel("Mean VLM score (0-3)")
    handles, labels = axes[0].get_legend_handles_labels()
    fig.legend(handles, labels, loc="upper center", ncol=4, frameon=False, bbox_to_anchor=(0.5, 0.02))
    fig.savefig(path, bbox_inches="tight")
    fig.savefig(path.with_suffix(".svg"), bbox_inches="tight")
    plt.close(fig)


def plot_factorial_ridge(result: dict, path: Path) -> None:
    fact = result["judge_rated"]["factorial"]
    groups = [(rep, level) for rep in ("D3", "Vega", "SVG") for level in ("Execution", "Intent")]
    y_positions = [5.2, 4.3, 3.1, 2.2, 1.0, 0.1]
    grid = np.linspace(0.0, 3.0, 200)
    ridge_scale = 0.72
    fig, axes = plt.subplots(1, len(SCORES), figsize=(FULL_WIDTH, 2.2), sharey=True, gridspec_kw={"wspace": 0.10})
    for col, dim in enumerate(SCORES):
        ax = axes[col]
        rows = fact["cells"][dim]
        for idx, ((rep, level), base_y) in enumerate(zip(groups, y_positions)):
            color, marker = PROMPT_STYLE[level]
            ax.axhline(base_y, color="#e6e6e6", lw=0.5, zorder=1)
            for description in ("none", "full"):
                filled, ls = DESCRIPTION_STYLE[description]
                cell = next(r for r in rows if (r["representation"], r["prompt_level"], r["description"])
                            == (rep, level, description))
                vals = np.asarray(cell.get("task_means") or [], dtype=float)
                if len(vals) > 1 and np.std(vals) > 1e-6:
                    kde = gaussian_kde(vals, bw_method=0.42)
                    dens = kde(grid)
                    dens = dens / dens.max() * ridge_scale
                else:
                    dens = np.zeros_like(grid)
                z = 2 + idx * 2 + (1 if filled else 0)
                ax.fill_between(grid, base_y, base_y + dens, color=color, alpha=0.28 if filled else 0.08, zorder=z)
                ax.plot(grid, base_y + dens, color=color, ls=ls, lw=0.85, zorder=z + 0.1)
                mean_val = cell["vlm"]["mean"]
                ax.plot(mean_val, base_y, marker=marker, color=color, ms=3.0,
                        mfc=color if filled else "white", mew=0.75, zorder=z + 0.2)
        ax.set_xlim(0.5, 3.0)
        ax.set_xticks([1.0, 2.0, 3.0])
        ax.set_ylim(-0.25, 6.15)
        ax.set_yticks(y_positions)
        if col == 0:
            ax.set_yticklabels([f"{rep} · {'Exec.' if lvl == 'Execution' else 'Intent'}" for rep, lvl in groups])
        ax.spines["left"].set_visible(False)
        ax.tick_params(axis="y", length=0)
        ax.set_title(dim)
        ax.grid(axis="x", lw=0.4, color="#dddddd")
    fig.supxlabel("Task-mean VLM score (0-3)", y=0.04, fontsize=7)
    handles = [
        plt.Line2D([], [], color=PROMPT_STYLE[lvl][0], marker=PROMPT_STYLE[lvl][1],
                   ls=DESCRIPTION_STYLE[desc][1], lw=0.9, ms=3.2,
                   mfc=PROMPT_STYLE[lvl][0] if DESCRIPTION_STYLE[desc][0] else "white", mew=0.8,
                   label=f"{lvl}, {'full' if DESCRIPTION_STYLE[desc][0] else 'no'} description")
        for lvl in PROMPT_STYLE for desc in DESCRIPTION_STYLE
    ]
    fig.legend(handles=handles, loc="upper center", ncol=4, frameon=False, bbox_to_anchor=(0.5, -0.01))
    fig.savefig(path, bbox_inches="tight")
    fig.savefig(path.with_suffix(".svg"), bbox_inches="tight")
    plt.close(fig)


def plot_models(result: dict, labels: dict, path: Path) -> None:
    earlier = [
        {"model": r["model"], "vlm": r["vlm_current"]}
        for r in result["exp4"]["human_rated"]
        if r["dim"] == "Overall"
    ]
    current = [
        {"model": r["model"], "vlm": r["vlm"]}
        for r in result["exp4"]["judge_rated"]
        if r["dim"] == "Overall"
    ]
    rows = sorted(earlier + current, key=lambda r: r["vlm"]["mean"])
    fig, ax = plt.subplots(figsize=(3.45, 0.25 + 0.22 * len(rows)))
    for y, r in enumerate(rows):
        _interval(ax, y, r["vlm"], VLM, "o", True)
    ax.set_yticks(range(len(rows)))
    ax.set_yticklabels([labels.get(r["model"], r["model"]) for r in rows])
    ax.set_xlim(0, 3)
    ax.set_xticks([0, 1, 2, 3])
    ax.set_ylim(-0.6, len(rows) - 0.4)
    ax.set_xlabel("Mean VLM score over the five dimensions (0-3)")
    ax.grid(axis="x", lw=0.4, color="#dddddd")
    fig.savefig(path, bbox_inches="tight")
    fig.savefig(path.with_suffix(".svg"), bbox_inches="tight")
    plt.close(fig)

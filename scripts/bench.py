"""Run, inspect and repair AnnoBench benchmark runs from the command line.

    uv run python scripts/bench.py health [RUN_ID ...]
    uv run python scripts/bench.py repair RUN_ID ... [--dry-run]
    uv run python scripts/bench.py run --models openrouter:x-ai/grok-4.7 --datasets vega --input-types svg --output-type svg
    uv run python scripts/bench.py run --models-from RUN_ID --tasks-from RUN_ID --formats d3,vega --prompt-level Intent
    uv run python scripts/bench.py refresh RUN_ID ...
    uv run python scripts/bench.py judge RUN_ID ... --judge openrouter:google/gemini-4-argon [--dry-run]
    uv run python scripts/bench.py judge --stored-results --tasks-file TASKS --models gpt-5.2 --judge ...
    uv run python scripts/bench.py prune-superseded [--apply]
    uv run python scripts/bench.py validate-datasets [--render [--compare-raster 0.3]]

Results are read from and written to --results-dir (default: ANNOBENCH_RESULTS_DIR
or ./results). Provider keys come from the usual environment variables
(OPENROUTER_API_KEY, ...).
"""

import argparse
import asyncio
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from annobench.dataset_manager import MultiDatasetManager
from annobench.result_health import CATEGORIES, RERENDER_CATEGORIES, RERUN_CATEGORIES
from annobench.result_manager import ResultManager, _build_config_key, _model_infos_from_run_index
from annobench.run_repair import (
    create_batch_run,
    effective_max_tokens,
    estimate_cost,
    execute_repairs,
    expected_tasks,
    inspect_run,
    normalize_run,
    openrouter_catalog,
    plan_repairs,
    refresh_runs,
    run_ids,
)
from annobench.run_judging import (
    estimate_judging_cost,
    execute_judging,
    judge_config,
    plan_judging,
    plan_judging_stored,
)
from annobench.runners import DEFAULT_MAX_TOKENS

DEFAULT_REPAIR_CATEGORIES = sorted(RERUN_CATEGORIES | RERENDER_CATEGORIES)


def _short(name: str) -> str:
    return name.split("/")[-1][:16]


def _print_health(health) -> None:
    run_bc = health.benchmark_config
    print(
        f"\n{health.run_id}  in={','.join(run_bc.get('input_types') or [])} "
        f"out={run_bc.get('output_type')} level={run_bc.get('prompt_level')} "
        f"tasks={len(health.expected_tasks)}"
    )
    counts = health.counts_by_model()
    names = [_short(m.get("model_name", "?")) for m in health.models]
    rows = ["ok"] + [c for c in CATEGORIES if any(counts[i][c] for i in counts)]
    print("  " + "category".ljust(20) + "".join(n.rjust(17) for n in names))
    for row in rows:
        marker = "*" if row in RERUN_CATEGORIES else "~" if row in RERENDER_CATEGORIES else " "
        print(f"{marker} " + row.ljust(20) + "".join(str(counts[i][row]).rjust(17) for i in range(len(names))))
    print("  (* rerun with the model, ~ re-render stored output)")


def cmd_health(args, rm: ResultManager, datasets: MultiDatasetManager) -> None:
    targets = args.run_ids or run_ids(rm)
    for run_id in targets:
        health = inspect_run(rm, datasets, run_id)
        _print_health(health)
        if args.details:
            for (ref, i), category in sorted(health.categories.items()):
                if category:
                    print(f"    {category:20s} {_short(health.models[i].get('model_name', ''))}  {'/'.join(ref)}")


def _budgets(health, requested: int | None, catalog) -> dict[int, int]:
    return {i: effective_max_tokens(mi, requested, catalog) for i, mi in enumerate(health.models) if mi.get("config")}


def _repair(
    args,
    rm: ResultManager,
    datasets: MultiDatasetManager,
    run_ids_: list[str],
    categories: set[str],
    model_filter: list[str] | None,
    exclude_charts: set[str] | None = None,
) -> None:
    unknown = categories - set(CATEGORIES)
    if unknown:
        sys.exit(f"Unknown categories: {', '.join(sorted(unknown))}")
    catalog = openrouter_catalog()

    jobs = []
    for run_id in run_ids_:
        tasks = expected_tasks(rm._load_run_index(run_id), datasets)
        if not args.dry_run:
            changed = normalize_run(rm, tasks)
            if changed:
                print(f"{run_id}: recorded {changed} metadata-only failures as errors")
        health = inspect_run(rm, datasets, run_id)
        budgets = _budgets(health, args.max_tokens, catalog)
        run_jobs = plan_repairs(
            health, categories,
            model_filter=model_filter, exclude_charts=exclude_charts, max_tokens_by_model=budgets,
        )
        _print_health(health)
        by = Counter((j.model_index, j.mode) for j in run_jobs)
        print(f"  planned {len(run_jobs)} jobs:")
        for (i, mode), n in sorted(by.items()):
            print(f"    {n:4d} {mode:8s} {health.models[i].get('model_name')}  (max_tokens {budgets.get(i)})")
        cost = estimate_cost(run_jobs, health, catalog, budgets)
        if cost:
            print(f"  estimated cost ~${sum(cost.values()):.2f}: " + ", ".join(f"{_short(k)} ${v:.2f}" for k, v in sorted(cost.items())))
        jobs.extend(run_jobs)
    if args.dry_run or not jobs:
        return

    stop = threading.Event()
    try:
        report = execute_repairs(jobs, rm, datasets, workers=args.workers, stop_event=stop)
    finally:
        refresh_runs(rm, datasets, run_ids_)
    print(f"\noutcome: {dict(report.summary())}")
    for name, message in report.account_errors.items():
        print(f"ACCOUNT ERROR {name}: {message[:300]}")
    for run_id in run_ids_:
        _print_health(inspect_run(rm, datasets, run_id))


def cmd_repair(args, rm, datasets) -> None:
    categories = set(args.categories.split(",")) if args.categories else set(DEFAULT_REPAIR_CATEGORIES)
    model_filter = args.models.split(",") if args.models else None
    exclude_charts = set(args.exclude_charts.split(",")) if args.exclude_charts else None
    _repair(args, rm, datasets, args.run_ids, categories, model_filter, exclude_charts)


def cmd_refresh(args, rm, datasets) -> None:
    targets = args.run_ids or run_ids(rm)
    refresh_runs(rm, datasets, targets)
    for run_id in targets:
        idx = rm._load_run_index(run_id)
        print(f"{run_id}: {idx['status']}  errors={idx['summary'].get('errors')}  tasks={idx['summary'].get('total_tasks')}")


def cmd_judge(args, rm, datasets) -> None:
    if bool(args.run_ids) == args.stored_results:
        sys.exit("Give run IDs or --stored-results")
    provider, _, judge_model = args.judge.partition(":")
    model_filter = args.models.split(",") if args.models else None
    catalog = openrouter_catalog() if provider == "openrouter" else {}
    pricing = (catalog.get(judge_model) or {}).get("pricing")
    config = judge_config(provider, judge_model, max_tokens=args.max_tokens)
    if not config["api_key"] and not args.dry_run:
        sys.exit(f"no API key for provider {provider!r}")

    def judge(label: str, jobs, roots) -> None:
        cost = estimate_judging_cost(jobs, pricing)
        print(f"\n{label}: {len(jobs)} results to judge" + (f", estimated ~${cost:.2f}" if cost is not None else ""))
        for name, n in sorted(Counter(job.model_name for job in jobs).items()):
            print(f"    {n:4d} {name}")
        if args.dry_run or not jobs:
            return
        report = execute_judging(jobs, rm, config, provider=provider, task_roots=roots, workers=args.workers)
        print(f"  outcome: {dict(report.counts)}")
        if report.account_error:
            sys.exit(f"ACCOUNT ERROR: {report.account_error[:300]}")

    if args.stored_results:
        task_refs = None
        if args.tasks_file:
            task_refs = {tuple(line.strip().split("/")) for line in Path(args.tasks_file).read_text().splitlines() if line.strip()}
        jobs, roots = plan_judging_stored(
            rm, judge_model, task_refs=task_refs, model_filter=model_filter, rejudge_before=args.rejudge_before,
        )
        judge("stored results", jobs, roots)
        return

    for run_id in args.run_ids:
        health = inspect_run(rm, datasets, run_id)
        roots = {ref: rm._load_task_results_file(*ref) for ref in health.expected_tasks}
        task_types = {ref: root.get("task_type", "qa") for ref, root in roots.items()}
        jobs = plan_judging(
            health, judge_model, task_types=task_types, model_filter=model_filter,
            rejudge_before=args.rejudge_before,
        )
        try:
            judge(run_id, jobs, roots)
        finally:
            if jobs and not args.dry_run:
                refresh_runs(rm, datasets, [run_id])


def _parse_task_pairs(rm: ResultManager, run_id: str) -> dict[str, list[list[str]]]:
    tasks = rm._load_run_index(run_id).get("tasks") or []
    out: dict[str, list[list[str]]] = {}
    for t in tasks:
        out.setdefault(t["dataset_id"], []).append([t["chart_id"], t["task_id"]])
    return out


def _llm_configs_from_models(specs: str, temperature: float, max_tokens: int) -> list[dict]:
    catalog = openrouter_catalog()
    llm_configs = []
    for spec in specs.split(","):
        provider, _, model_name = spec.partition(":")
        if not model_name:
            sys.exit(f"Model must be PROVIDER:MODEL, got {spec!r}")
        item = catalog.get(model_name) if provider == "openrouter" else None
        modalities = ((item or {}).get("architecture") or {}).get("input_modalities") or []
        llm_configs.append({
            "provider": provider,
            "model_name": model_name,
            "supports_vision": "image" in modalities,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "timeout": 1800,
        })
    return llm_configs


def _llm_configs_from_run(rm: ResultManager, run_id: str) -> list[dict]:
    """The exact model configs of an existing run, so new runs share its config keys."""
    llm_configs = []
    for mi in _model_infos_from_run_index(rm._load_run_index(run_id)):
        config = dict(mi.get("config") or {})
        llm_configs.append({
            "provider": config.pop("type"),
            "model_name": mi["model_name"],
            "supports_vision": bool(mi.get("supports_vision")),
            "supports_raster_generation": bool(mi.get("supports_raster_generation")),
            **config,
        })
    return llm_configs


def cmd_run(args, rm, datasets) -> None:
    if bool(args.models) == bool(args.models_from):
        sys.exit("Give exactly one of --models and --models-from")
    if args.models:
        llm_configs = _llm_configs_from_models(args.models, args.temperature, args.max_tokens)
    else:
        llm_configs = _llm_configs_from_run(rm, args.models_from)
    task_ids = _parse_task_pairs(rm, args.tasks_from) if args.tasks_from else None
    dataset_ids = args.datasets.split(",") if args.datasets else sorted(task_ids or {})
    if args.formats:
        io_types = [([fmt], fmt) for fmt in args.formats.split(",")]
    else:
        io_types = [(args.input_types.split(","), args.output_type)]
    benchmark_configs = [
        {
            "dataset_ids": dataset_ids,
            "input_types": input_types,
            "output_type": output_type,
            "task_ids_by_dataset": {k: v for k, v in task_ids.items() if k in dataset_ids} if task_ids else None,
            "prompt_level": args.prompt_level,
            "chart_description_levels": args.chart_description_levels.split(",") if args.chart_description_levels else None,
        }
        for input_types, output_type in io_types
    ]
    if args.dry_run:
        for benchmark_config in benchmark_configs:
            print(json.dumps({k: v for k, v in benchmark_config.items() if k != "task_ids_by_dataset"}))
            print(f"  {len(expected_tasks({'benchmark_config': benchmark_config}, datasets))} tasks x {len(llm_configs)} models")
        for cfg in llm_configs:
            print(f"  {cfg}")
        return
    new_run_ids = []
    for benchmark_config in benchmark_configs:
        new_run_ids.append(create_batch_run(rm, llm_configs, benchmark_config))
        print(f"created {new_run_ids[-1]}")
    _repair(args, rm, datasets, new_run_ids, set(DEFAULT_REPAIR_CATEGORIES), None)


def cmd_prune_superseded(args, rm, datasets) -> None:
    """Run indexes whose results were all overwritten by a later run with the same config."""
    indexes = {r: rm._load_run_index(r) for r in run_ids(rm)}

    def config(idx):
        bc = idx.get("benchmark_config") or {}
        return (
            tuple(sorted(bc.get("input_types") or [])), bc.get("output_type"), bc.get("prompt_level"),
            tuple(sorted(bc.get("chart_description_levels") or [])),
        )

    def models(idx):
        bc = idx.get("benchmark_config") or {}
        return {_build_config_key(m, bc) for m in _model_infos_from_run_index(idx) if m.get("config")}

    def tasks(idx):
        return {(t["dataset_id"], t["chart_id"], t["task_id"]) for t in idx.get("tasks") or []}

    doomed = []
    for rid, idx in indexes.items():
        for lid, later in indexes.items():
            if later.get("timestamp", "") <= idx.get("timestamp", "") or config(later) != config(idx):
                continue
            if later.get("status") != "completed":
                continue
            if tasks(idx) <= tasks(later) and models(idx) <= models(later):
                doomed.append((rid, lid))
                break
    for rid, lid in doomed:
        print(f"{rid} ({indexes[rid].get('status')}) superseded by {lid}")
    if args.apply:
        for rid, _ in doomed:
            rm.delete_run(rid, delete_results=False)
        print(f"deleted {len(doomed)} run indexes (task results untouched)")
    elif doomed:
        print("re-run with --apply to delete these run indexes")


_D3_FETCH_RE = re.compile(r"d3\.(?:csv|json|tsv|text|xml)\(\s*[\"'`]([^\"'`]+)[\"'`]")

_NODE_SYNTAX_CHECK = r"""
const fs = require("fs"), vm = require("vm");
for (const f of process.argv.slice(1)) {
  const src = fs.readFileSync(f, "utf8");
  try {
    if (/^\s*(import\s[^;]*\bfrom\s|import\s*["']|export\s)/m.test(src)) new vm.SourceTextModule(src, {identifier: f});
    else new vm.Script("(async () => {\n" + src + "\n})", {filename: f});
  }
  catch (e) { console.log(JSON.stringify({file: f, error: String(e.message)})); }
}
"""


def cmd_validate_datasets(args, rm, datasets) -> None:
    problems: list[tuple[str, str]] = []
    d3_files: list[Path] = []
    selected = args.datasets.split(",") if args.datasets else [d.dataset_id for d in datasets.list_datasets()]
    for ds in selected:
        dm = datasets.get_manager(ds)
        for chart in dm.list_charts():
            inputs = dm.get_chart_inputs(chart.chart_id)
            for fmt in ("vega", "vegalite"):
                if fmt in inputs:
                    try:
                        json.loads(inputs[fmt].read_text())
                    except json.JSONDecodeError as e:
                        problems.append((str(inputs[fmt]), f"invalid JSON: {e}"))
            if "svg" in inputs:
                try:
                    ET.parse(inputs["svg"])
                except ET.ParseError as e:
                    problems.append((str(inputs["svg"]), f"invalid SVG/XML: {e}"))
            if "d3" in inputs:
                d3_files.append(inputs["d3"])
                for ref in _D3_FETCH_RE.findall(inputs["d3"].read_text()):
                    if ref.startswith(("http://", "https://", "data:", "${")):
                        continue
                    if not (chart.chart_dir / ref).resolve().exists():
                        problems.append((str(inputs["d3"]), f"data file not found: {ref}"))
            if args.render:
                problems.extend(_render_problems(dm, chart, args.compare_raster))
    if d3_files:
        with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False) as f:
            f.write(_NODE_SYNTAX_CHECK)
        out = subprocess.run(["node", "--experimental-vm-modules", "--no-warnings", f.name, *map(str, d3_files)], capture_output=True, text=True, check=True)
        os.unlink(f.name)
        for line in out.stdout.splitlines():
            item = json.loads(line)
            problems.append((item["file"], f"JavaScript syntax error: {item['error']}"))
    for path, message in sorted(problems):
        print(f"{path}: {message}")
    print(f"{len(problems)} problems")
    if problems:
        sys.exit(1)


def _image_vector(png: bytes):
    import numpy as np
    from PIL import Image

    image = Image.open(io.BytesIO(png)).convert("RGBA")
    canvas = Image.new("RGBA", image.size, "white")
    canvas.alpha_composite(image)
    v = np.asarray(canvas.convert("L").resize((48, 48), Image.BILINEAR), dtype=float).ravel()
    v -= v.mean()
    norm = np.linalg.norm(v)
    return v / norm if norm else v


def _render_problems(dm, chart, min_similarity: float | None) -> list[tuple[str, str]]:
    from annobench.renderers import RendererFactory

    out = []
    reference = dm.get_chart_inputs(chart.chart_id, ["raster"]).get("raster") if min_similarity is not None else None
    reference_vector = _image_vector(reference.read_bytes()) if reference else None
    for fmt, path in dm.get_chart_inputs(chart.chart_id, ["svg", "vegalite", "vega", "d3"]).items():
        if not RendererFactory.is_available(fmt):
            continue
        result = asyncio.run(RendererFactory.get_renderer(fmt).render(
            path.read_text(), base_dir=chart.chart_dir, data_root=dm.datasets_dir,
        ))
        if not result.success:
            out.append((str(path), f"render failed: {result.error}"))
        elif reference_vector is not None:
            similarity = float(_image_vector(result.raster_data) @ reference_vector)
            if similarity < min_similarity:
                out.append((str(path), f"looks different from {reference.name} (similarity {similarity:.2f})"))
    return out


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--results-dir", default=os.environ.get("ANNOBENCH_RESULTS_DIR"))
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("health", help="failure categories per model for runs (default: all)")
    p.add_argument("run_ids", nargs="*")
    p.add_argument("--details", action="store_true", help="list every failing task")
    p.set_defaults(func=cmd_health)

    def repair_options(p):
        p.add_argument("--models", help="comma-separated substrings of model names to include")
        p.add_argument("--max-tokens", type=int, default=DEFAULT_MAX_TOKENS,
                       help="output budget, clamped to each model's limit (default %(default)s)")
        p.add_argument("--workers", type=int, default=6)
        p.add_argument("--dry-run", action="store_true")

    p = sub.add_parser("repair", help="rerun or re-render failed tasks of runs in place")
    p.add_argument("run_ids", nargs="+")
    p.add_argument("--categories", help=f"comma-separated (default: {','.join(DEFAULT_REPAIR_CATEGORIES)})")
    p.add_argument("--exclude-charts", help="comma-separated chart ids to leave as they are")
    repair_options(p)
    p.set_defaults(func=cmd_repair)

    p = sub.add_parser("run", help="start new batch runs and execute them together")
    p.add_argument("--models", help="comma-separated PROVIDER:MODEL")
    p.add_argument("--models-from", help="reuse the exact model configs of an existing run")
    p.add_argument("--datasets", help="comma-separated dataset ids (default: those of --tasks-from)")
    p.add_argument("--tasks-from", help="reuse the task selection of an existing run")
    p.add_argument("--input-types", default="svg")
    p.add_argument("--output-type", default="svg")
    p.add_argument("--formats", help="comma-separated formats, one run each with that format as input and output "
                   "(overrides --input-types/--output-type)")
    p.add_argument("--prompt-level", default="Intent")
    p.add_argument("--chart-description-levels")
    p.add_argument("--temperature", type=float, default=0.1)
    p.add_argument("--max-tokens", type=int, default=DEFAULT_MAX_TOKENS)
    p.add_argument("--workers", type=int, default=6)
    p.add_argument("--dry-run", action="store_true")
    p.set_defaults(func=cmd_run)

    p = sub.add_parser("refresh", help="recompute run summaries and statuses from task results")
    p.add_argument("run_ids", nargs="*")
    p.set_defaults(func=cmd_refresh)

    p = sub.add_parser("judge", help="score successful results of runs with a VLM judge")
    p.add_argument("run_ids", nargs="*")
    p.add_argument("--stored-results", action="store_true",
                   help="instead of runs, judge every stored result, including those made before runs were tracked")
    p.add_argument("--tasks-file", help="with --stored-results, only these tasks (one DATASET/CHART/TASK per line)")
    p.add_argument("--judge", required=True, help="PROVIDER:MODEL of the judge")
    p.add_argument("--models", help="comma-separated substrings of evaluated model names to include")
    p.add_argument("--max-tokens", type=int, help="judge output budget (default: the judge's own)")
    p.add_argument("--rejudge-before", metavar="ISO_TIMESTAMP",
                   help="also replace evaluations by this judge made before this time")
    p.add_argument("--workers", type=int, default=8)
    p.add_argument("--dry-run", action="store_true")
    p.set_defaults(func=cmd_judge)

    p = sub.add_parser("prune-superseded", help="delete run indexes fully replaced by later runs")
    p.add_argument("--apply", action="store_true")
    p.set_defaults(func=cmd_prune_superseded)

    p = sub.add_parser("validate-datasets", help="check chart inputs for syntax and data-path problems")
    p.add_argument("--datasets")
    p.add_argument("--render", action="store_true", help="also render every input (slow)")
    p.add_argument(
        "--compare-raster", type=float, metavar="MIN_SIMILARITY",
        help="with --render, flag inputs whose render correlates with the chart raster less than this (-1..1); "
        "D3 ports often differ in layout, so expect false positives below ~0.3",
    )
    p.set_defaults(func=cmd_validate_datasets)

    args = parser.parse_args()
    rm = ResultManager(args.results_dir)
    datasets = MultiDatasetManager()
    args.func(args, rm, datasets)


if __name__ == "__main__":
    main()

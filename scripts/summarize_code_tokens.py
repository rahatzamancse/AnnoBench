#!/usr/bin/env python3
"""
Summarize tiktoken counts for Vega, Vega-Lite, D3, and SVG chart inputs across all datasets.

Uses the same per-chart file resolution as annobench.dataset_manager (first matching
filename per format in each chart directory). Run from repo root:

  uv run python scripts/summarize_code_tokens.py
  uv run python scripts/summarize_code_tokens.py --price-input-per-token 5e-6 --price-output-per-token 15e-6
"""

from __future__ import annotations

import argparse
import sys
from typing import cast
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import tiktoken

from annobench.dataset_manager import FORMAT_METADATA, MultiDatasetManager
from annobench.json_utils import JSON_EXTENSIONS

CODE_TYPES = ("vega", "vegalite", "d3", "svg")


def io_cost(total_tokens: int, price_in: float, price_out: float) -> float:
    """Cost if total_tokens are billed as input once and the same count as output once."""
    return total_tokens * price_in + total_tokens * price_out


def format_cost_suffix(
    total_tokens: int,
    price_in: float | None,
    price_out: float | None,
) -> str:
    if price_in is None or price_out is None:
        return ""
    c = io_cost(total_tokens, price_in, price_out)
    return f"  est_cost_input_plus_output={c:.6f}"


@dataclass
class FormatStats:
    file_count: int = 0
    total_tokens: int = 0


@dataclass
class DatasetAgg:
    by_format: dict[str, FormatStats] = field(default_factory=lambda: defaultdict(FormatStats))


def discover_dataset_paths(datasets_root: Path) -> list[Path]:
    paths: list[Path] = []
    if not datasets_root.is_dir():
        return paths
    for subdir in sorted(datasets_root.iterdir()):
        if not subdir.is_dir():
            continue
        if any((subdir / f"metadata{ext}").exists() for ext in JSON_EXTENSIONS):
            paths.append(subdir)
    return paths


def read_chart_text(path: Path) -> str:
    return path.read_text(encoding="utf-8", errors="replace")


def collect_stats(mdm: MultiDatasetManager, enc_name: str) -> tuple[dict[str, DatasetAgg], dict[str, FormatStats]]:
    enc = tiktoken.get_encoding(enc_name)
    per_dataset: dict[str, DatasetAgg] = defaultdict(DatasetAgg)
    overall: dict[str, FormatStats] = defaultdict(FormatStats)

    for ds_id, ds_info in sorted(mdm.datasets.items()):
        manager = ds_info.manager
        for chart in manager.list_charts():
            inputs = manager.get_chart_inputs(chart.chart_id, list(CODE_TYPES))
            for fmt in CODE_TYPES:
                p = inputs.get(fmt)
                if p is None:
                    continue
                text = read_chart_text(p)
                n = len(enc.encode(text)) * 3
                bucket = per_dataset[ds_id].by_format[fmt]
                bucket.file_count += 1
                bucket.total_tokens += n
                og = overall[fmt]
                og.file_count += 1
                og.total_tokens += n

    return per_dataset, overall


def print_report(
    enc_name: str,
    per_dataset: dict[str, DatasetAgg],
    overall: dict[str, FormatStats],
    mdm: MultiDatasetManager,
    price_in: float | None,
    price_out: float | None,
) -> None:
    print(f"tiktoken encoding: {enc_name}")
    if price_in is not None and price_out is not None:
        print(
            "pricing: input/output per token (same currency); "
            "est_cost = total_tokens*input_rate + total_tokens*output_rate "
            "(assumes output length equals input length for summed tokens)"
        )
    print()

    for ds_id in sorted(per_dataset.keys()):
        ds_info = mdm.datasets[ds_id]
        print(f"Dataset: {ds_id} ({ds_info.name})")
        agg = per_dataset[ds_id]
        for fmt in CODE_TYPES:
            st = agg.by_format.get(fmt)
            if st is None or st.file_count == 0:
                label = FORMAT_METADATA[fmt]["label"]
                print(f"  {label}: no files")
                continue
            label = FORMAT_METADATA[fmt]["label"]
            avg = st.total_tokens / st.file_count
            suf = format_cost_suffix(st.total_tokens, price_in, price_out)
            print(
                f"  {label}: files={st.file_count}  "
                f"total_tokens={st.total_tokens}  avg_tokens_per_file={avg:.2f}{suf}"
            )
        print()

    print("All datasets combined")
    grand_files = 0
    grand_tokens = 0
    for fmt in CODE_TYPES:
        st = overall.get(fmt)
        if st is None or st.file_count == 0:
            label = FORMAT_METADATA[fmt]["label"]
            print(f"  {label}: no files")
            continue
        label = FORMAT_METADATA[fmt]["label"]
        avg = st.total_tokens / st.file_count
        grand_files += st.file_count
        grand_tokens += st.total_tokens
        suf = format_cost_suffix(st.total_tokens, price_in, price_out)
        print(
            f"  {label}: files={st.file_count}  "
            f"total_tokens={st.total_tokens}  avg_tokens_per_file={avg:.2f}{suf}"
        )
    if grand_files:
        print()
        avg_all = grand_tokens / grand_files
        suf = format_cost_suffix(grand_tokens, price_in, price_out)
        print(
            f"  All four formats (every file counted once): "
            f"files={grand_files}  total_tokens={grand_tokens}  "
            f"avg_tokens_per_file={avg_all:.2f}{suf}"
        )


def main() -> None:
    doc = __doc__ or ""
    parser = argparse.ArgumentParser(description=doc.split("\n\n")[0])
    parser.add_argument(
        "--encoding",
        default="cl100k_base",
        help="tiktoken encoding (e.g. cl100k_base, o200k_base)",
    )
    parser.add_argument(
        "--datasets-root",
        type=Path,
        default=None,
        help="Directory containing dataset folders (default: <repo>/datasets)",
    )
    parser.add_argument(
        "--price-input-per-token",
        type=float,
        default=None,
        metavar="RATE",
        help="Price per input token (e.g. 5e-6 for $5 per 1M tokens). "
        "Use with --price-output-per-token.",
    )
    parser.add_argument(
        "--price-output-per-token",
        type=float,
        default=None,
        metavar="RATE",
        help="Price per output token (e.g. 15e-6 for $15 per 1M tokens). "
        "Use with --price-input-per-token.",
    )
    args = parser.parse_args()

    pin, pout = args.price_input_per_token, args.price_output_per_token
    if (pin is None) ^ (pout is None):
        print(
            "Both --price-input-per-token and --price-output-per-token are required for cost estimates.",
            file=sys.stderr,
        )
        sys.exit(2)
    if (pin is not None and pin < 0) or (pout is not None and pout < 0):
        print("Prices must be non-negative.", file=sys.stderr)
        sys.exit(2)

    if args.datasets_root is not None:
        paths = discover_dataset_paths(args.datasets_root.resolve())
        if not paths:
            print(f"No datasets found under {args.datasets_root}", file=sys.stderr)
            sys.exit(1)
        dataset_paths = cast(list[Path | str], paths)
    else:
        dataset_paths = None

    mdm = MultiDatasetManager(dataset_paths=dataset_paths)
    per_dataset, overall = collect_stats(mdm, args.encoding)
    print_report(args.encoding, per_dataset, overall, mdm, pin, pout)


if __name__ == "__main__":
    main()

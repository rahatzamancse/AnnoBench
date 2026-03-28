#!/usr/bin/env python3
"""Replace legacy participant UUIDs with short ids inside JSON under the results directory."""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

UUID_RE = re.compile(
    r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"
)


def repo_root() -> Path:
    return Path(__file__).resolve().parent.parent


def build_mapping(to_groups: list[list[str]]) -> dict[str, str]:
    """Each group is [short_id, uuid, uuid, ...]."""
    m: dict[str, str] = {}
    for grp in to_groups:
        if len(grp) < 2:
            print(
                "error: each --to needs a short participant id and at least one UUID",
                file=sys.stderr,
            )
            raise SystemExit(2)
        short_id, *uuids = grp
        for u in uuids:
            if not UUID_RE.match(u):
                print(f"error: not a UUID string: {u!r}", file=sys.stderr)
                raise SystemExit(2)
            if u in m and m[u] != short_id:
                print(
                    f"error: UUID {u!r} cannot map to both {m[u]!r} and {short_id!r}",
                    file=sys.stderr,
                )
                raise SystemExit(2)
            m[u] = short_id
    return m


def apply_replacements(text: str, old_to_new: dict[str, str]) -> tuple[str, int]:
    total = 0
    out = text
    for old, new in old_to_new.items():
        n = out.count(old)
        if n:
            total += n
            out = out.replace(old, new)
    return out, total


def no_duplicate_keys(pairs):
    d = {}
    for k, v in pairs:
        if k in d:
            raise ValueError(f"duplicate JSON key: {k!r}")
        d[k] = v
    return d


def validate_json(content: str) -> None:
    json.loads(content, object_pairs_hook=no_duplicate_keys)


def iter_json_files(results_dir: Path) -> list[Path]:
    return sorted(p for p in results_dir.rglob("*.json") if p.is_file())


def main() -> int:
    parser = argparse.ArgumentParser(
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Example:
  python3 scripts/rename_participant_ids.py \\
    --to rWBzckAn 64781f5d-ed19-4ee2-9e2d-73be07265b56 31b9145a-b31a-415e-942f-ea83088b8c59 \\
    --to GeSZiY52 fa5f8a28-7708-4fae-868a-8920562c7aa1 3313a1e0-671e-4a95-a3fb-f9d2d74f3f0a
""".strip(),
    )
    parser.add_argument(
        "results_dir",
        nargs="?",
        type=Path,
        default=None,
        help="Results directory to scan (default: <repo>/results)",
    )
    parser.add_argument(
        "--to",
        dest="to_groups",
        action="append",
        nargs="+",
        metavar="ARG",
        required=True,
        help="short id then one or more UUIDs to rewrite to that id (repeatable)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="print what would change; do not write files",
    )
    parser.add_argument(
        "--no-validate",
        action="store_true",
        help="skip JSON parse (and duplicate-key check) after edits",
    )
    args = parser.parse_args()

    root = repo_root()
    results_dir = args.results_dir
    if results_dir is None:
        results_dir = root / "results"
    else:
        results_dir = results_dir if results_dir.is_absolute() else root / results_dir

    if not results_dir.is_dir():
        print(f"error: not a directory: {results_dir}", file=sys.stderr)
        return 1

    old_to_new = build_mapping(args.to_groups)
    files = iter_json_files(results_dir)
    changed_files = 0
    total_repls = 0
    would_touch = 0

    for path in files:
        try:
            text = path.read_text(encoding="utf-8")
        except OSError as e:
            print(f"skip read error {path}: {e}", file=sys.stderr)
            continue
        new_text, n = apply_replacements(text, old_to_new)
        if n == 0:
            continue
        total_repls += n
        would_touch += 1
        if args.dry_run:
            print(f"would update {path} ({n} occurrence(s))")
            continue
        if not args.no_validate:
            try:
                validate_json(new_text)
            except (json.JSONDecodeError, ValueError) as e:
                print(f"refuse to write {path}: {e}", file=sys.stderr)
                return 1
        path.write_text(new_text, encoding="utf-8")
        print(f"updated {path} ({n} occurrence(s))")
        changed_files += 1

    if args.dry_run:
        print(f"dry-run: {len(files)} file(s) scanned, {would_touch} file(s) would change")
    else:
        print(f"done: {changed_files} file(s) written, {total_repls} replacement(s)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

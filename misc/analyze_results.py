#!/usr/bin/env python3
"""Convert revisit study JSON(s) to CSV: rows=participants, columns=chart_id_task_id, cells=pass/fail."""

import argparse
import csv
import json
import re
import sys
from pathlib import Path

META_COMPONENTS = {"Introduction", "task-description", "conclusion", "end"}


def participants_from_data(data) -> list[dict]:
    """Normalize input to a list of participant objects (each has participantId and answers)."""
    if isinstance(data, list):
        return data
    if isinstance(data, dict) and "participantId" in data:
        return [data]
    if isinstance(data, dict):
        for v in data.values():
            if isinstance(v, list) and v and isinstance(v[0], dict) and "participantId" in v[0]:
                return v
    return []


def chart_task_from_answer_key(key: str, component_name: str | None) -> str | None:
    """Derive column id <chart_id>_<task_id> from answer key or componentName. Return None for meta."""
    if component_name and component_name in META_COMPONENTS:
        return None
    if component_name and re.match(r"^[\w]+_t\d+_", component_name):
        return component_name
    stripped = re.sub(r"_\d+$", "", key) if isinstance(key, str) else ""
    if stripped and re.match(r"^[\w]+_t\d+_", stripped):
        return stripped
    return None


def participant_to_row(participant: dict) -> tuple[str, dict[str, str]]:
    """Build (participant_id, { chart_id_task_id: pass|fail }) from one participant object."""
    pid = participant.get("participantId") or "unknown"
    answers = participant.get("answers") or {}
    by_column: dict[str, list[str]] = {}

    for key, entry in answers.items():
        if not isinstance(entry, dict):
            continue
        answer = entry.get("answer") or {}
        pf = answer.get("pass-fail")
        if pf is None and "pass-fail" not in answer:
            continue
        component_name = entry.get("componentName")
        col = chart_task_from_answer_key(key, component_name)
        if col is None:
            continue
        if col not in by_column:
            by_column[col] = []
        by_column[col].append("pass" if pf == "pass" else "fail")

    row = {}
    for col, verdicts in by_column.items():
        row[col] = "pass" if all(v == "pass" for v in verdicts) else "fail"
    return pid, row


def parse_task_list(value: str) -> list[str]:
    """Parse tab or comma separated task IDs; strip whitespace and drop empties."""
    tasks = []
    for part in re.split(r"[\t,]", value):
        t = part.strip()
        if t:
            tasks.append(t)
    return tasks


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Build CSV from revisit study JSON(s): columns=chart_id_task_id, rows=participants, cells=pass/fail."
    )
    parser.add_argument(
        "json_files",
        nargs="+",
        type=Path,
        help="One or more revisit study JSON files (array of participants or single participant).",
    )
    parser.add_argument("-o", "--output", type=Path, required=True, help="Output CSV path.")
    parser.add_argument(
        "-t",
        "--tasks",
        type=str,
        default=None,
        metavar="LIST_OR_FILE",
        help="Tab or comma separated list of task IDs (chart_id_task_id) for column order. "
        "If LIST_OR_FILE is a path to an existing file, task IDs are read from that file; otherwise the value is used as the list.",
    )
    args = parser.parse_args()

    rows_data: list[tuple[str, dict[str, str]]] = []
    all_columns: set[str] = set()

    for path in args.json_files:
        if not path.exists():
            raise SystemExit(f"File not found: {path}")
        data = json.loads(path.read_text())
        participants = participants_from_data(data)
        if not participants:
            raise SystemExit(f"No participant data in {path} (expected array or object with participantId).")
        for p in participants:
            pid, row = participant_to_row(p)
            rows_data.append((pid, row))
            all_columns.update(row.keys())

    if args.tasks is not None:
        tasks_source = Path(args.tasks)
        if tasks_source.exists():
            task_list = parse_task_list(tasks_source.read_text())
        else:
            task_list = parse_task_list(args.tasks)
        columns = task_list
        in_data_not_in_list = sorted(all_columns - set(task_list))
        in_list_not_in_data = [t for t in task_list if t not in all_columns]
        if in_data_not_in_list:
            print("Warning: The following columns appear in the data but are not in the task list; they are omitted from the CSV:", file=sys.stderr)
            for c in in_data_not_in_list:
                print(f"  - {c}", file=sys.stderr)
        if in_list_not_in_data:
            print("Warning: The following names were in the task list but do not appear in the data; their cells will be empty:", file=sys.stderr)
            for c in in_list_not_in_data:
                print(f"  - {c}", file=sys.stderr)
    else:
        columns = sorted(all_columns)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["participant"] + columns)
        for pid, row in rows_data:
            w.writerow([pid] + [row.get(c, "") for c in columns])

    print(f"Wrote {len(rows_data)} rows, {len(columns)} columns -> {args.output}")


if __name__ == "__main__":
    main()

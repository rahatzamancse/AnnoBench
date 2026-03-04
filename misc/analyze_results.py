#!/usr/bin/env python3
"""Analyze a revisit participant JSON export and print a summary."""

import json
import sys
from pathlib import Path


def analyze(path: str) -> None:
    data = json.loads(Path(path).read_text())
    answers: dict = data.get("answers", {})

    META_COMPONENTS = {"Introduction", "task-description", "conclusion", "end"}

    trials = []
    for key, entry in answers.items():
        comp = entry.get("componentName", "")
        if comp in META_COMPONENTS:
            continue
        verdict = entry.get("answer", {}).get("pass-fail")
        feedback = (entry.get("answer", {}).get("feedback") or "").strip()
        trials.append(
            {
                "name": comp,
                "identifier": entry.get("identifier", key),
                "verdict": verdict,
                "feedback": feedback,
                "timed_out": entry.get("timedOut", False),
                "duration_s": _duration(entry),
            }
        )

    passed = [t for t in trials if t["verdict"] == "pass"]
    failed = [t for t in trials if t["verdict"] == "fail"]
    unanswered = [t for t in trials if t["verdict"] is None]
    with_comments = [t for t in trials if t["feedback"]]
    timed_out = [t for t in trials if t["timed_out"]]

    print(f"Participant : {data.get('participantId', 'N/A')}")
    print(f"Completed   : {data.get('completed', 'N/A')}")
    print()
    print(f"Total trials: {len(trials)}")
    print(f"  Passed    : {len(passed)}")
    print(f"  Failed    : {len(failed)}")
    print(f"  Unanswered: {len(unanswered)}")
    print(f"  Timed out : {len(timed_out)}")
    print(f"  With comments: {len(with_comments)}")
    if trials:
        rate = len(passed) / (len(passed) + len(failed)) * 100 if (passed or failed) else 0
        print(f"  Pass rate : {rate:.1f}%")

    if failed:
        print(f"\n{'='*60}")
        print("FAILED TRIALS")
        print(f"{'='*60}")
        for t in failed:
            line = f"  - {t['name']}"
            if t["feedback"]:
                line += f'  [{t["feedback"]}]'
            print(line)

    if with_comments:
        print(f"\n{'='*60}")
        print("TRIALS WITH COMMENTS")
        print(f"{'='*60}")
        for t in with_comments:
            print(f"  - {t['name']} ({t['verdict']}): {t['feedback']}")

    if unanswered:
        print(f"\n{'='*60}")
        print("UNANSWERED TRIALS")
        print(f"{'='*60}")
        for t in unanswered:
            print(f"  - {t['name']}")


def _duration(entry: dict) -> float | None:
    s, e = entry.get("startTime", 0), entry.get("endTime", -1)
    if s and e > 0:
        return round((e - s) / 1000, 1)
    return None


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(f"Usage: {sys.argv[0]} <participant.json>", file=sys.stderr)
        sys.exit(1)
    analyze(sys.argv[1])

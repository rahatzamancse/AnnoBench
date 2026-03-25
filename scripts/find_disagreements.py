"""Find manual evaluation disagreements where any two evaluators differ by more than 1 on any rubric."""

import json
from itertools import combinations
from pathlib import Path


def find_disagreements(results_dir: Path, threshold: int = 1):
    disagreements = []

    for results_file in sorted(results_dir.rglob("results.json")):
        with open(results_file) as f:
            data = json.load(f)

        dataset_id = data.get("dataset_id", "")
        chart_id = data.get("chart_id", "")
        task_id = data.get("task_id", "")

        for task_result in data.get("task_results", []):
            result = task_result.get("result", {})
            manual_evals = result.get("manual_evaluations")
            if not manual_evals or len(manual_evals) < 2:
                continue

            model_name = task_result.get("model_info", {}).get("model_name", "unknown")
            benchmark_cfg = task_result.get("benchmark_config", {})
            output_type = benchmark_cfg.get("output_type", "")
            prompt_level = benchmark_cfg.get("prompt_level", "")

            scores_by_question: dict[str, dict[str, int]] = {}
            for eval_id, eval_data in manual_evals.items():
                mer = eval_data.get("manual_evaluation_results")
                if not mer:
                    continue
                for resp in mer.get("responses", []):
                    qid = resp["question_id"]
                    scores_by_question.setdefault(qid, {})[eval_id] = resp["value"]

            for qid, eval_scores in scores_by_question.items():
                if len(eval_scores) < 2:
                    continue
                for (id_a, score_a), (id_b, score_b) in combinations(eval_scores.items(), 2):
                    diff = abs(score_a - score_b)
                    if diff > threshold:
                        disagreements.append({
                            "file": str(results_file.relative_to(results_dir)),
                            "dataset": dataset_id,
                            "chart": chart_id,
                            "task": task_id,
                            "model": model_name,
                            "output_type": output_type,
                            "prompt_level": prompt_level,
                            "question_id": qid,
                            "eval_a": id_a,
                            "score_a": score_a,
                            "eval_b": id_b,
                            "score_b": score_b,
                            "difference": diff,
                        })

    return disagreements


def main():
    results_dir = Path(__file__).resolve().parent.parent / "results"
    disagreements = find_disagreements(results_dir)

    if not disagreements:
        print("No disagreements found (threshold > 1).")
        return

    groups: dict[tuple, list[dict]] = {}
    for d in disagreements:
        key = (d["file"], d["model"], d["output_type"], d["prompt_level"])
        groups.setdefault(key, []).append(d)

    sorted_groups = sorted(groups.items(), key=lambda item: sum(d["difference"] for d in item[1]), reverse=True)

    total_rubrics = sum(len(ds) for _, ds in sorted_groups)
    print(f"Found {total_rubrics} rubric disagreement(s) with difference > 1:\n")

    for (file, model, output_type, prompt_level), ds in sorted_groups:
        total_diff = sum(d["difference"] for d in ds)
        print(f"--- {file} --- (total_diff={total_diff})")
        print(f"    dataset={ds[0]['dataset']}  chart={ds[0]['chart']}  task={ds[0]['task']}")
        print(f"  model={model}  output={output_type}  prompt={prompt_level}")
        for d in ds:
            print(
                f"    rubric={d['question_id']}:  {d['score_a']} vs {d['score_b']}  (diff={d['difference']})\n"
                f"    eval_ids: {d['eval_a'][:12]}… vs {d['eval_b'][:12]}…"
            )
        print()


if __name__ == "__main__":
    main()

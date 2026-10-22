import json
from types import SimpleNamespace

import pytest

from annobench.evaluators import VLMJudge, VLMJudgeError
from annobench.evaluators.vlm_judge_evaluator import DEFAULT_JUDGE_MAX_TOKENS
from annobench.result_manager import ResultManager, has_vlm_evaluation, latest_vlm_scores
from annobench.run_judging import plan_judging
from annobench.run_repair import RunHealth
from annobench.scoring_rubrics import complete_scores, get_max_scores_by_keyword

FULL = {kw: 2 for kw in get_max_scores_by_keyword("annotation")}


def _eval(scores, model="judge-a", ts="2026-10-13T10:00:00"):
    return {"judge_model": {"model_name": model, "timestamp": ts}, "scores": scores}


def test_complete_scores_requires_every_dimension_in_range():
    assert complete_scores(FULL, "annotation") == {k: 2.0 for k in FULL}
    assert complete_scores({}, "annotation") is None
    assert complete_scores({**FULL, next(iter(FULL)): 4}, "annotation") is None
    assert complete_scores({**FULL, next(iter(FULL)): True}, "annotation") is None
    assert complete_scores({**FULL, next(iter(FULL)): "x"}, "annotation") is None
    assert complete_scores(None, "annotation") is None
    assert complete_scores({"Score": 7}, "qa") == {"Score": 7.0}


def test_latest_vlm_scores_skips_failed_and_older_evaluations():
    older = {k: 1 for k in FULL}
    evals = [
        _eval(older, ts="2026-03-01T00:00:00"),
        _eval(FULL, ts="2026-10-01T00:00:00"),
        _eval({}, ts="2026-10-05T00:00:00"),
    ]
    assert latest_vlm_scores(evals, "annotation") == {k: 2.0 for k in FULL}
    assert latest_vlm_scores([_eval({})], "annotation") is None
    assert latest_vlm_scores(None, "annotation") is None


def test_has_vlm_evaluation_ignores_failed_evaluations_of_the_judge():
    assert not has_vlm_evaluation([_eval({}, model="judge-a")], "annotation", "judge-a")
    assert not has_vlm_evaluation([_eval(FULL, model="judge-b")], "annotation", "judge-a")
    assert has_vlm_evaluation([_eval({}), _eval(FULL)], "annotation", "judge-a")


class _FakeModel:
    def __init__(self, text):
        self.text = text
        self.calls = []

    def generate_text(self, prompt, **kwargs):
        self.calls.append(kwargs)
        return SimpleNamespace(text=self.text)


def _judge(text):
    judge = object.__new__(VLMJudge)
    judge.max_tokens = DEFAULT_JUDGE_MAX_TOKENS
    judge.model = _FakeModel(text)
    return judge


def _annotation_task(tmp_path):
    for name in ("in.png", "out.png"):
        (tmp_path / name).write_bytes(b"png")
    return {
        "task_id": "t", "chart_id": "c", "task_type": "annotation", "prompt": "p", "model_output": "",
        "annotation_rasters": {"input_rasters": {"svg": "in.png"}, "annotated": "out.png"},
    }


def test_judge_scores_a_valid_reply(tmp_path):
    reply = '```json\n%s\n```' % json.dumps({**FULL, "explanation": "ok", "issues": []})
    judge = _judge(reply)
    result = judge.judge_task(_annotation_task(tmp_path), task_dir=str(tmp_path))
    assert result["scores"] == {k: 2.0 for k in FULL}
    assert judge.model.calls[0]["max_tokens"] == DEFAULT_JUDGE_MAX_TOKENS


@pytest.mark.parametrize("reply", [
    "I cannot evaluate this.",
    '{"Precise": 2, "explanation": "partial"}',
    '{"Precise": "high", "Visible": 2',
])
def test_judge_raises_instead_of_scoring_zero(tmp_path, reply):
    with pytest.raises(VLMJudgeError):
        _judge(reply).judge_task(_annotation_task(tmp_path), task_dir=str(tmp_path))


def test_judge_raises_without_rasters(tmp_path):
    task = _annotation_task(tmp_path)
    task["annotation_rasters"]["annotated"] = "missing.png"
    with pytest.raises(VLMJudgeError):
        _judge("{}").judge_task(task, task_dir=str(tmp_path))


def test_plan_judging_selects_unjudged_healthy_results():
    refs = [("ds", "c", f"t{i}") for i in range(5)]
    raster = {"rasters": {"annotated": "a.png"}}
    entries = {
        (refs[0], 0): {**raster},
        (refs[1], 0): {**raster, "vlm_evaluations": [_eval(FULL, model="argon")]},
        (refs[2], 0): {**raster, "vlm_evaluations": [_eval({}, model="argon")]},
        (refs[3], 0): {"rasters": {}},
        (refs[4], 0): {**raster},
    }
    categories = {key: None for key in entries}
    categories[(refs[4], 0)] = "render_model"
    health = RunHealth("run", {}, [{"model_name": "m"}], refs, categories, entries)
    jobs = plan_judging(health, "argon", task_types={r: "annotation" for r in refs})
    assert [job.task for job in jobs] == [refs[0], refs[2]]


def test_plan_judging_rejudges_evaluations_older_than_cutoff():
    ref = ("ds", "c", "t")
    entry = {"rasters": {"annotated": "a.png"},
             "vlm_evaluations": [_eval(FULL, model="argon", ts="2026-10-13T10:00:00")]}
    health = RunHealth("run", {}, [{"model_name": "m"}], [ref], {(ref, 0): None}, {(ref, 0): entry})
    types = {ref: "annotation"}
    assert plan_judging(health, "argon", task_types=types, rejudge_before="2026-10-13T09:00:00") == []
    assert len(plan_judging(health, "argon", task_types=types, rejudge_before="2026-10-13T11:00:00")) == 1


def test_set_vlm_eval_replaces_the_same_judge_only(tmp_path):
    rm = ResultManager(str(tmp_path))
    mi, bc = {"model_name": "m", "config": {}}, {"output_type": "svg"}
    other = _eval(FULL, model="judge-b")
    rm._save_task_results_file("ds", "c", "t", {
        "task_type": "annotation",
        "task_results": [{"model_info": mi, "benchmark_config": bc,
                          "vlm_evaluations": [_eval({}, model="judge-a"), other]}],
    })
    new = _eval(FULL, model="judge-a", ts="2026-10-14T00:00:00")
    rm.set_vlm_eval_for_task("ds", "c", "t", mi, bc, new)
    stored = rm._load_task_results_file("ds", "c", "t")["task_results"][0]["vlm_evaluations"]
    assert stored == [other, new]


def test_set_vlm_eval_picks_the_entry_by_annotated_raster(tmp_path):
    rm = ResultManager(str(tmp_path))
    mi, bc = {"model_name": "m", "config": {}}, {"output_type": "svg"}
    rm._save_task_results_file("ds", "c", "t", {
        "task_type": "annotation",
        "task_results": [{"model_info": mi, "benchmark_config": bc, "rasters": {"annotated": f"{d}/annotated.png"}}
                         for d in ("a", "b")],
    })
    rm.set_vlm_eval_for_task("ds", "c", "t", mi, bc, _eval(FULL), annotated_raster="b/annotated.png")
    first, second = rm._load_task_results_file("ds", "c", "t")["task_results"]
    assert "vlm_evaluations" not in first
    assert second["vlm_evaluations"] == [_eval(FULL)]

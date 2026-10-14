"""
VLM Judge.
Uses a Vision Language Model to score benchmark task results on the rubric.
"""

import json
import os
import re
from typing import Any

from ..scoring_rubrics import complete_scores, get_rubric, get_max_score_per_question
from ..models import ModelFactory

DEFAULT_JUDGE_MAX_TOKENS = 16384


class VLMJudgeError(RuntimeError):
    """The judge could not produce a usable score (bad reply or missing rasters)."""


def _format_expected_section(expected_answers: Any) -> str:
    """Build the EXPECTED ANSWERS section for VLM prompts."""
    if not expected_answers:
        return ""
    if isinstance(expected_answers, list):
        lines = "\n".join(f"- {a}" for a in expected_answers)
        return f"EXPECTED ANSWERS:\n{lines}"
    return f"EXPECTED ANSWER: {expected_answers}"


def _extract_scores(response: dict[str, Any], task_type: str) -> dict[str, float]:
    """Rubric scores from a parsed judge reply; raises when any dimension is missing or out of range."""
    scores = complete_scores(response, task_type)
    if scores is None:
        raise VLMJudgeError(f"Judge reply lacks valid rubric scores: {json.dumps(response)[:300]}")
    return scores


def _build_scoring_sheet(task_type: str) -> str:
    """Build the scoring sheet section of the prompt from the rubric."""
    rubric = get_rubric(task_type)
    max_score = get_max_score_per_question(task_type)
    lines = []
    for i, q in enumerate(rubric, 1):
        lines.append(f'{i}. {q["keyword"]}: {q["question"]} (0 to {max_score})')
        instructions = q.get("scoring_instructions")
        if instructions:
            lines.append(f"   Scoring: {instructions}")
    return "\n".join(lines)


def _build_json_format(task_type: str) -> str:
    """Build the expected JSON format string from the rubric."""
    rubric = get_rubric(task_type)
    max_score = get_max_score_per_question(task_type)
    fields = ", ".join(
        f'"{q["keyword"]}": <int 0-{max_score}>' for q in rubric
    )
    return f'{{{fields}, "issues": ["<issue 1>", ...], "explanation": "<brief assessment>"}}'


class VLMJudge:
    """Standalone VLM judge that scores benchmark task results.

    Works for all task types:
    - Annotation tasks: sends original/annotated rasters, scores on rubric dimensions
    - Text tasks (Q&A, etc.): sends prompt + model output, scores on rubric dimensions
    """

    ANNOTATION_PROMPT_TEMPLATE = """
    
    
    You are evaluating chart annotations. You are given two rasters:
1. RASTER 1 - The ORIGINAL chart
2. RASTER 2 - The ANNOTATED chart

TASK DESCRIPTION: {task_description}

You must be a strict evaluator. Each scoring dimension below has EXACT score levels (0-3). You MUST assign one of these exact integer scores per dimension based on which level description best matches the output. Do NOT interpolate between levels.
    
SCORING MARKSHEET:
{scoring_sheet}

STRICT EVALUATION POLICY:

You must assume the annotation is imperfect unless it clearly meets ALL criteria for a perfect score.

For example, Score of 3 is ONLY allowed if:
- there are ZERO visible issues (Visible = 3)
- placement is exact (not approximate) (Precise = 3)

If ANY issue exists, even minor, the maximum score is 2.
If unsure between two scores, ALWAYS choose the LOWER score.
Most annotations are not perfect. Use score 3 sparingly.

AUTOMATIC DOWNGRADE RULES:

- If annotation overlaps ANY chart element → Visible ≤ 2
- If placement is not pixel-aligned or slightly offset → Precise ≤ 2
- If text is not exactly matching the task → Relevant ≤ 2
- If any styling differs from chart palette → Consistent ≤ 2

You MUST first identify ALL issues before assigning scores.

If no issues are listed, you must double-check carefully. Perfect annotations are extremely rare.

EXPECTED SCORING DISTRIBUTION:

Most annotations are NOT perfect.
Scores of 3 should be rare (<20% of cases).
Scores of 2 are most common.


You MUST respond with ONLY a JSON object in this exact format (no markdown, no extra text):
{json_format}"""

    TEXT_TASK_PROMPT_TEMPLATE = """You are given a task prompt alongside the input and output of an LLM model that was asked to perform the task. Your job is to judge and score the LLM based on the output it provided and fill out a scoring sheet.

TASK PROMPT:
{task_prompt}

{expected_section}

MODEL OUTPUT:
{model_output}

Evaluate the model's output on the following scoring sheet:
{scoring_sheet}

You MUST respond with ONLY a JSON object in this exact format (no markdown, no extra text):
{json_format}"""

    def __init__(self, vlm_config: dict[str, Any]):
        config = dict(vlm_config)
        if "provider" in config and "type" not in config:
            config["type"] = config.pop("provider")
        self.max_tokens = config.pop("max_tokens", None) or DEFAULT_JUDGE_MAX_TOKENS
        self.model = ModelFactory.create(config)

    def judge_task(
        self,
        task_data: dict[str, Any],
        task_dir: str | None = None,
    ) -> dict[str, Any]:
        """Judge a single task from benchmark results.

        Args:
            task_data: Dict with keys task_id, chart_id, task_type, prompt,
                       model_output, annotation_rasters, expected_answers, etc.
            task_dir: Absolute path to the task directory; raster paths in
                annotation_rasters are relative to this.
        """
        task_type = task_data.get("task_type", "qa")
        annotation_rasters = (
            task_data.get("annotation_rasters")
            or task_data.get("metadata", {}).get("annotation_rasters")
            or {}
        )
        if task_type == "annotation" and annotation_rasters:
            return self._judge_annotation_task(task_data, annotation_rasters, task_dir)
        return self._judge_text_task(task_data)

    # ------------------------------------------------------------------
    # Annotation judging
    # ------------------------------------------------------------------

    def _judge_annotation_task(
        self,
        task_data: dict,
        annotation_rasters: dict,
        task_dir: str | None,
    ) -> dict[str, Any]:
        task_type = "annotation"
        raster_paths: list[str] = []

        original_rel = annotation_rasters.get("original")
        if not original_rel:
            input_rasters = annotation_rasters.get("input_rasters", {})
            if input_rasters:
                original_rel = next(iter(input_rasters.values()))

        for rel_path in (original_rel, annotation_rasters.get("annotated")):
            if rel_path and task_dir:
                abs_path = os.path.join(task_dir, rel_path)
                if os.path.exists(abs_path):
                    raster_paths.append(abs_path)

        if len(raster_paths) < 2:
            raise VLMJudgeError("Could not load the original and annotated rasters")

        prompt = self.ANNOTATION_PROMPT_TEMPLATE.format(
            task_description=task_data.get("prompt", ""),
            scoring_sheet=_build_scoring_sheet(task_type),
            json_format=_build_json_format(task_type),
        )

        resp = self.model.generate_text(prompt, raster_paths=raster_paths, max_tokens=self.max_tokens)
        response = _parse_json_response(resp.text)

        return _make_result(
            task_data,
            task_type=task_type,
            scores=_extract_scores(response, task_type),
            explanation=response.get("explanation", ""),
            issues=response.get("issues", []),
        )

    # ------------------------------------------------------------------
    # Text-based judging (Q&A, etc.)
    # ------------------------------------------------------------------

    def _judge_text_task(self, task_data: dict) -> dict[str, Any]:
        task_type = task_data.get("task_type", "qa")
        expected_section = _format_expected_section(task_data.get("expected_answers"))

        prompt = self.TEXT_TASK_PROMPT_TEMPLATE.format(
            task_prompt=task_data.get("prompt", ""),
            expected_section=expected_section,
            model_output=task_data.get("model_output", ""),
            scoring_sheet=_build_scoring_sheet(task_type),
            json_format=_build_json_format(task_type),
        )

        resp = self.model.generate_text(prompt, max_tokens=self.max_tokens)
        response = _parse_json_response(resp.text)

        return _make_result(
            task_data,
            task_type=task_type,
            scores=_extract_scores(response, task_type),
            explanation=response.get("explanation", ""),
            issues=response.get("issues", []),
        )


# ======================================================================
# Helpers
# ======================================================================


def _make_result(
    task_data: dict,
    *,
    task_type: str,
    scores: dict[str, float],
    explanation: str,
    issues: list[str],
) -> dict[str, Any]:
    return {
        "task_id": task_data.get("task_id", ""),
        "chart_id": task_data.get("chart_id", ""),
        "task_type": task_type,
        "scores": scores,
        "explanation": explanation,
        "issues": issues,
    }


def _parse_json_response(response_text: str) -> dict[str, Any]:
    json_str = _extract_json_string(response_text)
    if json_str is None:
        raise VLMJudgeError(f"Judge reply contains no JSON: {response_text[:300]!r}")

    try:
        return json.loads(json_str)
    except json.JSONDecodeError:
        pass

    stripped = json_str.strip()
    if stripped.startswith("{{") and stripped.endswith("}}"):
        try:
            return json.loads(stripped[1:-1])
        except json.JSONDecodeError:
            pass

    repaired = _repair_truncated_json(stripped)
    if repaired is not None:
        return repaired

    raise VLMJudgeError(f"Judge reply is not valid JSON: {response_text[:300]!r}")


def _extract_json_string(text: str) -> str | None:
    """Extract JSON object string from VLM response text."""
    m = re.search(r"```json\s*(.*?)\s*```", text, re.DOTALL)
    if m:
        return m.group(1)

    m = re.search(r"\{.*\}", text, re.DOTALL)
    if m:
        return m.group(0)

    brace = text.find("{")
    if brace != -1:
        return text[brace:]

    return None


def _repair_truncated_json(text: str) -> dict[str, Any] | None:
    """Try to parse truncated JSON by closing open brackets/braces."""
    if not text.startswith("{"):
        return None

    for suffix in ("}", '"}', '"]}', '""]}', "]}", '"]}'):
        try:
            return json.loads(text + suffix)
        except json.JSONDecodeError:
            continue

    last_comma = text.rfind(",")
    if last_comma > 0:
        truncated = text[:last_comma]
        for suffix in ("}", "]}"):
            try:
                return json.loads(truncated + suffix)
            except json.JSONDecodeError:
                continue

    return None

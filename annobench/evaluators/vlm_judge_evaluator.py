"""
VLM Judge evaluator.
Uses a Vision Language Model to judge task outputs for all task types.
"""

import json
import os
import re
import tempfile
from pathlib import Path
from typing import Any

import cv2
import numpy as np

from .base_evaluator import BaseEvaluator, EvaluatorFactory
from ..scoring_rubrics import get_rubric, get_keywords, get_max_score_per_question
from ..models import ModelFactory


def _format_expected_section(expected_answers: Any) -> str:
    """Build the EXPECTED ANSWERS section for VLM prompts."""
    if not expected_answers:
        return ""
    if isinstance(expected_answers, list):
        lines = "\n".join(f"- {a}" for a in expected_answers)
        return f"EXPECTED ANSWERS:\n{lines}"
    return f"EXPECTED ANSWER: {expected_answers}"


def _extract_scores(
    response: dict[str, Any], keywords: list[str], max_score: float,
) -> dict[str, float]:
    """Extract per-keyword raw scores from a parsed VLM response."""
    scores: dict[str, float] = {}
    for kw in keywords:
        scores[kw] = min(_safe_float(response.get(kw, 0.0)), max_score)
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
    - Annotation tasks: sends original/annotated images, scores on rubric dimensions
    - Text tasks (Q&A, etc.): sends prompt + model output, scores on rubric dimensions
    """


# EXPECTED ANNOTATIONS:
# - Types: {expected_types}

    ANNOTATION_PROMPT_TEMPLATE = """
    
    
    You are evaluating chart annotations. You are given two images:
1. IMAGE 1 - The ORIGINAL chart
2. IMAGE 2 - The ANNOTATED chart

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
        self.max_tokens = config.pop("max_tokens", 4096)
        self.model = ModelFactory.create(config)

    def judge_task(
        self,
        task_data: dict[str, Any],
        image_base_dir: str | None = None,
    ) -> dict[str, Any]:
        """Judge a single task from benchmark results.

        Args:
            task_data: Dict with keys task_id, chart_id, task_type, prompt,
                       model_output, annotation_images, expected_answers, etc.
            image_base_dir: Absolute path to the directory containing images
                (task dir). Image paths in annotation_images are relative to this.
        """
        task_type = task_data.get("task_type", "qa")
        annotation_images = (
            task_data.get("annotation_images")
            or task_data.get("metadata", {}).get("annotation_images")
            or {}
        )
        if task_type == "annotation" and annotation_images:
            return self._judge_annotation_task(task_data, annotation_images, image_base_dir)
        return self._judge_text_task(task_data)

    # ------------------------------------------------------------------
    # Annotation judging
    # ------------------------------------------------------------------

    def _judge_annotation_task(
        self,
        task_data: dict,
        annotation_images: dict,
        image_base_dir: str | None,
    ) -> dict[str, Any]:
        task_type = "annotation"
        keywords = get_keywords(task_type)
        max_score = get_max_score_per_question(task_type)

        image_paths: list[str] = []

        original_rel = annotation_images.get("original")
        if not original_rel:
            input_images = annotation_images.get("input_images", {})
            if input_images:
                original_rel = next(iter(input_images.values()))

        for rel_path in (original_rel, annotation_images.get("annotated")):
            if rel_path and image_base_dir:
                abs_path = os.path.join(image_base_dir, rel_path)
                if os.path.exists(abs_path):
                    image_paths.append(abs_path)

        if len(image_paths) < 2:
            return _make_result(
                task_data,
                task_type=task_type,
                scores={kw: 0 for kw in keywords},
                explanation="Could not load annotation images for VLM evaluation.",
                issues=["Missing annotation images"],
            )

        raw_annotations = task_data.get("expected_annotations") or []
        if isinstance(raw_annotations, dict):
            raw_annotations = raw_annotations.get("types", [])
        expected_types = ", ".join(raw_annotations) if raw_annotations else "any"

        prompt = self.ANNOTATION_PROMPT_TEMPLATE.format(
            task_description=task_data.get("prompt", ""),
            expected_types=expected_types,
            scoring_sheet=_build_scoring_sheet(task_type),
            json_format=_build_json_format(task_type),
        )

        resp = self.model.generate_text(prompt, images=image_paths, max_tokens=self.max_tokens)
        response = _parse_json_response(resp.text)
        scores = _extract_scores(response, keywords, max_score)

        return _make_result(
            task_data,
            task_type=task_type,
            scores=scores,
            explanation=response.get("explanation", ""),
            issues=response.get("issues", []),
        )

    # ------------------------------------------------------------------
    # Text-based judging (Q&A, etc.)
    # ------------------------------------------------------------------

    def _judge_text_task(self, task_data: dict) -> dict[str, Any]:
        task_type = task_data.get("task_type", "qa")
        keywords = get_keywords(task_type)
        max_score = get_max_score_per_question(task_type)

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
        scores = _extract_scores(response, keywords, max_score)

        return _make_result(
            task_data,
            task_type=task_type,
            scores=scores,
            explanation=response.get("explanation", ""),
            issues=response.get("issues", []),
        )


# ======================================================================
# Evaluator-factory wrapper (so tasks can specify evaluation_method="vlm_judge")
# ======================================================================


class VLMJudgeEvaluator(BaseEvaluator):
    """Evaluator factory wrapper around :class:`VLMJudge`."""

    def __init__(self, task_config: dict[str, Any]):
        super().__init__(task_config)
        vlm_config = self.evaluation_params.get("vlm_config", {})
        self._judge = VLMJudge(vlm_config)

        raw = task_config.get("expected_annotations", [])
        self.expected_types: list[str] = (
            raw if isinstance(raw, list) else raw.get("types", [])
        )

        prompts = task_config.get("prompts", [])
        fallback_prompt = prompts[0].get("text", "") if prompts else ""
        self.task_description = task_config.get("description", fallback_prompt)

    def evaluate(self, model_output: str, expected_answers: Any) -> dict[str, Any]:
        task_type = self.task_config.get("task_type", "qa")
        if task_type == "annotation":
            return self._evaluate_annotation(model_output, expected_answers)
        return self._evaluate_text(model_output, expected_answers)

    # -- annotation path (image-based) ---------------------------------

    def _evaluate_annotation(
        self, model_output: Any, expected_answers: Any
    ) -> dict[str, Any]:
        task_type = "annotation"
        keywords = get_keywords(task_type)
        max_per_q = get_max_score_per_question(task_type)

        annotated_path, annotated_is_temp = _resolve_image_path(model_output)
        original_path, original_is_temp = _resolve_image_path(expected_answers)
        temp_files: list[str] = []
        if annotated_is_temp and annotated_path:
            temp_files.append(annotated_path)
        if original_is_temp and original_path:
            temp_files.append(original_path)

        try:
            if not annotated_path or not original_path:
                return {
                    "subscores": {kw: 0.0 for kw in keywords},
                    "issues": ["Could not load input or output images for VLM evaluation."],
                    "explanation": "Could not load input or output images for VLM evaluation.",
                    "evaluation_method": "vlm_judge",
                    "metadata": {},
                }

            image_paths: list[str] = []
            for path in (original_path, annotated_path):
                if path and os.path.exists(path):
                    image_paths.append(path)

            expected_types = ", ".join(self.expected_types) if self.expected_types else "any"
            prompt = VLMJudge.ANNOTATION_PROMPT_TEMPLATE.format(
                task_description=self.task_description,
                expected_types=expected_types,
                scoring_sheet=_build_scoring_sheet(task_type),
                json_format=_build_json_format(task_type),
            )

            resp = self._judge.model.generate_text(prompt, images=image_paths, max_tokens=self._judge.max_tokens)
            response = _parse_json_response(resp.text)

            subscores = _extract_scores(response, keywords, max_per_q)

            return {
                "subscores": subscores,
                "issues": response.get("issues", []),
                "explanation": response.get("explanation", ""),
                "evaluation_method": "vlm_judge",
                "metadata": {
                    "vlm_provider": self._judge.model.name,
                    "vlm_model": self._judge.model.name,
                },
            }
        finally:
            for tmp in temp_files:
                try:
                    os.unlink(tmp)
                except OSError:
                    pass

    # -- text path (Q&A, etc.) -----------------------------------------

    def _evaluate_text(
        self, model_output: str, expected_answers: Any
    ) -> dict[str, Any]:
        task_type = self.task_config.get("task_type", "qa")
        keywords = get_keywords(task_type)
        max_per_q = get_max_score_per_question(task_type)

        expected_section = _format_expected_section(expected_answers)

        prompts = self.task_config.get("prompts", [])
        task_prompt = prompts[0].get("text", "") if prompts else self.task_description

        prompt = VLMJudge.TEXT_TASK_PROMPT_TEMPLATE.format(
            task_prompt=task_prompt,
            expected_section=expected_section,
            model_output=model_output,
            scoring_sheet=_build_scoring_sheet(task_type),
            json_format=_build_json_format(task_type),
        )

        resp = self._judge.model.generate_text(prompt, max_tokens=self._judge.max_tokens)
        response = _parse_json_response(resp.text)
        subscores = _extract_scores(response, keywords, max_per_q)

        return {
            "subscores": subscores,
            "issues": response.get("issues", []),
            "explanation": response.get("explanation", ""),
            "evaluation_method": "vlm_judge",
            "metadata": {
                "vlm_provider": self._judge.model.name,
                "vlm_model": self._judge.model.name,
            },
        }


EvaluatorFactory.register_evaluator("vlm_judge", VLMJudgeEvaluator)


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


def _resolve_image_path(content: Any) -> tuple[str | None, bool]:
    """Resolve an image path from various content types.

    Returns (path, is_temp) so callers can clean up temp files.
    """
    if isinstance(content, str) and Path(content).exists():
        return content, False
    if isinstance(content, np.ndarray):
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as f:
            cv2.imwrite(f.name, content)
            return f.name, True
    if isinstance(content, dict):
        return content.get("path") or content.get("image_path"), False
    return None, False


def _safe_float(val: Any) -> float:
    try:
        return float(val)
    except (TypeError, ValueError):
        return 0.0


def _parse_json_response(response_text: str) -> dict[str, Any]:
    json_str = _extract_json_string(response_text)
    if json_str is None:
        return {
            "issues": ["Could not parse VLM response"],
            "explanation": response_text[:500],
        }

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

    return {
        "issues": ["Invalid JSON in VLM response"],
        "explanation": response_text[:500],
    }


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

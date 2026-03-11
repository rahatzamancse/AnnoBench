"""
VLM Judge evaluator.
Uses a Vision Language Model to judge task outputs for all task types.
Supports batch processing via provider batch APIs.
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
from .diff_processor import DiffProcessor
from ..scoring_rubrics import get_rubric, get_keywords, get_max_score_per_question
from ..models import BatchRequest, BatchResultItem, ModelFactory


def _build_scoring_sheet(task_type: str) -> str:
    """Build the scoring sheet section of the prompt from the rubric."""
    rubric = get_rubric(task_type)
    max_score = get_max_score_per_question(task_type)
    lines = []
    for i, q in enumerate(rubric, 1):
        lines.append(f'{i}. {q["keyword"]}: {q["question"]} (0 to {max_score})')
    return "\n".join(lines)


def _build_json_format(task_type: str) -> str:
    """Build the expected JSON format string from the rubric."""
    rubric = get_rubric(task_type)
    max_score = get_max_score_per_question(task_type)
    fields = ", ".join(
        f'"{q["keyword"]}": <int 0-{max_score}>' for q in rubric
    )
    return f'{{{{{fields}, "issues": ["<issue 1>", ...], "explanation": "<brief assessment>"}}}}'


class VLMJudge:
    """Standalone VLM judge that scores benchmark task results via batch API.

    Works for all task types:
    - Annotation tasks: sends original/annotated/diff images, scores on rubric dimensions
    - Text tasks (Q&A, etc.): sends prompt + model output, scores on rubric dimensions
    """

    ANNOTATION_PROMPT_TEMPLATE = """You are evaluating chart annotations. You are given three images:
1. IMAGE 1 - The ORIGINAL chart
2. IMAGE 2 - The ANNOTATED chart
3. IMAGE 3 - A DIFF image showing only what was changed

TASK DESCRIPTION: {task_description}

You must be a ruthless evaluator. You should provide very good score for the annotations that are very good and score very low for the annotations that are very bad. Evaluate the annotations on the following scoring sheet:
{scoring_sheet}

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
        self.model = ModelFactory.create(config)

    def build_batch_requests(
        self,
        all_task_data: list[dict[str, Any]],
        run_dir: str | None = None,
    ) -> list[BatchRequest]:
        """Build batch requests for all tasks to judge."""
        requests: list[BatchRequest] = []

        for task_data in all_task_data:
            task_type = task_data.get("task_type", "qa")
            chart_id = task_data.get("chart_id", "")
            task_id = task_data.get("task_id", "")
            custom_id = f"{chart_id}/{task_id}"

            annotation_images = (
                task_data.get("annotation_images")
                or task_data.get("metadata", {}).get("annotation_images")
                or {}
            )

            if task_type == "annotation" and annotation_images:
                req = self._build_annotation_request(
                    custom_id, task_data, annotation_images, run_dir,
                )
            else:
                req = self._build_text_request(custom_id, task_data)

            if req:
                requests.append(req)

        return requests

    def submit_batch(self, requests: list[BatchRequest]) -> str:
        return self.model.submit_batch(requests)

    def get_batch_status(self, batch_id: str):
        return self.model.get_batch_status(batch_id)

    def get_batch_results(self, batch_id: str) -> list[BatchResultItem]:
        return self.model.get_batch_results(batch_id)

    def process_batch_results(
        self,
        all_task_data: list[dict[str, Any]],
        batch_results: list[BatchResultItem],
    ) -> list[dict[str, Any]]:
        """Process batch results and build judge result dicts."""
        task_map: dict[str, dict[str, Any]] = {}
        for td in all_task_data:
            key = f"{td.get('chart_id', '')}/{td.get('task_id', '')}"
            task_map[key] = td

        results: list[dict[str, Any]] = []
        for item in batch_results:
            task_data = task_map.get(item.custom_id, {})
            task_type = task_data.get("task_type", "qa")

            if item.error or not item.response:
                keywords = get_keywords(task_type)
                max_s = get_max_score_per_question(task_type) * len(keywords)
                results.append(_make_result(
                    task_data,
                    task_type=task_type,
                    scores={kw: 0 for kw in keywords},
                    weighted_score=0.0,
                    max_score=max_s,
                    explanation=f"VLM judge error: {item.error}",
                    issues=[item.error or "Unknown error"],
                ))
                continue

            response = _parse_json_response(item.response.text)
            keywords = get_keywords(task_type)
            max_score = get_max_score_per_question(task_type)

            scores: dict[str, float] = {}
            for kw in keywords:
                scores[kw] = min(_safe_float(response.get(kw, 0.0)), max_score)

            total = sum(scores.values())
            total_possible = max_score * len(keywords)
            weighted = total / total_possible if total_possible > 0 else 0.0

            results.append(_make_result(
                task_data,
                task_type=task_type,
                scores=scores,
                weighted_score=weighted,
                max_score=total_possible,
                explanation=response.get("explanation", ""),
                issues=response.get("issues", []),
            ))

        return results

    # -- private helpers for building requests --------------------------------

    def _build_annotation_request(
        self,
        custom_id: str,
        task_data: dict[str, Any],
        annotation_images: dict[str, str],
        run_dir: str | None,
    ) -> BatchRequest | None:
        task_type = "annotation"

        image_paths: list[str] = []
        for key in ("original", "annotated", "diff"):
            rel_path = annotation_images.get(key)
            if rel_path and run_dir:
                abs_path = os.path.join(run_dir, rel_path)
                if os.path.exists(abs_path):
                    image_paths.append(abs_path)

        if len(image_paths) < 2:
            return None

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

        return BatchRequest(
            custom_id=custom_id,
            prompt=prompt,
            images=image_paths,
        )

    def _build_text_request(
        self,
        custom_id: str,
        task_data: dict[str, Any],
    ) -> BatchRequest:
        task_type = task_data.get("task_type", "qa")

        expected_answers = task_data.get("expected_answers")
        expected_section = ""
        if expected_answers:
            if isinstance(expected_answers, list):
                lines = "\n".join(f"- {a}" for a in expected_answers)
                expected_section = f"EXPECTED ANSWERS:\n{lines}"
            else:
                expected_section = f"EXPECTED ANSWER: {expected_answers}"

        prompt = self.TEXT_TASK_PROMPT_TEMPLATE.format(
            task_prompt=task_data.get("prompt", ""),
            expected_section=expected_section,
            model_output=task_data.get("model_output", ""),
            scoring_sheet=_build_scoring_sheet(task_type),
            json_format=_build_json_format(task_type),
        )

        return BatchRequest(custom_id=custom_id, prompt=prompt)


# ======================================================================
# Evaluator-factory wrapper (so tasks can specify evaluation_method="vlm_judge")
# ======================================================================


class VLMJudgeEvaluator(BaseEvaluator):
    """Evaluator factory wrapper around :class:`VLMJudge`."""

    def __init__(self, task_config: dict[str, Any]):
        super().__init__(task_config)
        vlm_config = self.evaluation_params.get("vlm_config", {})
        self._judge = VLMJudge(vlm_config)
        self.allow_partial = self.evaluation_params.get("partial_credit", True)
        self.diff_processor = DiffProcessor(self.evaluation_params)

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

    def _evaluate_annotation(
        self, model_output: Any, expected_answers: Any
    ) -> dict[str, Any]:
        task_type = "annotation"
        keywords = get_keywords(task_type)
        max_per_q = get_max_score_per_question(task_type)

        annotated_path = _resolve_image_path(model_output)
        original_path = _resolve_image_path(expected_answers)

        if not annotated_path or not original_path:
            return self.format_result(
                correct=False,
                score=0,
                explanation="Could not load input or output images for VLM evaluation.",
            )

        diff_path = None
        try:
            diff_result = self.diff_processor.pixel_diff(original_path, annotated_path)
            if diff_result.diff_image is not None:
                with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as f:
                    cv2.imwrite(f.name, diff_result.diff_image)
                    diff_path = f.name
        except Exception:
            pass

        image_paths: list[str] = []
        for path in (original_path, annotated_path, diff_path):
            if path and os.path.exists(path):
                image_paths.append(path)

        expected_types = ", ".join(self.expected_types) if self.expected_types else "any"
        prompt = VLMJudge.ANNOTATION_PROMPT_TEMPLATE.format(
            task_description=self.task_description,
            expected_types=expected_types,
            scoring_sheet=_build_scoring_sheet(task_type),
            json_format=_build_json_format(task_type),
        )

        batch_req = BatchRequest(
            custom_id="evaluator_single",
            prompt=prompt,
            images=image_paths,
        )
        batch_id = self._judge.model.submit_batch([batch_req])

        import time
        for _ in range(720):
            status = self._judge.model.get_batch_status(batch_id)
            if status.status in ("completed", "failed", "expired"):
                break
            time.sleep(5)

        results = self._judge.model.get_batch_results(batch_id)
        resp_text = results[0].response.text if results and results[0].response else ""
        response = _parse_json_response(resp_text)

        if diff_path and os.path.exists(diff_path):
            os.unlink(diff_path)

        subscores: dict[str, float] = {}
        for kw in keywords:
            subscores[kw] = min(_safe_float(response.get(kw, 0.0)), max_per_q)

        total = sum(subscores.values())
        total_possible = max_per_q * len(keywords)
        normalized = total / total_possible if total_possible > 0 else 0.0

        threshold = self.evaluation_params.get("pass_threshold", 0.6)
        correct = normalized >= threshold
        partial_credit = normalized if self.allow_partial else (1.0 if correct else 0.0)

        return {
            "correct": correct,
            "score": normalized * self.max_points,
            "max_score": self.max_points,
            "partial_credit": partial_credit,
            "subscores": subscores,
            "issues": response.get("issues", []),
            "explanation": response.get("explanation", ""),
            "evaluation_method": "vlm_judge",
            "metadata": {
                "vlm_provider": self._judge.model.name,
                "vlm_model": self._judge.model.name,
            },
        }

    def _evaluate_text(
        self, model_output: str, expected_answers: Any
    ) -> dict[str, Any]:
        task_type = self.task_config.get("task_type", "qa")
        keywords = get_keywords(task_type)
        max_per_q = get_max_score_per_question(task_type)

        expected_section = ""
        if expected_answers:
            if isinstance(expected_answers, list):
                lines = "\n".join(f"- {a}" for a in expected_answers)
                expected_section = f"EXPECTED ANSWERS:\n{lines}"
            else:
                expected_section = f"EXPECTED ANSWER: {expected_answers}"

        prompts = self.task_config.get("prompts", [])
        task_prompt = prompts[0].get("text", "") if prompts else self.task_description

        prompt = VLMJudge.TEXT_TASK_PROMPT_TEMPLATE.format(
            task_prompt=task_prompt,
            expected_section=expected_section,
            model_output=model_output,
            scoring_sheet=_build_scoring_sheet(task_type),
            json_format=_build_json_format(task_type),
        )

        batch_req = BatchRequest(custom_id="evaluator_single", prompt=prompt)
        batch_id = self._judge.model.submit_batch([batch_req])

        import time
        for _ in range(720):
            status = self._judge.model.get_batch_status(batch_id)
            if status.status in ("completed", "failed", "expired"):
                break
            time.sleep(5)

        results = self._judge.model.get_batch_results(batch_id)
        resp_text = results[0].response.text if results and results[0].response else ""
        response = _parse_json_response(resp_text)

        subscores: dict[str, float] = {}
        for kw in keywords:
            subscores[kw] = min(_safe_float(response.get(kw, 0.0)), max_per_q)

        total = sum(subscores.values())
        total_possible = max_per_q * len(keywords)
        normalized = total / total_possible if total_possible > 0 else 0.0

        threshold = self.evaluation_params.get("pass_threshold", 0.6)
        correct = normalized >= threshold
        partial_credit = normalized if self.allow_partial else (1.0 if correct else 0.0)

        return {
            "correct": correct,
            "score": normalized * self.max_points,
            "max_score": self.max_points,
            "partial_credit": partial_credit,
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
    weighted_score: float,
    max_score: float,
    explanation: str,
    issues: list[str],
) -> dict[str, Any]:
    return {
        "task_id": task_data.get("task_id", ""),
        "chart_id": task_data.get("chart_id", ""),
        "task_type": task_type,
        "scores": scores,
        "weighted_score": weighted_score,
        "max_score": max_score,
        "explanation": explanation,
        "issues": issues,
    }


def _resolve_image_path(content: Any) -> str | None:
    if isinstance(content, str) and Path(content).exists():
        return content
    if isinstance(content, np.ndarray):
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as f:
            cv2.imwrite(f.name, content)
            return f.name
    if isinstance(content, dict):
        return content.get("path") or content.get("image_path")
    return None


def _safe_float(val: Any) -> float:
    try:
        return float(val)
    except (TypeError, ValueError):
        return 0.0


def _parse_json_response(response_text: str) -> dict[str, Any]:
    json_match = re.search(r"```json\s*(.*?)\s*```", response_text, re.DOTALL)
    if json_match:
        json_str = json_match.group(1)
    else:
        json_match = re.search(r"\{.*\}", response_text, re.DOTALL)
        if json_match:
            json_str = json_match.group(0)
        else:
            return {
                "issues": ["Could not parse VLM response"],
                "explanation": response_text[:500],
            }
    try:
        return json.loads(json_str)
    except json.JSONDecodeError:
        return {
            "issues": ["Invalid JSON in VLM response"],
            "explanation": response_text[:500],
        }

"""
VLM Judge annotation evaluator.
Uses a Vision Language Model to evaluate annotation quality.
"""

import base64
import json
import os
import re
import tempfile
from pathlib import Path
from typing import Any, Dict, List, Optional

import cv2
import numpy as np

from ..base_evaluator import BaseEvaluator, EvaluatorFactory
from .diff_processor import DiffProcessor


class VLMJudgeAnnotationEvaluator(BaseEvaluator):
    """
    Evaluator that uses a Vision LLM to judge annotation quality.

    Sends three images to the VLM: original, annotated, and diff.
    The VLM evaluates based on presence, accuracy, relevance, clarity, and preservation.
    """

    DEFAULT_PROMPT_TEMPLATE = """You are evaluating chart annotations. You are given three images:
1. IMAGE 1 - The ORIGINAL chart (before annotations)
2. IMAGE 2 - The ANNOTATED chart (after LLM added annotations)
3. IMAGE 3 - A DIFF image showing only what was added (annotations isolated)

TASK DESCRIPTION: {task_description}

EXPECTED ANNOTATIONS:
- Types: {expected_types}

Evaluate the annotations on these 5 dimensions (score each 0.0 to 1.0):

1. PRESENCE: Are the required annotation types present?
   - Check if the expected annotation types (arrows, text, enclosures, etc.) are visible

2. ACCURACY: Do annotations point to the correct data?
   - Check if arrows/lines point to the intended data points
   - Verify text labels reference correct values
   - Ensure enclosures highlight the right regions

3. RELEVANCE: Are annotations meaningful for the task?
   - Do the annotations help explain what the task asked for?
   - Is the text content appropriate and informative?

4. CLARITY: Are annotations clear and non-overlapping?
   - Can all annotations be easily read/understood?
   - Do annotations avoid overlapping with important chart elements?
   - Is the visual design clean?

5. PRESERVATION: Was the original chart preserved?
   - Is the underlying chart data still visible and intact?
   - Were any unwanted modifications made to the original chart?

Respond with a JSON object in this exact format:
```json
{{
    "presence": <float 0-1>,
    "accuracy": <float 0-1>,
    "relevance": <float 0-1>,
    "clarity": <float 0-1>,
    "preservation": <float 0-1>,
    "annotations_found": [
        {{"type": "<type>", "description": "<brief description>"}},
        ...
    ],
    "issues": ["<issue 1>", "<issue 2>", ...],
    "explanation": "<brief overall assessment>"
}}
```

Be objective and precise in your scoring."""

    DEFAULT_WEIGHTS = {
        "presence": 0.25,
        "accuracy": 0.30,
        "relevance": 0.20,
        "clarity": 0.15,
        "preservation": 0.10,
    }

    def __init__(self, task_config: Dict[str, Any]):
        super().__init__(task_config)

        self.vlm_config = self.evaluation_params.get("vlm_config", {})
        self.vlm_provider = self.vlm_config.get("provider", "openai")
        self.vlm_model = self.vlm_config.get("model", "gpt-5.2")
        self.vlm_temperature = self.vlm_config.get("temperature", 0.1)
        self.vlm_max_tokens = self.vlm_config.get("max_tokens", 2048)

        self.prompt_template = self.evaluation_params.get(
            "prompt_template", self.DEFAULT_PROMPT_TEMPLATE
        )

        self.weights = self.evaluation_params.get("weights", self.DEFAULT_WEIGHTS)
        self.allow_partial = self.evaluation_params.get("partial_credit", True)

        self.diff_processor = DiffProcessor(self.evaluation_params)

        # expected_annotations is now a flat list of type strings, e.g. ["text", "arrow"]
        raw = task_config.get("expected_annotations", [])
        self.expected_types: List[str] = raw if isinstance(raw, list) else raw.get("types", [])

        prompts = task_config.get("prompts", [])
        fallback_prompt = prompts[0].get("text", "") if prompts else ""
        self.task_description = task_config.get("description", fallback_prompt)

    def evaluate(self, model_output: str, expected_answers: Any) -> Dict[str, Any]:
        """
        Evaluate model output using VLM as judge.

        Args:
            model_output: Path to annotated image
            expected_answers: Original chart input (image path)
        """
        annotated_path = self._get_image_path(model_output)
        original_path = self._get_image_path(expected_answers)

        if not annotated_path or not original_path:
            return self.format_result(
                correct=False,
                score=0,
                explanation="Could not load input or output images for VLM evaluation.",
            )

        # Compute diff
        diff_path = None
        try:
            diff_result = self.diff_processor.pixel_diff(original_path, annotated_path)
            if diff_result.diff_image is not None:
                with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as f:
                    cv2.imwrite(f.name, diff_result.diff_image)
                    diff_path = f.name
        except Exception as e:
            print(f"Error computing diff: {e}")

        try:
            vlm_response = self._call_vlm(original_path, annotated_path, diff_path)
        finally:
            if diff_path and os.path.exists(diff_path):
                os.unlink(diff_path)

        subscores = vlm_response.get("subscores", {})
        if not subscores:
            subscores = {k: 0.0 for k in self.weights}

        final_score = sum(
            subscores.get(key, 0) * self.weights.get(key, 0.2)
            for key in self.weights
        )

        threshold = self.evaluation_params.get("pass_threshold", 0.6)
        correct = final_score >= threshold
        partial_credit = final_score if self.allow_partial else (1.0 if correct else 0.0)

        explanation = vlm_response.get("explanation", "")
        issues = vlm_response.get("issues", [])
        annotations_found = vlm_response.get("annotations_found", [])

        return {
            "correct": correct,
            "score": final_score * self.max_points,
            "max_score": self.max_points,
            "partial_credit": partial_credit,
            "subscores": subscores,
            "annotations_found": annotations_found,
            "issues": issues,
            "explanation": explanation,
            "evaluation_method": "annotation_vlm_judge",
            "metadata": {
                "vlm_provider": self.vlm_provider,
                "vlm_model": self.vlm_model,
            },
        }

    def _get_image_path(self, content: Any) -> Optional[str]:
        """Get image path from content (must be a valid file path)."""
        if isinstance(content, str):
            if Path(content).exists():
                return content
        elif isinstance(content, np.ndarray):
            with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as f:
                cv2.imwrite(f.name, content)
                return f.name
        elif isinstance(content, dict):
            return content.get("path") or content.get("image_path")
        return None

    def _call_vlm(
        self,
        original_path: str,
        annotated_path: str,
        diff_path: Optional[str],
    ) -> Dict[str, Any]:
        prompt = self._build_prompt()

        images = []
        for path in [original_path, annotated_path, diff_path]:
            if path and os.path.exists(path):
                images.append(self._encode_image(path))

        if self.vlm_provider == "openai":
            return self._call_openai_vlm(prompt, images)
        raise ValueError(f"Unsupported VLM provider: {self.vlm_provider}")

    def _build_prompt(self) -> str:
        expected_types = ", ".join(self.expected_types) if self.expected_types else "any"
        return self.prompt_template.format(
            task_description=self.task_description,
            expected_types=expected_types,
        )

    def _encode_image(self, path: str) -> str:
        with open(path, "rb") as f:
            return base64.b64encode(f.read()).decode("utf-8")

    def _call_openai_vlm(self, prompt: str, images: List[str]) -> Dict[str, Any]:
        try:
            from openai import OpenAI
        except ImportError:
            raise ImportError("openai package required for VLM Judge evaluator")

        client = OpenAI()

        content: list[dict[str, Any]] = [{"type": "text", "text": prompt}]
        for img_b64 in images:
            content.append({
                "type": "image_url",
                "image_url": {
                    "url": f"data:image/png;base64,{img_b64}",
                    "detail": "high",
                },
            })

        response = client.chat.completions.create(
            model=self.vlm_model,
            messages=[{"role": "user", "content": content}],
            temperature=self.vlm_temperature,
            max_tokens=self.vlm_max_tokens,
        )

        response_text = response.choices[0].message.content
        return self._parse_json_response(response_text)

    def _parse_json_response(self, response_text: str) -> Dict[str, Any]:
        json_match = re.search(r'```json\s*(.*?)\s*```', response_text, re.DOTALL)
        if json_match:
            json_str = json_match.group(1)
        else:
            json_match = re.search(r'\{.*\}', response_text, re.DOTALL)
            if json_match:
                json_str = json_match.group(0)
            else:
                return {
                    "subscores": {},
                    "annotations_found": [],
                    "issues": ["Could not parse VLM response"],
                    "explanation": response_text[:500],
                }

        try:
            data = json.loads(json_str)
            subscores = {}
            for key in ["presence", "accuracy", "relevance", "clarity", "preservation"]:
                if key in data:
                    subscores[key] = float(data[key])
            return {
                "subscores": subscores,
                "annotations_found": data.get("annotations_found", []),
                "issues": data.get("issues", []),
                "explanation": data.get("explanation", ""),
            }
        except json.JSONDecodeError:
            return {
                "subscores": {},
                "annotations_found": [],
                "issues": ["Invalid JSON in VLM response"],
                "explanation": response_text[:500],
            }


EvaluatorFactory.register_evaluator("annotation_vlm_judge", VLMJudgeAnnotationEvaluator)

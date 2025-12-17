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

from ..base_evaluator import EvaluatorFactory
from .base_annotation_evaluator import (
    Annotation,
    AnnotationType,
    BaseAnnotationEvaluator,
)
from .diff_processor import DiffProcessor


class VLMJudgeAnnotationEvaluator(BaseAnnotationEvaluator):
    """
    Evaluator that uses a Vision LLM to judge annotation quality.
    
    Sends three images to the VLM: original, annotated, and diff.
    The VLM evaluates based on presence, accuracy, relevance, clarity, and preservation.
    """
    
    # Default evaluation prompt template
    DEFAULT_PROMPT_TEMPLATE = """You are evaluating chart annotations. You are given three images:
1. IMAGE 1 - The ORIGINAL chart (before annotations)
2. IMAGE 2 - The ANNOTATED chart (after LLM added annotations)
3. IMAGE 3 - A DIFF image showing only what was added (annotations isolated)

TASK DESCRIPTION: {task_description}

EXPECTED ANNOTATIONS:
- Types: {expected_types}
- Count: {expected_count}
- Regions: {expected_regions}

Evaluate the annotations on these 5 dimensions (score each 0.0 to 1.0):

1. PRESENCE: Are the required annotation types present?
   - Check if the expected annotation types (arrows, text, enclosures, etc.) are visible
   - Verify the count matches expectations where specified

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
    
    def __init__(self, task_config: Dict[str, Any]):
        """
        Initialize VLM Judge evaluator.
        
        Args:
            task_config: Task configuration including:
                - vlm_config: Configuration for the vision LLM
                - prompt_template: Optional custom prompt template
        """
        super().__init__(task_config)
        
        # VLM configuration
        self.vlm_config = self.evaluation_params.get("vlm_config", {})
        self.vlm_provider = self.vlm_config.get("provider", "openai")
        self.vlm_model = self.vlm_config.get("model", "gpt-4o")
        self.vlm_temperature = self.vlm_config.get("temperature", 0.1)
        self.vlm_max_tokens = self.vlm_config.get("max_tokens", 2048)
        
        # Prompt template
        self.prompt_template = self.evaluation_params.get(
            "prompt_template", self.DEFAULT_PROMPT_TEMPLATE
        )
        
        # Diff processor
        self.diff_processor = DiffProcessor(self.evaluation_params)
        
        # Task description
        self.task_description = task_config.get("description", task_config.get("prompt", ""))
    
    def extract_annotations(self, model_output: Any, original_input: Any) -> List[Annotation]:
        """
        Extract annotations by calling VLM to analyze the images.
        
        Args:
            model_output: Path to annotated image or image data
            original_input: Path to original image or image data
            
        Returns:
            List of detected Annotation objects (parsed from VLM response)
        """
        # Get image paths
        annotated_path = self._get_image_path(model_output)
        original_path = self._get_image_path(original_input)
        
        if not annotated_path or not original_path:
            return []
        
        # Compute diff image
        try:
            diff_result = self.diff_processor.pixel_diff(original_path, annotated_path)
        except Exception as e:
            print(f"Error computing diff: {e}")
            return []
        
        # Save diff image temporarily if needed
        diff_path = None
        if diff_result.diff_image is not None:
            with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as f:
                cv2.imwrite(f.name, diff_result.diff_image)
                diff_path = f.name
        
        try:
            # Call VLM to evaluate
            vlm_response = self._call_vlm(original_path, annotated_path, diff_path)
            
            # Parse VLM response
            annotations = self._parse_vlm_response(vlm_response)
            
            # Store VLM subscores for later use
            self._vlm_subscores = vlm_response.get("subscores", {})
            self._vlm_explanation = vlm_response.get("explanation", "")
            self._vlm_issues = vlm_response.get("issues", [])
            
            return annotations
            
        finally:
            # Clean up temp diff file
            if diff_path and os.path.exists(diff_path):
                os.unlink(diff_path)
    
    def evaluate(self, model_output: str, expected_answers: Any) -> Dict[str, Any]:
        """
        Evaluate model output using VLM as judge.
        
        Args:
            model_output: Path to annotated image
            expected_answers: Original chart input (image path)
            
        Returns:
            Evaluation result dictionary
        """
        # Reset VLM-specific attributes
        self._vlm_subscores = {}
        self._vlm_explanation = ""
        self._vlm_issues = []
        
        # Extract annotations (this calls VLM)
        annotations = self.extract_annotations(model_output, expected_answers)
        
        # Use VLM subscores if available, otherwise fall back to base calculation
        if self._vlm_subscores:
            subscores = self._vlm_subscores
        else:
            subscores = {
                "presence": self._calculate_presence_score(annotations),
                "accuracy": self._calculate_accuracy_score(annotations),
                "relevance": self._calculate_relevance_score(annotations),
                "clarity": self._calculate_clarity_score(annotations),
                "preservation": 1.0,
            }
        
        # Calculate weighted final score
        final_score = sum(
            subscores.get(key, 0) * self.weights.get(key, 0.2)
            for key in self.weights
        )
        
        # Determine correctness
        threshold = self.evaluation_params.get("pass_threshold", 0.6)
        correct = final_score >= threshold
        
        # Calculate partial credit
        partial_credit = final_score if self.allow_partial else (1.0 if correct else 0.0)
        
        # Generate explanation
        missing = self._get_missing_annotations(annotations)
        if self._vlm_issues:
            missing.extend(self._vlm_issues)
        
        explanation = self._vlm_explanation if self._vlm_explanation else \
            self._generate_explanation(subscores, annotations, missing)
        
        return {
            "correct": correct,
            "score": final_score * self.max_points,
            "max_score": self.max_points,
            "partial_credit": partial_credit,
            "subscores": subscores,
            "annotations_found": [a.to_dict() for a in annotations],
            "annotations_missing": missing,
            "explanation": explanation,
            "evaluation_method": "annotation_vlm_judge",
            "metadata": {
                "vlm_provider": self.vlm_provider,
                "vlm_model": self.vlm_model,
            }
        }
    
    def _get_image_path(self, content: Any) -> Optional[str]:
        """Get image path from content."""
        if isinstance(content, str):
            if Path(content).exists():
                return content
            # Could be base64 - save to temp file
            if content.startswith("data:image") or len(content) > 1000:
                try:
                    # Try to decode as base64
                    if content.startswith("data:image"):
                        content = content.split(",")[1]
                    img_data = base64.b64decode(content)
                    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as f:
                        f.write(img_data)
                        return f.name
                except Exception:
                    pass
        elif isinstance(content, np.ndarray):
            # Save array to temp file
            with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as f:
                cv2.imwrite(f.name, content)
                return f.name
        elif isinstance(content, dict):
            # Could be a dict with path
            return content.get("path") or content.get("image_path")
        
        return None
    
    def _call_vlm(
        self, 
        original_path: str, 
        annotated_path: str, 
        diff_path: Optional[str]
    ) -> Dict[str, Any]:
        """
        Call VLM to evaluate annotations.
        
        Args:
            original_path: Path to original image
            annotated_path: Path to annotated image
            diff_path: Path to diff image
            
        Returns:
            Parsed VLM response with subscores
        """
        # Build prompt
        prompt = self._build_prompt()
        
        # Load and encode images
        images = []
        
        for path in [original_path, annotated_path, diff_path]:
            if path and os.path.exists(path):
                images.append(self._encode_image(path))
        
        # Call appropriate VLM provider
        if self.vlm_provider == "openai":
            response = self._call_openai_vlm(prompt, images)
        else:
            raise ValueError(f"Unsupported VLM provider: {self.vlm_provider}")
        
        return response
    
    def _build_prompt(self) -> str:
        """Build the evaluation prompt."""
        # Format expected annotations
        expected_types = ", ".join(
            t.value for t in self.expected_annotations.types
        ) if self.expected_annotations.types else "any"
        
        expected_count = json.dumps(self.expected_annotations.count) \
            if self.expected_annotations.count else "not specified"
        
        expected_regions = "specified in task" \
            if self.expected_annotations.regions else "not specified"
        
        return self.prompt_template.format(
            task_description=self.task_description,
            expected_types=expected_types,
            expected_count=expected_count,
            expected_regions=expected_regions,
        )
    
    def _encode_image(self, path: str) -> str:
        """Encode image as base64."""
        with open(path, "rb") as f:
            return base64.b64encode(f.read()).decode("utf-8")
    
    def _call_openai_vlm(self, prompt: str, images: List[str]) -> Dict[str, Any]:
        """Call OpenAI Vision API."""
        try:
            from openai import OpenAI
        except ImportError:
            raise ImportError("openai package required for VLM Judge evaluator")
        
        client = OpenAI()
        
        # Build messages with images
        content = [{"type": "text", "text": prompt}]
        
        for i, img_b64 in enumerate(images):
            content.append({
                "type": "image_url",
                "image_url": {
                    "url": f"data:image/png;base64,{img_b64}",
                    "detail": "high"
                }
            })
        
        response = client.chat.completions.create(
            model=self.vlm_model,
            messages=[{"role": "user", "content": content}],
            temperature=self.vlm_temperature,
            max_tokens=self.vlm_max_tokens,
        )
        
        # Parse response
        response_text = response.choices[0].message.content
        return self._parse_json_response(response_text)
    
    def _parse_json_response(self, response_text: str) -> Dict[str, Any]:
        """Parse JSON from VLM response."""
        # Try to extract JSON from response
        json_match = re.search(r'```json\s*(.*?)\s*```', response_text, re.DOTALL)
        if json_match:
            json_str = json_match.group(1)
        else:
            # Try to find JSON object directly
            json_match = re.search(r'\{.*\}', response_text, re.DOTALL)
            if json_match:
                json_str = json_match.group(0)
            else:
                # Return empty response
                return {
                    "subscores": {},
                    "annotations_found": [],
                    "issues": ["Could not parse VLM response"],
                    "explanation": response_text[:500],
                }
        
        try:
            data = json.loads(json_str)
            
            # Extract subscores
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
    
    def _parse_vlm_response(self, response: Dict[str, Any]) -> List[Annotation]:
        """Parse VLM response into Annotation objects."""
        annotations = []
        
        for ann_data in response.get("annotations_found", []):
            # Map string type to AnnotationType
            type_str = ann_data.get("type", "text").lower()
            try:
                ann_type = AnnotationType(type_str)
            except ValueError:
                # Try to map common variations
                type_map = {
                    "label": AnnotationType.TEXT,
                    "textlabel": AnnotationType.TEXT,
                    "arrowhead": AnnotationType.ARROW,
                    "pointer": AnnotationType.ARROW,
                    "box": AnnotationType.ENCLOSURE,
                    "rectangle": AnnotationType.ENCLOSURE,
                    "circle": AnnotationType.ENCLOSURE,
                    "line": AnnotationType.REFERENCE_LINE,
                }
                ann_type = type_map.get(type_str, AnnotationType.TEXT)
            
            annotations.append(Annotation(
                type=ann_type,
                text_content=ann_data.get("description"),
                properties={"source": "vlm_detection"},
            ))
        
        return annotations


# Register this evaluator
EvaluatorFactory.register_evaluator("annotation_vlm_judge", VLMJudgeAnnotationEvaluator)


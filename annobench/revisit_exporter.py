"""
Revisit Study Exporter

Generates a Revisit (revisit.dev) user study ZIP from a benchmark run,
containing parameterized HTML stimuli and a config.json with baseComponents.
"""

import io
import json
import re
import zipfile
from datetime import datetime
from pathlib import Path
from dataclasses import dataclass
from typing import Any, Dict, List, Optional

from annobench.result_manager import BenchmarkRun, TaskResult


@dataclass
class RevisitStudyMetadata:
    """User-provided metadata for a Revisit study export."""
    study_name: str
    title: Optional[str] = None
    authors: Optional[List[str]] = None
    description: Optional[str] = None
    organizations: Optional[List[str]] = None
    contact_email: Optional[str] = None

# HTML and markdown templates live alongside this module
_TEMPLATES_DIR = Path(__file__).parent / "revisit_templates"

_MARKDOWN_TRIALS = ("intro.md", "task-description.md", "conclusion.md")

_TEMPLATE_EXTENSIONS = (".md", ".html")


def _template_env(study_name: str, metadata: RevisitStudyMetadata) -> Dict[str, str]:
    """Build environment for {{var_name}} substitution in templates."""
    return {
        "study_name": study_name,
        "title": metadata.title or "",
        "description": metadata.description or "",
        "contact_email": metadata.contact_email or "",
    }


def _preprocess_template(content: str, env: Dict[str, str]) -> str:
    """Replace {{var_name}} in content with env[var_name]. Unknown vars left unchanged."""
    def repl(match: re.Match) -> str:
        key = match.group(1)
        return str(env[key]) if key in env else match.group(0)
    return re.sub(r"\{\{(\w+)\}\}", repl, content)


# =============================================================================
# Helper Functions
# =============================================================================

def _get_task_images(
    run_dir: Path,
    task_result: TaskResult,
) -> Dict[str, Optional[Path]]:
    """Extract input/output image paths from a task result's processing steps.

    Returns dict with 'input' and 'output' keys mapping to resolved file paths
    (or None if not found). Only looks in the run directory.
    """
    images: Dict[str, Optional[Path]] = {"input": None, "output": None}
    processing_steps = task_result.metadata.get("processing_steps", [])

    for step in processing_steps:
        step_name = step.get("name") if isinstance(step, dict) else getattr(step, "name", None)
        if step_name != "image_loading":
            continue
        step_images = step.get("images", {}) if isinstance(step, dict) else getattr(step, "images", {})

        original_path = step_images.get("original")
        if original_path:
            full = run_dir / original_path
            if full.exists():
                images["input"] = full

        annotated_path = step_images.get("annotated")
        if annotated_path:
            full = run_dir / annotated_path
            if full.exists():
                images["output"] = full
        break

    return images


def _build_revisit_config(
    study_name: str,
    run: BenchmarkRun,
    task_components: List[Dict[str, Any]],
    metadata: RevisitStudyMetadata,
) -> Dict[str, Any]:
    """Build the Revisit config.json structure."""
    model_name = run.model_info.get("model_name", "unknown")
    run_date = run.timestamp[:10] if run.timestamp else datetime.now().strftime("%Y-%m-%d")
    title = metadata.title or f"LLM Chart Benchmark Evaluation: {model_name}"
    authors = metadata.authors or ["LLMChartBench"]
    description = metadata.description or f"Human evaluation of LLM chart benchmark results for {model_name}"
    organizations = metadata.organizations or ["University of Utah"]
    contact_email = metadata.contact_email or "rahat.zaman@utah.edu"

    base_components = {
        "image-output-base": {
            "type": "website",
            "path": f"{study_name}/assets/image-output-stimulus.html",
            "instruction": "",
            "instructionLocation": "sidebar",
            "nextButtonLocation": "sidebar",
            "sidebarWidth": 600,
            "response": [
                {
                    "id": "ratings",
                    "prompt": "Rate the Annotation Quality based on each of the following categories.",
                    # "secondaryText": 'Please click on the "Help" button on the top-right to see what each row means.',
                    "location": "sidebar",
                    "type": "matrix-radio",
                    "answerOptions": ["Very Poor", "Poor", "Fair", "Good", "Excellent"],
                    "excludeFromRandomization": True,
                    "withDivider": False,
                    "questionOptions": [
                        "Expected Annotations Present",
                        "Annotations Accurately Placed",
                        "Annotations Clearly Visible",
                        "Original Chart Preserved",
                        "Styling Consistent with Input",
                    ],
                    "stylesheetPath": f"{study_name}/assets/ratings.css",
                },
                {
                    "id": "feedback",
                    "type": "longText",
                    "prompt": "Optional feedback or comments",
                    "location": "sidebar",
                    "required": False,
                },
            ],
        },
        "text-output-base": {
            "type": "website",
            "path": f"{study_name}/assets/text-output-stimulus.html",
            "instruction": "Rate how well the model answered the question about this chart.",
            "instructionLocation": "aboveStimulus",
            "response": [
                {
                    "id": "score",
                    "type": "likert",
                    "numItems": 10,
                    "leftLabel": "Very Poor",
                    "rightLabel": "Excellent",
                    "prompt": "Rate the quality of the model's answer",
                    "location": "belowStimulus",
                    "required": True,
                },
                {
                    "id": "feedback",
                    "type": "longText",
                    "prompt": "Optional feedback or comments",
                    "location": "belowStimulus",
                    "required": False,
                },
            ],
        },
    }

    components: Dict[str, Any] = {
        "Introduction": {
            "type": "markdown",
            "path": f"{study_name}/assets/intro.md",
            "response": [],
            "nextOnEnter": True,
            "withSidebar": False,
        },
        "task-description": {
            "type": "markdown",
            "path": f"{study_name}/assets/task-description.md",
            "response": [],
            "nextOnEnter": True,
            "withSidebar": False,
        },
        "conclusion": {
            "type": "markdown",
            "path": f"{study_name}/assets/conclusion.md",
            "response": [],
            "withSidebar": False,
        }
    }
    task_component_keys: List[str] = []


    for tc in task_components:
        key = tc["key"]
        components[key] = {
            "baseComponent": tc["base"],
            "parameters": tc["parameters"],
        }
        task_component_keys.append(key)

    # Sequence: Introduction -> instruction -> task-description -> [random tasks] -> conclusion
    sequence_components: List[Any] = [
        "Introduction",
        "task-description",
        {"order": "random", "components": task_component_keys},
        "conclusion",
    ]

    return {
        "$schema": "https://raw.githubusercontent.com/revisit-studies/study/v2.3.2/src/parser/StudyConfigSchema.json",
        "studyMetadata": {
            "title": title,
            "version": "pilot",
            "authors": authors,
            "date": run_date,
            "description": description,
            "organizations": organizations,
        },
        "uiConfig": {
            "contactEmail": contact_email,
            "helpTextPath": f"{study_name}/assets/task-description.md",
            "logoPath": "revisitAssets/revisitLogoSquare.svg",
            "nextOnEnter": False,
            "studyEndMsg": "Thank you for completing the study. You can close this window now.",
            "withProgressBar": True,
            "autoDownloadStudy": True,
            "withSidebar": True
        },
        "baseComponents": base_components,
        "components": components,
        "sequence": {
            "order": "fixed",
            "components": sequence_components,
        },
    }


# =============================================================================
# Public API
# =============================================================================

class RevisitExportError(Exception):
    """Raised when the Revisit study export fails."""
    def __init__(self, message: str, missing_images: Optional[List[str]] = None):
        super().__init__(message)
        self.missing_images = missing_images


def export_revisit_study(
    run: BenchmarkRun,
    run_dir: Path,
    metadata: RevisitStudyMetadata,
) -> bytes:
    """Build a Revisit user-study ZIP from a completed benchmark run.

    Args:
        run: The benchmark run to export.
        run_dir: Path to the run's directory (containing images/).
        metadata: User-provided study metadata (name, title, authors, etc.).

    Returns:
        The ZIP file contents as bytes.

    Raises:
        RevisitExportError: If required images are missing or no tasks are exportable.
    """
    study_name = metadata.study_name
    assets_prefix = f"{study_name}/assets"
    env = _template_env(study_name, metadata)

    buf = io.BytesIO()
    missing_images: List[str] = []
    task_components: List[Dict[str, Any]] = []

    def add_template_file(src: Path, arcname: str) -> None:
        if src.suffix in _TEMPLATE_EXTENSIONS:
            content = src.read_text(encoding="utf-8")
            zf.writestr(arcname, _preprocess_template(content, env))
        else:
            zf.write(src, arcname)

    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.write(_TEMPLATES_DIR / "ratings.css", f"{assets_prefix}/ratings.css")
        zf.write(_TEMPLATES_DIR / "example.png", f"{assets_prefix}/example.png")
        zf.write(_TEMPLATES_DIR / "example-description.png", f"{assets_prefix}/example-description.png")

        # Write markdown trials from revisit_templates into assets (with variable substitution)
        for name in _MARKDOWN_TRIALS:
            src = _TEMPLATES_DIR / name
            if src.exists():
                add_template_file(src, f"{assets_prefix}/{name}")

        # Write html trials from revisit_templates into assets (with variable substitution)
        for src in _TEMPLATES_DIR.glob("*.html"):
            add_template_file(src, f"{assets_prefix}/{src.name}")

        for chart_result in run.chart_results:
            for task_result in chart_result.task_results:
                chart_id = task_result.chart_id
                task_id = task_result.task_id
                task_type = task_result.task_type
                component_key = f"{chart_id}_{task_id}"

                images = _get_task_images(run_dir, task_result)

                # Input image is required for all tasks
                if images["input"] is None:
                    missing_images.append(f"{chart_id}/{task_id}: input image (image_loading original)")
                    continue

                # Add input image to ZIP (per-task path to avoid collisions)
                input_zip_path = f"{assets_prefix}/{chart_id}/{task_id}/input.png"
                zf.write(images["input"], input_zip_path)

                output_image = images["output"]

                if output_image is not None:
                    # Annotation task with image output
                    output_zip_path = f"{assets_prefix}/{chart_id}/{task_id}/output.png"
                    zf.write(output_image, output_zip_path)

                    task_components.append({
                        "key": component_key,
                        "base": "image-output-base",
                        "parameters": {
                            "taskPrompt": task_result.prompt,
                            "taskType": task_type,
                            "chartId": chart_id,
                            "taskId": task_id,
                            "inputImage": f"{chart_id}/{task_id}/input.png",
                            "outputImage": f"{chart_id}/{task_id}/output.png",
                        },
                    })
                else:
                    # QA task or annotation task with text/code output
                    model_output = task_result.model_output or ""
                    if model_output == "[IMAGE_OUTPUT]":
                        missing_images.append(f"{chart_id}/{task_id}: output image (image_loading annotated)")
                        continue

                    task_components.append({
                        "key": component_key,
                        "base": "text-output-base",
                        "parameters": {
                            "taskPrompt": task_result.prompt,
                            "taskType": task_type,
                            "chartId": chart_id,
                            "taskId": task_id,
                            "inputImage": f"{chart_id}/{task_id}/input.png",
                            "modelOutput": model_output,
                        },
                    })

        if missing_images:
            raise RevisitExportError(
                "Some task images are missing from the benchmark run results",
                missing_images=missing_images,
            )

        if not task_components:
            raise RevisitExportError("No valid tasks found in this benchmark run to export")

        # Build and write config.json
        config = _build_revisit_config(study_name, run, task_components, metadata)
        zf.writestr(f"{study_name}/config.json", json.dumps(config, indent=2))

    buf.seek(0)
    return buf.getvalue()

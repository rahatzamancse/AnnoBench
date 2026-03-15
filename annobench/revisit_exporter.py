"""
Revisit Study Exporter

Generates a Revisit (revisit.dev) user study ZIP from one or more benchmark
runs, containing parameterized HTML stimuli and a config.json with
baseComponents.  Each run's assets are namespaced under a run-prefix directory
so that tasks from different runs never collide.
"""

import io
import json
import re
import zipfile
from collections import OrderedDict
from datetime import datetime
from pathlib import Path
from dataclasses import dataclass

from annobench.result_manager import BenchmarkRun, TaskResult
from annobench.scoring_rubrics import get_rubric

_TEMPLATES_DIR = Path(__file__).parent / "revisit_templates"
_MARKDOWN_TRIALS = ("intro.md", "task-description.md", "conclusion.md")
_TEMPLATE_EXTENSIONS = (".md", ".html")


@dataclass
class RevisitStudyMetadata:
    study_name: str
    title: str | None = None
    authors: list[str] | None = None
    description: str | None = None
    organizations: list[str] | None = None
    contact_email: str | None = None


class RevisitExportError(Exception):
    def __init__(self, message: str, missing_images: list[str] | None = None):
        super().__init__(message)
        self.missing_images = missing_images


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _sanitize_prefix(run_id: str) -> str:
    """Turn a run_id into a filesystem-safe prefix (no slashes, colons, etc.)."""
    return re.sub(r"[^A-Za-z0-9._-]", "_", run_id)


def _template_env(study_name: str, metadata: RevisitStudyMetadata) -> dict[str, str]:
    return {
        "study_name": study_name,
        "title": metadata.title or "",
        "description": metadata.description or "",
        "contact_email": metadata.contact_email or "",
    }


def _preprocess_template(content: str, env: dict[str, str]) -> str:
    def repl(match: re.Match) -> str:
        key = match.group(1)
        return str(env[key]) if key in env else match.group(0)
    return re.sub(r"\{\{(\w+)\}\}", repl, content)


def _get_task_images(
    run_dir: Path,
    task_result: TaskResult,
) -> dict[str, Path | None]:
    images: dict[str, Path | None] = {"input": None, "output": None}
    annotation_images = task_result.metadata.get("annotation_images", {})

    original_path = annotation_images.get("original")
    if original_path:
        full = run_dir / original_path
        if full.exists():
            images["input"] = full

    if images["input"] is None:
        input_images = annotation_images.get("input_images") or {}
        for rel_path in input_images.values():
            if not rel_path:
                continue
            full = run_dir / rel_path
            if full.exists():
                images["input"] = full
                break

    annotated_path = annotation_images.get("annotated")
    if annotated_path:
        full = run_dir / annotated_path
        if full.exists():
            images["output"] = full

    return images


def _build_revisit_config(
    study_name: str,
    task_components: list[dict],
    metadata: RevisitStudyMetadata,
    sequence_components_only: list[dict] | None = None,
    part_index: int | None = None,
) -> dict:
    """Build Revisit config. If sequence_components_only is set, only those tasks appear in the sequence (same structure: intro, task-description, trials, conclusion)."""
    title = metadata.title or "LLM Chart Benchmark Evaluation"
    if part_index is not None:
        title = f"{title} (Part {part_index})"
    authors = metadata.authors or ["LLMChartBench"]
    description = metadata.description or "Human evaluation of LLM chart benchmark results"
    organizations = metadata.organizations or ["University of Utah"]
    contact_email = metadata.contact_email or "rahat.zaman@utah.edu"

    annotation_rubric = get_rubric("annotation")
    qa_rubric = get_rubric("qa")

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
                    "location": "sidebar",
                    "type": "matrix-radio",
                    "answerOptions": ["Very Poor", "Poor", "Fair", "Good", "Excellent"],
                    "excludeFromRandomization": True,
                    "withDivider": False,
                    "questionOptions": [q["question"] for q in annotation_rubric],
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
                    "numItems": qa_rubric[0]["total_score"],
                    "leftLabel": "Very Poor",
                    "rightLabel": "Excellent",
                    "prompt": qa_rubric[0]["question"],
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

    components: dict = {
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
        },
    }
    for tc in task_components:
        components[tc["key"]] = {
            "baseComponent": tc["base"],
            "parameters": tc["parameters"],
        }

    trials_for_sequence = sequence_components_only if sequence_components_only is not None else task_components

    # Group component keys by task_key (chart_id/task_id) so the same task
    # from different runs appears sequentially (within a group).  Groups are randomized and
    # the runs within each group are randomized.
    task_groups: OrderedDict[str, list[str]] = OrderedDict()
    for tc in trials_for_sequence:
        task_groups.setdefault(tc["task_key"], []).append(tc["key"])

    randomized_blocks: list = []
    for keys in task_groups.values():
        if len(keys) == 1:
            randomized_blocks.append(keys[0])
        else:
            randomized_blocks.append({"order": "random", "components": keys})

    sequence_components: list = [
        "Introduction",
        "task-description",
        {"order": "random", "components": randomized_blocks},
        "conclusion",
    ]

    return {
        "$schema": "https://raw.githubusercontent.com/revisit-studies/study/v2.3.2/src/parser/StudyConfigSchema.json",
        "studyMetadata": {
            "title": title,
            "version": "pilot",
            "authors": authors,
            "date": datetime.now().strftime("%Y-%m-%d"),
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
            "withSidebar": True,
        },
        "baseComponents": base_components,
        "components": components,
        "sequence": {
            "order": "fixed",
            "components": sequence_components,
        },
    }


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def export_revisit_study(
    runs: list[tuple[BenchmarkRun, Path, list[str] | None]],
    metadata: RevisitStudyMetadata,
    chunk_size: int | None = None,
) -> bytes:
    """Build a Revisit user-study ZIP from one or more benchmark runs.

    Args:
        runs: List of (run, run_dir, selected_task_keys) tuples.
              *selected_task_keys* is a list of ``"chart_id/task_id"`` strings
              that restrict which tasks are included, or ``None`` to include
              every task in the run.
        metadata: User-provided study metadata (name, title, authors …).
        chunk_size: If set, split trials into studies of this many charts each;
                    write config-1.json, config-2.json, … with the same assets.
                    Sequence in each config is intro, task-description, n trials, conclusion.

    Returns:
        The ZIP file contents as bytes.

    Raises:
        RevisitExportError: If no exportable tasks are found across all runs.
    """
    study_name = metadata.study_name
    assets_prefix = f"{study_name}/assets"
    env = _template_env(study_name, metadata)

    buf = io.BytesIO()
    missing_images: list[str] = []
    task_components: list[dict] = []

    def _add_template_file(zf: zipfile.ZipFile, src: Path, arcname: str) -> None:
        if src.suffix in _TEMPLATE_EXTENSIONS:
            content = src.read_text(encoding="utf-8")
            zf.writestr(arcname, _preprocess_template(content, env))
        else:
            zf.write(src, arcname)

    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        # Shared template assets (written once)
        zf.write(_TEMPLATES_DIR / "ratings.css", f"{assets_prefix}/ratings.css")
        zf.write(_TEMPLATES_DIR / "example.png", f"{assets_prefix}/example.png")
        zf.write(_TEMPLATES_DIR / "example-description.png", f"{assets_prefix}/example-description.png")

        for name in _MARKDOWN_TRIALS:
            src = _TEMPLATES_DIR / name
            if src.exists():
                _add_template_file(zf, src, f"{assets_prefix}/{name}")

        for src in _TEMPLATES_DIR.glob("*.html"):
            _add_template_file(zf, src, f"{assets_prefix}/{src.name}")

        # Process each run
        for run, run_dir, selected_task_keys in runs:
            run_prefix = _sanitize_prefix(run.run_id)
            selected_set: set[str] | None = (
                set(selected_task_keys) if selected_task_keys is not None else None
            )

            for chart_result in run.chart_results:
                chart_id = chart_result.chart_id
                for task_result in chart_result.task_results:
                    task_id = task_result.task_id
                    task_key = f"{chart_id}/{task_id}"

                    if selected_set is not None and task_key not in selected_set:
                        continue

                    task_type = task_result.task_type
                    component_key = f"{run_prefix}__{chart_id}_{task_id}"

                    images = _get_task_images(run_dir, task_result)

                    if images["input"] is None:
                        missing_images.append(f"{run_prefix}/{task_key}: input image")
                        continue

                    rel_dir = f"{run_prefix}/{chart_id}/{task_id}"
                    input_zip_path = f"{assets_prefix}/{rel_dir}/input.png"
                    zf.write(images["input"], input_zip_path)

                    output_image = images["output"]

                    if output_image is not None:
                        output_zip_path = f"{assets_prefix}/{rel_dir}/output.png"
                        zf.write(output_image, output_zip_path)

                        task_components.append({
                            "key": component_key,
                            "task_key": task_key,
                            "base": "image-output-base",
                            "parameters": {
                                "taskPrompt": task_result.prompt,
                                "taskType": task_type,
                                "chartId": chart_id,
                                "taskId": task_id,
                                "runId": run.run_id,
                                "inputImage": f"{rel_dir}/input.png",
                                "outputImage": f"{rel_dir}/output.png",
                            },
                        })
                    else:
                        model_output = task_result.model_output or ""
                        if model_output == "[IMAGE_OUTPUT]":
                            missing_images.append(f"{run_prefix}/{task_key}: output image")
                            continue

                        task_components.append({
                            "key": component_key,
                            "task_key": task_key,
                            "base": "text-output-base",
                            "parameters": {
                                "taskPrompt": task_result.prompt,
                                "taskType": task_type,
                                "chartId": chart_id,
                                "taskId": task_id,
                                "runId": run.run_id,
                                "inputImage": f"{rel_dir}/input.png",
                                "modelOutput": model_output,
                            },
                        })

        if not task_components:
            raise RevisitExportError(
                "No valid tasks found across the selected runs to export",
                missing_images=missing_images or None,
            )

        if chunk_size is not None and chunk_size > 0:
            task_groups: OrderedDict[str, list[dict]] = OrderedDict()
            for tc in task_components:
                task_groups.setdefault(tc["task_key"], []).append(tc)

            chunks: list[list[dict]] = [[]]
            for group_tasks in task_groups.values():
                remaining = list(group_tasks)
                while remaining:
                    space_left = chunk_size - len(chunks[-1])
                    if space_left <= 0:
                        chunks.append([])
                        continue
                    take = remaining[:space_left]
                    chunks[-1].extend(take)
                    remaining = remaining[space_left:]
                    if remaining:
                        chunks.append([])

            chunks = [c for c in chunks if c]
            for i, chunk in enumerate(chunks):
                config = _build_revisit_config(
                    study_name,
                    task_components,
                    metadata,
                    sequence_components_only=chunk,
                    part_index=i + 1,
                )
                zf.writestr(
                    f"{study_name}/config-{i + 1}.json",
                    json.dumps(config, indent=2),
                )
        else:
            config = _build_revisit_config(study_name, task_components, metadata)
            zf.writestr(f"{study_name}/config.json", json.dumps(config, indent=2))

    buf.seek(0)
    return buf.getvalue()

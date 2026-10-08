"""
Dataset Manager for AnnoBench.

Centralized manager for reading charts and tasks from the dataset.
Provides validation with lenient mode (warns about issues, uses defaults).
"""

import warnings
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from annobench.json_utils import load_json_file, find_json_files, JSON_EXTENSIONS


# Input type to file pattern mapping - single source of truth
INPUT_TYPE_FILES: dict[str, list[str]] = {
    "raster": ["render.png", "render.jpg", "render.jpeg"],
    "svg": ["render.svg", "vector.svg"],
    "vegalite": ["spec.vegalite.json", "vegalite.json"],
    "vega": ["spec.vega.json", "vega.json"],
    "d3": ["code.d3.js", "d3.js", "code.d3.ts", "d3.ts"],
    "ggplot2": ["ggplot2.r", "ggplot2.R", "code.ggplot2.r", "code.R", "code.r", "code.ggplot2.R"],
}

# Display metadata for each format type - labels and syntax highlighting languages
FORMAT_METADATA: dict[str, dict[str, str | None]] = {
    "raster":   {"label": "Raster",    "code_language": None},
    "svg":      {"label": "SVG",       "code_language": "xml"},
    "vegalite": {"label": "Vega-Lite", "code_language": "json"},
    "vega":     {"label": "Vega",      "code_language": "json"},
    "d3":       {"label": "D3",        "code_language": "javascript"},
    "ggplot2":  {"label": "ggplot2",   "code_language": "r"},
}


class DatasetError(Exception):
    """Base exception for dataset-related errors."""
    pass


class ChartNotFoundError(DatasetError):
    """Raised when a chart is not found."""
    pass


class TaskNotFoundError(DatasetError):
    """Raised when a task is not found."""
    pass


class TaskValidationError(DatasetError):
    """Raised when a task fails validation (only for required fields)."""
    pass


class DatasetNotFoundError(DatasetError):
    """Raised when a dataset is not found."""
    pass


@dataclass
class ChartInfo:
    """Information about a chart in the dataset."""
    chart_id: str
    chart_type: str
    description: str
    chart_dir: Path
    available_formats: list[str]
    metadata: dict[str, Any]
    chart_descriptions: list[dict[str, str]] = field(default_factory=list)


@dataclass
class TaskInfo:
    """Information about a task in the dataset."""
    task_id: str
    task_type: str
    description: str
    prompts: list[dict[str, str]]
    evaluation_method: str
    tags: list[str] = field(default_factory=list)
    expected_answers: list[str] | None = None
    expected_annotations: dict[str, Any] | None = None
    evaluation_params: dict[str, Any] = field(default_factory=dict)
    output_format: str | None = None
    raw_config: dict[str, Any] = field(default_factory=dict)


class DatasetManager:
    """
    Centralized manager for dataset access.
    
    Handles reading charts and tasks from the dataset directory,
    validates task definitions, and provides unified access methods.
    """

    def __init__(self, datasets_dir: Path | str):
        """
        Initialize the dataset manager.
        
        Args:
            datasets_dir: Path to the dataset directory containing charts/ and tasks/.
        """
        self.datasets_dir = Path(datasets_dir)
        
        self.charts_dir = self.datasets_dir / "charts"
        self.tasks_dir = self.datasets_dir / "tasks"

    def list_charts(self, chart_types: list[str] | None = None) -> list[ChartInfo]:
        """
        List all available charts in the dataset.
        
        Args:
            chart_types: Optional list of chart types to filter by.
        
        Returns:
            List of ChartInfo objects for all matching charts.
        """
        charts = []
        
        if not self.charts_dir.exists():
            warnings.warn(f"Charts directory not found: {self.charts_dir}")
            return charts
        
        for chart_dir in sorted(self.charts_dir.iterdir()):
            if not chart_dir.is_dir():
                continue
            
            try:
                chart_info = self._load_chart(chart_dir)
                if chart_info is None:
                    continue
                
                # Filter by chart type if specified
                if chart_types and chart_info.chart_type not in chart_types:
                    continue
                
                charts.append(chart_info)
            except Exception as e:
                warnings.warn(f"Error loading chart {chart_dir.name}: {e}")
        
        return charts

    def get_chart(self, chart_id: str) -> ChartInfo:
        """
        Get a specific chart by ID.
        
        Args:
            chart_id: The chart identifier.
        
        Returns:
            ChartInfo object for the chart.
        
        Raises:
            ChartNotFoundError: If the chart is not found.
        """
        chart_dir = self.charts_dir / chart_id
        
        if not chart_dir.exists():
            raise ChartNotFoundError(f"Chart not found: {chart_id}")
        
        chart_info = self._load_chart(chart_dir)
        if chart_info is None:
            raise ChartNotFoundError(f"Chart {chart_id} has no valid metadata or is marked as ignored")
        
        return chart_info

    def _load_chart(self, chart_dir: Path) -> ChartInfo | None:
        """
        Load chart information from a directory.
        
        Args:
            chart_dir: Path to the chart directory.
        
        Returns:
            ChartInfo object or None if chart should be skipped.
        """
        metadata_path = self._find_metadata_file(chart_dir)
        if metadata_path is None:
            return None
        
        metadata = load_json_file(metadata_path)
        
        # Skip charts marked as ignored
        if metadata.get("ignore_chart", False):
            return None
        
        # Get available formats
        available_formats = self._get_available_formats(chart_dir)
        
        return ChartInfo(
            chart_id=metadata.get("chart_id", chart_dir.name),
            chart_type=metadata.get("chart_type", "unknown"),
            description=metadata.get("description", ""),
            chart_dir=chart_dir,
            available_formats=available_formats,
            metadata=metadata,
            chart_descriptions=metadata.get("chart_descriptions", []),
        )

    def _get_available_formats(self, chart_dir: Path) -> list[str]:
        """
        Get available input formats for a chart.
        
        Args:
            chart_dir: Path to the chart directory.
        
        Returns:
            List of available format types.
        """
        available_formats = []
        for format_type, patterns in INPUT_TYPE_FILES.items():
            for pattern in patterns:
                if (chart_dir / pattern).exists():
                    available_formats.append(format_type)
                    break
        return available_formats

    def _find_metadata_file(self, chart_dir: Path) -> Path | None:
        """
        Find metadata file in chart directory with any JSON extension.
        
        Args:
            chart_dir: Path to the chart directory.
        
        Returns:
            Path to metadata file or None if not found.
        """
        for ext in JSON_EXTENSIONS:
            path = chart_dir / f"metadata{ext}"
            if path.exists():
                return path
        return None

    def _find_task_file(self, task_dir: Path, task_id: str) -> Path | None:
        """
        Find task file by filename first, then by internal task_id field.
        
        Args:
            task_dir: Path to the task directory.
            task_id: Task identifier.
        
        Returns:
            Path to task file or None if not found.
        """
        for ext in JSON_EXTENSIONS:
            path = task_dir / f"{task_id}{ext}"
            if path.exists():
                return path
        return None

    def list_tasks(
        self,
        chart_id: str,
    ) -> list[TaskInfo]:
        """
        List all tasks for a specific chart.
        
        Args:
            chart_id: The chart identifier.
        
        Returns:
            List of TaskInfo objects for matching tasks.
        """
        tasks = []
        task_dir = self.tasks_dir / chart_id
        
        if not task_dir.exists():
            return tasks
        
        for task_file in find_json_files(task_dir):
            try:
                task_info = self._load_task(task_file)
                tasks.append(task_info)
            except TaskValidationError as e:
                warnings.warn(f"Task validation error in {task_file}: {e}")
            except Exception as e:
                warnings.warn(f"Error loading task {task_file}: {e}")
        
        return tasks

    def list_runnable_tasks(
        self,
        input_types: list[str] | None,
        prompt_level: str | None,
        task_pairs: list[list[str]] | None = None,
    ) -> list[tuple[ChartInfo, list[TaskInfo]]]:
        """
        List the tasks a benchmark run executes, grouped by chart in run order.

        Args:
            input_types: Charts must provide at least one of these inputs (None = any).
            prompt_level: Tasks must define a prompt at this level (None/empty = any).
            task_pairs: Optional [chart_id, task_id] whitelist (None = all tasks).

        Returns:
            (chart, tasks) pairs for charts with at least one runnable task.
        """
        allowed = {(p[0], p[1]) for p in task_pairs} if task_pairs is not None else None
        selected: list[tuple[ChartInfo, list[TaskInfo]]] = []
        for chart in self.list_charts():
            if not self.get_chart_inputs(chart.chart_id, input_types or None):
                continue
            tasks = self.list_tasks(chart.chart_id)
            if allowed is not None:
                tasks = [t for t in tasks if (chart.chart_id, t.task_id) in allowed]
            if prompt_level:
                tasks = [t for t in tasks if any(p.get("level") == prompt_level for p in t.prompts)]
            if tasks:
                selected.append((chart, tasks))
        return selected

    def get_task(self, chart_id: str, task_id: str) -> TaskInfo:
        """
        Get a specific task by chart and task ID.
        
        Args:
            chart_id: The chart identifier.
            task_id: The task identifier.
        
        Returns:
            TaskInfo object for the task.
        
        Raises:
            TaskNotFoundError: If the task is not found.
        """
        task_file = self._find_task_file(self.tasks_dir / chart_id, task_id)
        
        if task_file is None:
            raise TaskNotFoundError(f"Task not found: {chart_id}/{task_id}")
        
        return self._load_task(task_file)

    def _load_task(self, task_file: Path) -> TaskInfo:
        """
        Load and validate a task from a JSON file.
        
        Args:
            task_file: Path to the task JSON file (supports JSON, HJSON, JSONC, JSON5).
        
        Returns:
            TaskInfo object for the task.
        
        Raises:
            TaskValidationError: If required fields are missing.
        """
        task_config = load_json_file(task_file)
        
        # Validate required fields
        task_id = task_config.get("task_id")
        if not task_id:
            raise TaskValidationError(f"Missing required field 'task_id' in {task_file}")
        
        prompts = task_config.get("prompts")
        if not prompts or not isinstance(prompts, list):
            raise TaskValidationError(f"Missing or invalid 'prompts' array in {task_file}")
        
        # Get task type with default
        task_type = task_config.get("task_type", "qa")
        
        # Validate expected_answers for QA tasks
        expected_answers = task_config.get("expected_answers")
        if task_type == "qa" and expected_answers is None:
            warnings.warn(
                f"QA task {task_id} in {task_file} has no 'expected_answers'. "
                "Evaluation may not work correctly."
            )
        
        # Get annotation-specific fields
        expected_annotations = task_config.get("expected_annotations")
        output_format = task_config.get("output_format")
        
        # Default evaluation method depends on task type
        default_eval = "manual" if task_type == "annotation" else "exact_match"
        
        return TaskInfo(
            task_id=task_id,
            task_type=task_type,
            description=task_config.get("description", ""),
            prompts=prompts,
            evaluation_method=task_config.get("evaluation_method", default_eval),
            tags=task_config.get("tags", []),
            expected_answers=expected_answers,
            expected_annotations=expected_annotations,
            evaluation_params=task_config.get("evaluation_params", {}),
            output_format=output_format,
            raw_config=task_config,
        )

    def get_chart_inputs(
        self,
        chart_id: str,
        input_types: list[str] | None = None,
    ) -> dict[str, Path]:
        """
        Get available chart input files.
        
        Args:
            chart_id: The chart identifier.
            input_types: Optional list of input types to include.
                         If None, all available types are returned.
        
        Returns:
            Dictionary mapping input type to file path.
        
        Raises:
            ChartNotFoundError: If the chart is not found.
        """
        chart_dir = self.charts_dir / chart_id
        
        if not chart_dir.exists():
            raise ChartNotFoundError(f"Chart not found: {chart_id}")
        
        inputs: dict[str, Path] = {}
        types_to_check = input_types if input_types else list(INPUT_TYPE_FILES.keys())
        
        for input_type in types_to_check:
            patterns = INPUT_TYPE_FILES.get(input_type, [])
            for pattern in patterns:
                file_path = chart_dir / pattern
                if file_path.exists():
                    inputs[input_type] = file_path
                    break
        
        return inputs

    def get_chart_file_content(
        self,
        chart_id: str,
        input_type: str,
    ) -> str | bytes:
        """
        Get the content of a chart input file.
        
        Args:
            chart_id: The chart identifier.
            input_type: The type of input to retrieve.
        
        Returns:
            File content as string (for text files) or bytes (for binary files).
        
        Raises:
            ChartNotFoundError: If the chart or input type is not found.
        """
        inputs = self.get_chart_inputs(chart_id, [input_type])
        
        if input_type not in inputs:
            raise ChartNotFoundError(f"Input type '{input_type}' not found for chart: {chart_id}")
        
        file_path = inputs[input_type]
        
        # Return bytes for raster input, string for everything else
        if input_type == "raster":
            with open(file_path, 'rb') as f:
                return f.read()
        else:
            with open(file_path, 'r') as f:
                return f.read()

    def get_chart_file_path(
        self,
        chart_id: str,
        filename: str,
    ) -> Path:
        """
        Get the path to a specific file in a chart directory.
        
        Args:
            chart_id: The chart identifier.
            filename: The filename to retrieve.
        
        Returns:
            Path to the file.
        
        Raises:
            ChartNotFoundError: If the chart or file is not found.
        """
        file_path = self.charts_dir / chart_id / filename
        
        if not file_path.exists():
            raise ChartNotFoundError(f"File not found: {chart_id}/{filename}")
        
        return file_path

    def get_all_tasks(self) -> list[tuple[str, TaskInfo]]:
        """
        Get all tasks across all charts.
        
        Returns:
            List of (chart_id, TaskInfo) tuples.
        """
        all_tasks = []
        
        if not self.tasks_dir.exists():
            return all_tasks
        
        for chart_dir in sorted(self.tasks_dir.iterdir()):
            if not chart_dir.is_dir():
                continue
            
            chart_id = chart_dir.name
            tasks = self.list_tasks(chart_id)
            
            for task in tasks:
                all_tasks.append((chart_id, task))
        
        return all_tasks


@dataclass
class DatasetInfo:
    """Information about a dataset."""
    dataset_id: str
    name: str
    description: str
    path: Path
    manager: DatasetManager
    _chart_count: int | None = field(default=None, repr=False)
    _task_count: int | None = field(default=None, repr=False)
    _annotation_task_count: int | None = field(default=None, repr=False)
    _qa_task_count: int | None = field(default=None, repr=False)

    def _ensure_counts(self) -> None:
        if self._chart_count is None:
            self._chart_count = len(self.manager.list_charts())
            all_tasks = self.manager.get_all_tasks()
            self._task_count = len(all_tasks)
            self._annotation_task_count = sum(
                1 for _chart_id, task in all_tasks if task.task_type == "annotation"
            )
            self._qa_task_count = self._task_count - self._annotation_task_count

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
        self._ensure_counts()
        return {
            "dataset_id": self.dataset_id,
            "name": self.name,
            "description": self.description,
            "path": str(self.path),
            "chart_count": self._chart_count,
            "task_count": self._task_count,
            "annotation_task_count": self._annotation_task_count,
            "qa_task_count": self._qa_task_count,
        }


class MultiDatasetManager:
    """
    Manages multiple datasets, each with its own DatasetManager.
    
    Each dataset is a directory containing a metadata.json, charts/, and tasks/.
    The directory name serves as the dataset_id.
    """

    def __init__(self, dataset_paths: list[Path | str] | None = None):
        """
        Initialize with explicit dataset paths or auto-discover from default location.
        
        Args:
            dataset_paths: List of paths to dataset directories. Each must contain
                          a metadata.json with at least a 'name' field, plus charts/
                          and tasks/ subdirectories.
                          If None, auto-discovers from <project_root>/datasets/.
        """
        self.datasets: dict[str, DatasetInfo] = {}
        
        if dataset_paths is None:
            dataset_paths = self._auto_discover()
        
        for path in dataset_paths:
            path = Path(path)
            self._register_dataset(path)

    def _auto_discover(self) -> list[Path]:
        """
        Auto-discover datasets from the default datasets/ directory.
        
        Scans for subdirectories containing a metadata.json file.
        """
        datasets_root = Path(__file__).parent.parent / "datasets"
        paths = []
        
        if not datasets_root.exists():
            warnings.warn(f"Datasets root directory not found: {datasets_root}")
            return paths
        
        for subdir in sorted(datasets_root.iterdir()):
            if not subdir.is_dir():
                continue
            # Check for metadata.json
            has_metadata = any(
                (subdir / f"metadata{ext}").exists()
                for ext in JSON_EXTENSIONS
            )
            if has_metadata:
                paths.append(subdir)
        
        return paths

    def _register_dataset(self, path: Path) -> None:
        """Register a single dataset from a directory path."""
        if not path.exists():
            warnings.warn(f"Dataset path does not exist: {path}")
            return
        
        if not path.is_dir():
            warnings.warn(f"Dataset path is not a directory: {path}")
            return
        
        # Find and load metadata
        metadata_path = None
        for ext in JSON_EXTENSIONS:
            candidate = path / f"metadata{ext}"
            if candidate.exists():
                metadata_path = candidate
                break
        
        if metadata_path is None:
            warnings.warn(f"No metadata.json found in dataset directory: {path}")
            return
        
        metadata = load_json_file(metadata_path)
        name = metadata.get("name")
        if not name:
            warnings.warn(f"Dataset metadata missing 'name' field: {metadata_path}")
            return
        
        dataset_id = path.name
        manager = DatasetManager(datasets_dir=path)
        
        self.datasets[dataset_id] = DatasetInfo(
            dataset_id=dataset_id,
            name=name,
            description=metadata.get("description", ""),
            path=path,
            manager=manager,
        )

    def list_datasets(self) -> list[DatasetInfo]:
        """List all registered datasets."""
        return list(self.datasets.values())

    def get_dataset(self, dataset_id: str) -> DatasetInfo:
        """
        Get a dataset by ID.
        
        Raises:
            DatasetNotFoundError: If the dataset is not found.
        """
        if dataset_id not in self.datasets:
            raise DatasetNotFoundError(f"Dataset not found: {dataset_id}")
        return self.datasets[dataset_id]

    def get_manager(self, dataset_id: str) -> DatasetManager:
        """
        Get the DatasetManager for a specific dataset.
        
        Raises:
            DatasetNotFoundError: If the dataset is not found.
        """
        return self.get_dataset(dataset_id).manager

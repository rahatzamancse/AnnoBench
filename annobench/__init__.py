"""
AnnoBench - A comprehensive benchmark for evaluating LLM understanding of charts.

This package provides tools for benchmarking LLM models on chart understanding tasks.
"""

__version__ = "0.1.0"

from .evaluators import EvaluatorFactory, BaseEvaluator
from .models import LLMModel, ModelFactory, ModelResponse, RasterResponse, TokenUsage
from .runners import LLMRunner
from .dataset_manager import (
    DatasetManager,
    ChartInfo,
    TaskInfo,
    INPUT_TYPE_FILES,
    DatasetError,
    ChartNotFoundError,
    TaskNotFoundError,
    TaskValidationError,
)
from .result_manager import (
    ResultManager,
    BenchmarkRun,
    BenchmarkSummary,
    ChartResult,
    TaskResult,
    RunSummary,
    ResultError,
    RunNotFoundError,
)
from .task_executor import (
    TaskExecutor,
    TaskExecutorConfig,
    TaskExecutionResult,
)

__all__ = [
    "EvaluatorFactory",
    "BaseEvaluator",
    "LLMModel",
    "ModelFactory",
    "ModelResponse",
    "RasterResponse",
    "TokenUsage",
    "LLMRunner",
    "DatasetManager",
    "ChartInfo",
    "TaskInfo",
    "INPUT_TYPE_FILES",
    "DatasetError",
    "ChartNotFoundError",
    "TaskNotFoundError",
    "TaskValidationError",
    "ResultManager",
    "BenchmarkRun",
    "BenchmarkSummary",
    "ChartResult",
    "TaskResult",
    "RunSummary",
    "ResultError",
    "RunNotFoundError",
    "TaskExecutor",
    "TaskExecutorConfig",
    "TaskExecutionResult",
]

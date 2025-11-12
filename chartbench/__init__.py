"""
ChartBench - A comprehensive benchmark for evaluating LLM understanding of charts.

This package provides tools for benchmarking LLM models on chart understanding tasks.
"""

__version__ = "0.1.0"

from .evaluators import EvaluatorFactory, BaseEvaluator
from .runners import RunnerFactory, BaseRunner

__all__ = [
    'EvaluatorFactory',
    'BaseEvaluator',
    'RunnerFactory',
    'BaseRunner',
]


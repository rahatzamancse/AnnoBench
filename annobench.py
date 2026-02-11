#!/usr/bin/env python3
"""
AnnoBench - A comprehensive benchmark for evaluating LLM understanding of charts and visualizations.

This tool evaluates various LLM models (text-only, vision, multimodal) on their ability to
understand and analyze different types of charts.
"""

import argparse
import os
import re
import sys
import traceback
from datetime import datetime
from pathlib import Path
from typing import Any

import yaml

from annobench.runners import RunnerFactory
from annobench.dataset_manager import MultiDatasetManager
from annobench.result_manager import (
    ResultManager,
    BenchmarkRun,
    ChartResult,
    TaskResult,
)
from annobench.task_executor import TaskExecutor, TaskExecutorConfig
import annobench.runners.adapters.ollama  # noqa: F401 - Import to trigger registration
import annobench.runners.adapters.openai  # noqa: F401 - Import to trigger registration


class AnnoBench:
    """Main benchmark orchestrator."""
    
    def __init__(self, config_path: str, dataset_paths: list[str] | None = None):
        """
        Initialize AnnoBench.
        
        Args:
            config_path: Path to YAML configuration file
            dataset_paths: Optional list of dataset directory paths.
                          If None, auto-discovers from datasets/.
        """
        self.config = self._load_config(config_path)
        self.multi_dataset = MultiDatasetManager(
            [Path(p) for p in dataset_paths] if dataset_paths else None
        )
        # Use the first dataset by default for CLI
        all_datasets = self.multi_dataset.list_datasets()
        if not all_datasets:
            raise RuntimeError("No datasets found. Provide --dataset paths or add datasets to datasets/.")
        self.dataset = all_datasets[0].manager
        self.result_manager = ResultManager()
        
        # Get configuration sections
        benchmark_config = self.config.get("benchmark", {})
        self.evaluation_config = self.config.get("evaluation", {})
        self.output_config = self.config.get("output", {})
        self.advanced_config = self.config.get("advanced", {})
        
        # Set input types from config
        self.input_types = benchmark_config.get("input_types", [])
        
        # Set other benchmark options
        self.difficulty_levels = benchmark_config.get("difficulty_levels", [])
        
        # Create task executor with config
        executor_config = TaskExecutorConfig(
            input_types=self.input_types if self.input_types else None,
            allow_partial_credit=self.evaluation_config.get("allow_partial_credit", True),
            save_detailed=self.output_config.get("save_detailed", True),
            system_prompt=self.config.get("system_prompt"),
        )
        self.task_executor = TaskExecutor(self.dataset, executor_config)
        
    def _load_config(self, config_path: str) -> dict[str, Any]:
        """Load configuration from YAML file with environment variable expansion."""
        try:
            with open(config_path, 'r') as f:
                content = f.read()
                
            # Expand environment variables (${VAR} or $VAR syntax)
            def expand_env_var(match):
                var_name = match.group(1) or match.group(2)
                return os.environ.get(var_name, match.group(0))
            
            # Replace ${VAR} and $VAR patterns
            content = re.sub(r'\$\{([^}]+)\}|\$([A-Za-z_][A-Za-z0-9_]*)', expand_env_var, content)
            
            return yaml.safe_load(content)
        except Exception as e:
            print(f"Error loading config: {e}")
            return {}
    
    def run_benchmark(self) -> BenchmarkRun | None:
        """
        Run full benchmark with configured runner.
        
        Returns:
            BenchmarkRun object with complete results, or None on error
        """
        print("=" * 70)
        print("AnnoBench - Chart Understanding Benchmark")
        print("=" * 70)
        
        # Record start time
        start_time = datetime.now()
        
        # Get runner config from config file
        runner_config = self.config.get("runner")
        if not runner_config:
            print("\nError: No runner configuration found in config file!")
            return None
        
        # Create runner
        try:
            runner = RunnerFactory.create_runner(runner_config)
            print(f"\nModel: {runner.model_name}")
            print(f"Type: {runner.model_type}")
            print(f"Supports Vision: {runner.supports_vision}")
            
            # Print input formats being used
            if self.input_types:
                print(f"Input Formats: {', '.join(self.input_types)}")
            else:
                print("Input Formats: all available")
            
            if not runner.is_available():
                print("\nError: Model/service is not available!")
                return None
        
        except Exception as e:
            print(f"\nError creating runner: {e}")
            traceback.print_exc()
            return None
        
        # Get chart types from config
        benchmark_config = self.config.get("benchmark", {})
        chart_types = benchmark_config.get("chart_types")
        
        # Discover charts using DatasetManager
        charts = self.dataset.list_charts(chart_types)
        
        # Apply random seed if specified
        if self.advanced_config.get("random_seed") is not None:
            import random
            random.seed(self.advanced_config["random_seed"])
            if self.advanced_config.get("shuffle_tasks", False):
                random.shuffle(charts)
        
        print(f"\nFound {len(charts)} charts to test")
        
        # Track charts selected
        charts_selected = [c.chart_id for c in charts]
        
        # Run benchmark and collect results
        chart_results: list[ChartResult] = []
        total_score = 0.0
        max_possible_score = 0.0
        total_correct = 0
        total_tasks = 0
        
        for i, chart in enumerate(charts):
            chart_id = chart.chart_id
            print(f"\n{'='*70}")
            print(f"Chart {i+1}/{len(charts)}: {chart_id} ({chart.chart_type})")
            print(f"{'='*70}")
            
            # Get tasks for this chart using DatasetManager
            task_infos = self.dataset.list_tasks(
                chart_id, 
                self.difficulty_levels if self.difficulty_levels else None
            )
            
            # Convert TaskInfo to raw dict for compatibility
            tasks = [t.raw_config for t in task_infos]
            
            # Shuffle tasks if configured
            if self.advanced_config.get("shuffle_tasks", False):
                import random
                random.shuffle(tasks)
            
            print(f"Tasks: {len(tasks)}")
            
            task_results: list[TaskResult] = []
            
            for j, task in enumerate(tasks):
                print(f"\n  Task {j+1}/{len(tasks)}: {task['task_id']}")
                
                # Run task using TaskExecutor
                exec_result = self.task_executor.run_task(runner, task, chart_id)
                task_result = exec_result.task_result
                task_results.append(task_result)
                
                # Update statistics
                evaluation = task_result.evaluation
                score = evaluation.get("score", 0)
                max_score = evaluation.get("max_score", task.get("points", 100))
                correct = evaluation.get("correct", False)
                
                total_score += score
                max_possible_score += max_score
                total_tasks += 1
                if correct:
                    total_correct += 1
                
                # Show inputs used for this task
                inputs_used = task_result.metadata.get("chart_inputs_used", {}).get("inputs_used", [])
                inputs_str = ", ".join(inputs_used) if inputs_used else "none"
                print(f"    Result: {'✓' if correct else '✗'} | Score: {score:.1f}/{max_score} | Time: {task_result.duration_seconds:.1f}s | Inputs: {inputs_str}")
                
                # Verbose output
                if self.evaluation_config.get("verbose", False):
                    print(f"    Output: {task_result.model_output}")
                    print(f"    Expected: {task_result.expected_answers or 'N/A'}")
                    print(f"    Explanation: {evaluation.get('explanation', 'N/A')}")
                else:
                    output_preview = task_result.model_output[:100] if task_result.model_output else ""
                    print(f"    Output: {output_preview}...")
            
            # Create ChartResult
            chart_results.append(ChartResult(
                chart_id=chart_id,
                chart_type=chart.chart_type,
                task_results=task_results,
                chart_metadata=chart.to_dict(),
            ))
        
        # Record end time
        end_time = datetime.now()
        
        # Build benchmark config for result
        benchmark_config_result = {
            "input_types": self.input_types if self.input_types else "all",
            "difficulty_levels": self.difficulty_levels if self.difficulty_levels else "all",
            "chart_types": chart_types,
        }
        
        # Create BenchmarkRun using ResultManager
        benchmark_run = self.result_manager.create_run(
            model_info=runner.get_model_info(),
            benchmark_config=benchmark_config_result,
            charts_selected=charts_selected,
            tasks_selected=None,  # None means all tasks
            chart_results=chart_results,
            start_time=start_time,
            end_time=end_time,
        )
        
        # Print summary
        print("\n" + "=" * 70)
        print("BENCHMARK SUMMARY")
        print("=" * 70)
        print(f"Model: {runner.model_name}")
        print(f"Run ID: {benchmark_run.run_id}")
        print(f"Duration: {benchmark_run.duration_seconds:.1f}s")
        print(f"Charts Tested: {len(charts)}")
        print(f"Total Tasks: {total_tasks}")
        print(f"Correct: {total_correct}/{total_tasks} ({benchmark_run.summary.accuracy*100:.1f}%)")
        print(f"Score: {total_score:.1f}/{max_possible_score} ({benchmark_run.summary.score_percentage:.1f}%)")
        
        return benchmark_run


def main():
    """Main entry point."""
    parser = argparse.ArgumentParser(
        description="AnnoBench - Benchmark LLMs on chart understanding"
    )
    
    parser.add_argument(
        "--config",
        type=str,
        required=True,
        help="Path to YAML configuration file"
    )
    parser.add_argument(
        "--dataset",
        action="append",
        dest="dataset_paths",
        metavar="PATH",
        help="Path to a dataset directory (repeatable). If not specified, auto-discovers from datasets/.",
    )
    
    args = parser.parse_args()
    
    # Initialize benchmark
    bench = AnnoBench(args.config, dataset_paths=args.dataset_paths)
    
    # Run benchmark
    benchmark_run = bench.run_benchmark()
    
    # Save results using result manager
    if benchmark_run is not None:
        # Save JSON results
        result_path = bench.result_manager.save_run(benchmark_run)
        print(f"\nResults saved to: {result_path}")
        
        # Create summary report if configured
        if bench.output_config.get("create_summary", True):
            summary_path = bench.output_config.get("summary_file")
            report_path = bench.result_manager.create_summary_report(
                benchmark_run, summary_path
            )
            print(f"Summary report saved to: {report_path}")
    
    return 0 if benchmark_run is not None else 1


if __name__ == "__main__":
    sys.exit(main())

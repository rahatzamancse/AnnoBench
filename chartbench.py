#!/usr/bin/env python3
"""
ChartBench - A comprehensive benchmark for evaluating LLM understanding of charts and visualizations.

This tool evaluates various LLM models (text-only, vision, multimodal) on their ability to
understand and analyze different types of charts.
"""

import argparse
import json
import sys
import os
import re
from pathlib import Path
from typing import Dict, List, Any, Optional
import yaml
from datetime import datetime
import traceback

# Import from chartbench package
DATASETS_DIR = Path(__file__).parent / "datasets"

from chartbench.evaluators import EvaluatorFactory
from chartbench.runners import RunnerFactory
import chartbench.runners.adapters.ollama  # Import to trigger registration
import chartbench.runners.adapters.openai  # Import to trigger registration


class ChartBench:
    """Main benchmark orchestrator."""
    
    # Mapping of input types to file patterns
    INPUT_TYPE_FILES = {
        "raster": ["render.png", "render.jpg", "render.jpeg"],
        "svg": ["render.svg", "vector.svg"],
        "vegalite": ["spec.vegalite.json", "vegalite.json"],
        "vega": ["spec.vega.json", "vega.json"],
        "d3": ["code.d3.js", "d3.js", "code.d3.ts", "d3.ts"],
        "ggplot2": ["ggplot2.r", "ggplot2.R", "code.ggplot2.r", "code.R", "code.r", "code.ggplot2.R"]
    }
    
    def __init__(self, config_path: str):
        """
        Initialize ChartBench.
        
        Args:
            config_path: Path to YAML configuration file
        """
        self.config = self._load_config(config_path)
        self.datasets_dir = DATASETS_DIR
        self.charts_dir = self.datasets_dir / "charts"
        self.tasks_dir = self.datasets_dir / "tasks"
        self.results = []
        
        # Get configuration sections
        benchmark_config = self.config.get("benchmark", {})
        self.evaluation_config = self.config.get("evaluation", {})
        self.output_config = self.config.get("output", {})
        self.advanced_config = self.config.get("advanced", {})
        
        # Set input types from config
        self.input_types = benchmark_config.get("input_types", [])
        
        # Set other benchmark options
        self.difficulty_levels = benchmark_config.get("difficulty_levels", [])
        
    def _load_config(self, config_path: str) -> Dict[str, Any]:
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
    
    def discover_charts(self, chart_types: Optional[List[str]] = None) -> List[Dict[str, Any]]:
        """
        Discover available charts in the dataset.
        
        Args:
            chart_types: Optional list of chart types to filter by
            
        Returns:
            List of chart metadata dictionaries
        """
        charts = []
        
        if not self.charts_dir.exists():
            print(f"Warning: Charts directory not found: {self.charts_dir}")
            return charts
        
        for chart_dir in self.charts_dir.iterdir():
            if not chart_dir.is_dir():
                continue
            
            metadata_path = chart_dir / "metadata.json"
            if not metadata_path.exists():
                continue
            
            try:
                with open(metadata_path, 'r') as f:
                    metadata = json.load(f)
                
                # Skip charts marked to be ignored
                if metadata.get("ignore_chart", False):
                    continue
                
                # Filter by chart type if specified
                if chart_types and metadata.get("chart_type") not in chart_types:
                    continue
                
                metadata["chart_dir"] = str(chart_dir)
                charts.append(metadata)
            except Exception as e:
                print(f"Error loading metadata for {chart_dir}: {e}")
        
        return charts
    
    def discover_tasks(self, chart_id: str) -> List[Dict[str, Any]]:
        """
        Discover tasks for a specific chart.
        
        Args:
            chart_id: Chart identifier
            
        Returns:
            List of task configuration dictionaries
        """
        tasks = []
        task_dir = self.tasks_dir / chart_id
        
        if not task_dir.exists():
            return tasks
        
        for task_file in task_dir.glob("*.json"):
            try:
                with open(task_file, 'r') as f:
                    task = json.load(f)
                    
                    # Filter by difficulty level if specified
                    if self.difficulty_levels:
                        task_difficulty = task.get("difficulty", "medium")
                        if task_difficulty not in self.difficulty_levels:
                            continue
                    
                    tasks.append(task)
            except Exception as e:
                print(f"Error loading task {task_file}: {e}")
        
        # Sort tasks by task_id
        tasks.sort(key=lambda x: x.get("task_id", ""))
        
        return tasks
    
    def get_chart_inputs(self, chart_dir: str) -> Dict[str, Any]:
        """
        Get available chart inputs based on configured input types.
        
        Args:
            chart_dir: Chart directory path
            
        Returns:
            Dictionary with available inputs by type
        """
        chart_path = Path(chart_dir)
        inputs = {}
        
        # If no input types specified, only use the vegalite spec
        if self.input_types:
            input_types_to_check = self.input_types
        else:
            input_types_to_check = list(self.INPUT_TYPE_FILES.keys())
        
        for input_type in input_types_to_check:
            file_patterns = self.INPUT_TYPE_FILES.get(input_type, [])
            
            for pattern in file_patterns:
                file_path = chart_path / pattern
                if file_path.exists():
                    # Store the actual file path and type
                    if input_type not in inputs:
                        inputs[input_type] = []
                    inputs[input_type].append({
                        "path": str(file_path),
                        "type": input_type,
                        "format": file_path.suffix[1:]  # Extension without dot
                    })
        
        return inputs
    
    def run_task(self, runner: Any, task: Dict[str, Any], 
                 chart_metadata: Dict[str, Any]) -> Dict[str, Any]:
        """
        Run a single task with the model.
        
        Args:
            runner: Model runner instance
            task: Task configuration
            chart_metadata: Chart metadata
            
        Returns:
            Task result dictionary
        """
        # Prepare prompt
        prompt = task.get("prompt", "")
        task_type = task.get("task_type", "qa")  # Default to Q&A task
        
        # Get available chart inputs based on configured input types
        chart_inputs = self.get_chart_inputs(chart_metadata["chart_dir"])
        
        # Determine what to pass to the model
        image_path = None
        text_inputs = []
        original_content = None  # For annotation tasks, store original for diff
        
        # Check if we have inputs available
        if not chart_inputs:
            print(f"Warning: No inputs matching configured types found for chart {chart_metadata['chart_id']}")
            print(f"  Configured input types: {', '.join(self.input_types) if self.input_types else ', '.join(list(self.INPUT_TYPE_FILES.keys()))}")
        
        # Handle vision inputs (raster images)
        if "raster" in chart_inputs:
            # Check if model supports vision
            if not runner.supports_vision:
                raise ValueError(
                    f"Task requires image (raster) input but model '{runner.model_name}' does not support vision. "
                    f"Either use a vision-capable model or exclude 'raster' from input_types."
                )
            image_path = chart_inputs["raster"][0]["path"]
            # Store for annotation evaluation
            if task_type == "annotation":
                original_content = image_path
        
        # Handle text-based inputs (svg, vegalite, vega, d3, ggplot2)
        for input_type in ["svg", "vegalite", "vega", "d3", "ggplot2"]:
            if input_type in chart_inputs:
                for input_file in chart_inputs[input_type]:
                    try:
                        with open(input_file["path"], 'r') as f:
                            content = f.read()
                            text_inputs.append({
                                "type": input_type,
                                "content": content
                            })
                            # Store first text input as original for annotation diff
                            if task_type == "annotation" and original_content is None:
                                original_content = content
                    except Exception as e:
                        print(f"Warning: Could not read {input_type} file: {e}")
        
        # Generate response
        try:
            # Use annotation-specific prompt formatting for annotation tasks
            if task_type == "annotation":
                output_format = task.get("output_format")
                formatted_prompt = runner.format_annotation_prompt(
                    prompt, text_inputs, output_format
                )
                response = runner.generate(
                    prompt=formatted_prompt,
                    image_path=image_path,
                    text_inputs=None,  # Already included in formatted prompt
                    system_prompt=self.config.get("system_prompt")
                )
            else:
                response = runner.generate(
                    prompt=prompt,
                    image_path=image_path,
                    text_inputs=text_inputs,
                    system_prompt=self.config.get("system_prompt")
                )
            
            model_output = response["response"]
            metadata = response["metadata"]
            
            # Track which inputs were actually used
            inputs_used = []
            if image_path:
                inputs_used.append("image")
            inputs_used.extend([t["type"] for t in text_inputs])
            
            metadata["chart_inputs_used"] = {
                "image_path": image_path,
                "text_input_types": [t["type"] for t in text_inputs],
                "inputs_used": inputs_used
            }
            metadata["task_type"] = task_type
            
        except Exception as e:
            print(f"Error generating response: {e}")
            traceback.print_exc()
            model_output = f"Error: {str(e)}"
            metadata = {"error": str(e)}
        
        # Evaluate response
        try:
            evaluator = EvaluatorFactory.create_evaluator(task)
            
            # For annotation tasks, pass original content for diff-based evaluation
            if task_type == "annotation":
                # Pass original content as expected_answers for diff comparison
                evaluation = evaluator.evaluate(model_output, original_content)
            else:
                expected_answers = task.get("expected_answers")
                evaluation = evaluator.evaluate(model_output, expected_answers)
            
            # Apply allow_partial_credit setting
            if not self.evaluation_config.get("allow_partial_credit", True):
                # If partial credit is not allowed, force binary scoring
                if not evaluation.get("correct", False):
                    evaluation["score"] = 0
                else:
                    evaluation["score"] = evaluation.get("max_score", task.get("points", 100))
        
        except Exception as e:
            print(f"Error evaluating response: {e}")
            traceback.print_exc()
            evaluation = {
                "correct": False,
                "score": 0,
                "explanation": f"Evaluation error: {str(e)}",
                "error": str(e)
            }
        
        # Build result
        result = {
            "task_id": task.get("task_id"),
            "task_type": task_type,
            "prompt": prompt,
            "model_output": model_output,
            "expected_answers": task.get("expected_answers") if task_type != "annotation" else None,
            "expected_annotations": task.get("expected_annotations") if task_type == "annotation" else None,
            "evaluation": evaluation,
            "metadata": metadata
        }
        
        # Include raw response if configured
        if self.output_config.get("save_raw_responses", False) and "raw_response" in metadata:
            result["raw_response"] = metadata.get("raw_response")
        
        # Include detailed task info if configured
        if self.output_config.get("save_detailed", True):
            result["task_full"] = task
        
        return result
    
    def run_benchmark(self) -> Dict[str, Any]:
        """
        Run full benchmark with configured runner.
        
        Returns:
            Complete benchmark results
        """
        print("=" * 70)
        print("ChartBench - Chart Understanding Benchmark")
        print("=" * 70)
        
        # Get runner config from config file
        runner_config = self.config.get("runner")
        if not runner_config:
            print("\nError: No runner configuration found in config file!")
            return {"error": "Missing runner configuration"}
        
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
                print(f"Input Formats: all available")
            
            if not runner.is_available():
                print("\nError: Model/service is not available!")
                return {"error": "Model not available"}
        
        except Exception as e:
            print(f"\nError creating runner: {e}")
            traceback.print_exc()
            return {"error": str(e)}
        
        # Store runner for filtering tasks
        self.runner = runner
        
        # Get chart types from config
        benchmark_config = self.config.get("benchmark", {})
        chart_types = benchmark_config.get("chart_types")
        
        # Discover charts
        charts = self.discover_charts(chart_types)
        
        # Apply random seed if specified
        if self.advanced_config.get("random_seed") is not None:
            import random
            random.seed(self.advanced_config["random_seed"])
            if self.advanced_config.get("shuffle_tasks", False):
                random.shuffle(charts)
        
        print(f"\nFound {len(charts)} charts to test")
        
        # Run benchmark
        results = {
            "model_info": runner.get_model_info(),
            "timestamp": datetime.now().isoformat(),
            "input_types": self.input_types if self.input_types else "all",
            "charts_tested": len(charts),
            "chart_results": []
        }
        
        total_score = 0
        max_possible_score = 0
        total_correct = 0
        total_tasks = 0
        
        for i, chart in enumerate(charts):
            chart_id = chart["chart_id"]
            print(f"\n{'='*70}")
            print(f"Chart {i+1}/{len(charts)}: {chart_id} ({chart['chart_type']})")
            print(f"{'='*70}")
            
            # Get tasks for this chart
            tasks = self.discover_tasks(chart_id)
            
            # Shuffle tasks if configured
            if self.advanced_config.get("shuffle_tasks", False):
                import random
                random.shuffle(tasks)
            
            print(f"Tasks: {len(tasks)}")
            
            chart_result = {
                "chart_id": chart_id,
                "chart_type": chart["chart_type"],
                "chart_metadata": chart,
                "task_results": []
            }
            
            for j, task in enumerate(tasks):
                print(f"\n  Task {j+1}/{len(tasks)}: {task['task_id']}")
                
                # Run task
                task_result = self.run_task(runner, task, chart)
                chart_result["task_results"].append(task_result)
                
                # Update statistics
                evaluation = task_result["evaluation"]
                score = evaluation.get("score", 0)
                max_score = evaluation.get("max_score", task.get("points", 100))
                correct = evaluation.get("correct", False)
                
                total_score += score
                max_possible_score += max_score
                total_tasks += 1
                if correct:
                    total_correct += 1
                
                # Show inputs used for this task
                inputs_used = task_result.get("metadata", {}).get("chart_inputs_used", {}).get("inputs_used", [])
                inputs_str = ", ".join(inputs_used) if inputs_used else "none"
                print(f"    Result: {'✓' if correct else '✗'} | Score: {score:.1f}/{max_score} | Inputs: {inputs_str}")
                
                # Verbose output
                if self.evaluation_config.get("verbose", False):
                    print(f"    Output: {task_result['model_output']}")
                    print(f"    Expected: {task_result.get('expected_answers', 'N/A')}")
                    print(f"    Explanation: {evaluation.get('explanation', 'N/A')}")
                else:
                    print(f"    Output: {task_result['model_output'][:100]}...")
            
            results["chart_results"].append(chart_result)
        
        # Calculate overall statistics
        results["summary"] = {
            "total_tasks": total_tasks,
            "total_correct": total_correct,
            "accuracy": total_correct / total_tasks if total_tasks > 0 else 0,
            "total_score": total_score,
            "max_possible_score": max_possible_score,
            "score_percentage": (total_score / max_possible_score * 100) if max_possible_score > 0 else 0
        }
        
        # Print summary
        print("\n" + "=" * 70)
        print("BENCHMARK SUMMARY")
        print("=" * 70)
        print(f"Model: {runner.model_name}")
        print(f"Charts Tested: {len(charts)}")
        print(f"Total Tasks: {total_tasks}")
        print(f"Correct: {total_correct}/{total_tasks} ({results['summary']['accuracy']*100:.1f}%)")
        print(f"Score: {total_score:.1f}/{max_possible_score} ({results['summary']['score_percentage']:.1f}%)")
        
        return results
    
    def save_results(self, results: Dict[str, Any]):
        """
        Save benchmark results to file.
        
        Args:
            results: Results dictionary
        """
        # Use config path
        final_path = self.output_config.get("results_file", "results/benchmark_results.json")
        
        output_file = Path(final_path)
        output_file.parent.mkdir(parents=True, exist_ok=True)
        
        with open(output_file, 'w') as f:
            json.dump(results, f, indent=2)
        
        print(f"\nResults saved to: {final_path}")
    
    def create_summary_report(self, results: Dict[str, Any]):
        """
        Create a human-readable summary report.
        
        Args:
            results: Results dictionary
        """
        final_path = self.output_config.get("summary_file", "results/summary.txt")
        
        summary_file = Path(final_path)
        summary_file.parent.mkdir(parents=True, exist_ok=True)
        
        with open(summary_file, 'w') as f:
            f.write("=" * 70 + "\n")
            f.write("ChartBench - Benchmark Summary Report\n")
            f.write("=" * 70 + "\n\n")
            
            # Model information
            model_info = results.get("model_info", {})
            f.write(f"Model: {model_info.get('model_name', 'Unknown')}\n")
            f.write(f"Type: {model_info.get('model_type', 'Unknown')}\n")
            f.write(f"Supports Vision: {model_info.get('supports_vision', False)}\n")
            f.write(f"Timestamp: {results.get('timestamp', 'Unknown')}\n")
            f.write(f"Input Types: {results.get('input_types', 'all')}\n\n")
            
            # Overall statistics
            summary = results.get("summary", {})
            f.write("=" * 70 + "\n")
            f.write("OVERALL STATISTICS\n")
            f.write("=" * 70 + "\n")
            f.write(f"Charts Tested: {results.get('charts_tested', 0)}\n")
            f.write(f"Total Tasks: {summary.get('total_tasks', 0)}\n")
            f.write(f"Correct: {summary.get('total_correct', 0)}/{summary.get('total_tasks', 0)} ")
            f.write(f"({summary.get('accuracy', 0)*100:.1f}%)\n")
            f.write(f"Score: {summary.get('total_score', 0):.1f}/{summary.get('max_possible_score', 0)} ")
            f.write(f"({summary.get('score_percentage', 0):.1f}%)\n\n")
            
            # Per-chart breakdown
            f.write("=" * 70 + "\n")
            f.write("PER-CHART BREAKDOWN\n")
            f.write("=" * 70 + "\n\n")
            
            for chart_result in results.get("chart_results", []):
                chart_id = chart_result.get("chart_id", "Unknown")
                chart_type = chart_result.get("chart_type", "Unknown")
                tasks = chart_result.get("task_results", [])
                
                correct = sum(1 for t in tasks if t.get("evaluation", {}).get("correct", False))
                total = len(tasks)
                score = sum(t.get("evaluation", {}).get("score", 0) for t in tasks)
                max_score = sum(t.get("evaluation", {}).get("max_score", 0) for t in tasks)
                
                f.write(f"Chart: {chart_id} ({chart_type})\n")
                f.write(f"  Tasks: {correct}/{total} correct ({correct/total*100 if total > 0 else 0:.1f}%)\n")
                f.write(f"  Score: {score:.1f}/{max_score} ({score/max_score*100 if max_score > 0 else 0:.1f}%)\n\n")
                
                # Task details
                for task in tasks:
                    task_id = task.get("task_id", "Unknown")
                    evaluation = task.get("evaluation", {})
                    correct = evaluation.get("correct", False)
                    score = evaluation.get("score", 0)
                    max_score = evaluation.get("max_score", 0)
                    
                    f.write(f"    {task_id}: ")
                    f.write(f"{'✓' if correct else '✗'} {score:.1f}/{max_score}\n")
                
                f.write("\n")
            
        
        print(f"Summary report saved to: {final_path}")


def main():
    """Main entry point."""
    parser = argparse.ArgumentParser(
        description="ChartBench - Benchmark LLMs on chart understanding"
    )
    
    parser.add_argument(
        "--config",
        type=str,
        required=True,
        help="Path to YAML configuration file"
    )
    
    args = parser.parse_args()
    
    # Initialize benchmark
    bench = ChartBench(args.config)
    
    # Run benchmark
    results = bench.run_benchmark()
    
    # Save results
    if "error" not in results:
        bench.save_results(results)
        
        # Create summary report if configured
        if bench.output_config.get("create_summary", True):
            bench.create_summary_report(results)
    
    return 0 if "error" not in results else 1


if __name__ == "__main__":
    sys.exit(main())


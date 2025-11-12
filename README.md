# ChartBench - LLM Chart Understanding Benchmark

A comprehensive benchmark dataset for evaluating Large Language Models (LLMs) and their understanding of charts and data visualizations.

### Key Features

- **Multiple Chart Types**: Simple (bar, scatter, line) to complex (sankey, treemap, network graphs)
- **Multiple Input Formats**: Raster images (PNG), vector graphics (SVG), source code (Vega-Lite, D3)
- **Diverse Task Types**: 
  - Chart type identification
  - Value extraction
  - Comparison and ranking
  - Trend analysis
  - Reasoning about data
- **Flexible Evaluation**: Multiple evaluation methods (exact match, numeric, fuzzy, semantic)
- **Model Support**: Text-only, vision models, multimodal, thinking models
- **Extensible Architecture**: Easy to add new charts, tasks, evaluators, and model adapters

## Quick Start

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd ChartBench

# Install dependencies with Poetry
poetry install
```

### Running a Benchmark

```bash
# Run with Ollama (vision model)
python chartbench.py --model llama3.2-vision --runner-type ollama

# Run with OpenAI GPT-4 Vision
export OPENAI_API_KEY=your-api-key
python chartbench.py --config config.yaml  # Configure with type: openai

# Run with specific chart types
python chartbench.py --model llama3.2-vision --chart-types bar_chart scatter_plot

# Save results to custom location
python chartbench.py --model llama3.2-vision --output results/my_results.json
```

## Architecture

### Directory Structure

```
ChartBench/
├── chartbench.py              # Main CLI script
├── chartbench/                # Main package (code)
│   ├── evaluators/            # Evaluation logic
│   │   ├── base_evaluator.py
│   │   ├── exact_match_evaluator.py
│   │   ├── numeric_match_evaluator.py
│   │   ├── fuzzy_match_evaluator.py
│   │   ├── semantic_match_evaluator.py
│   │   └── ...
│   └── runners/              # Model adapters
│       ├── base_runner.py
│       └── adapters/
│           ├── ollama.py
│           ├── openai.py
│           └── ...
├── datasets/                  # Data only (not code)
│   ├── simple-charts/         # Simple chart dataset
│   │   ├── charts/            # Chart files and metadata
│   │   │   ├── barchart-1/
│   │   │   │   ├── data.csv
│   │   │   │   ├── metadata.json
│   │   │   │   ├── render.png
│   │   │   │   ├── render.svg
│   │   │   │   └── spec.vegalite.json
│   │   │   └── ...
│   │   └── tasks/            # Task definitions
│   │       ├── barchart-1/
│   │       │   ├── t01_charttype_id.json
│   │       │   ├── t02_value_read.json
│   │       │   ├── t03_comparison.json
│   │       │   └── ...
│   │       └── ...
│   ├── complex-charts/...        # Complex chart dataset
│   ├── advanced-charts/...       # Advanced chart dataset
│   ├── docs/...                  # Documentation
│   └── leaderboards/...          # Model comparisons
├── tests/...                     # Test suite
└── results/...                   # Benchmark results
```

## Adding New Components

### Adding a New Chart

1. Create directory: `datasets/simple-charts/charts/mychart-1/`
2. Add required files:
   - `data.csv` - Chart data
   - `metadata.json` - Chart metadata
   - `render.png` - Visual rendering
   - `spec.vegalite.json` - Specification (optional)
   - `render.svg` - SVG rendering (optional)
   - `code.d3.js` - D3 code (optional)
   - `code.ggplot2.r` - ggplot2 code (optional)

3. Create tasks: `datasets/simple-charts/tasks/mychart-1/`
   - `t01_*.json` - Task definitions
   - `t02_*.json` - Task definitions
   - `t03_*.json` - Task definitions
   - `t04_*.json` - Task definitions

### Adding a New Evaluator

```python
from chartbench.evaluators.base_evaluator import BaseEvaluator, EvaluatorFactory

class MyEvaluator(BaseEvaluator):
    def evaluate(self, model_output, expected_answer):
        # Your evaluation logic
        return self.format_result(
            correct=True,
            score=10,
            explanation="Test evaluation",
            partial_credit=1.0
        )

EvaluatorFactory.register_evaluator("my_method", MyEvaluator)
```

### Adding a New Runner

```python
from chartbench.runners.base_runner import BaseRunner, RunnerFactory

class MyRunner(BaseRunner):
    def generate(self, prompt, image_path=None, system_prompt=None):
        # Your model inference logic
        return {
            "response": model_output,
            "raw_response": raw,
            "metadata": metadata
        }
    
    def is_available(self):
        # Check if service is available
        return True

RunnerFactory.register_runner("my_service", MyRunner)
```

## Results Format

Results are saved as JSON with the following structure:

```json
{
  "model_info": {
    "model_name": "llama3.2-vision",
    "model_type": "vision",
    "supports_vision": true
  },
  "timestamp": "2024-01-01T12:00:00",
  "charts_tested": 10,
  "chart_results": [
    {
      "chart_id": "barchart-1",
      "chart_type": "bar_chart",
      "task_results": [
        {
          "task_id": "t01_charttype_id",
          "model_output": "bar chart",
          "evaluation": {
            "correct": true,
            "score": 10,
            "max_score": 10
          }
        }
      ]
    }
  ],
  "summary": {
    "total_tasks": 40,
    "total_correct": 35,
    "accuracy": 0.875,
    "total_score": 850,
    "max_possible_score": 1000,
    "score_percentage": 85.0
  }
}
```

# AnnoBench - LLM Chart Understanding Benchmark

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


```bash
docker run -d -e HOST_UID="$(id -u)" -e HOST_GID="$(id -g)" --name annobench -p 6570:3000 -v <results_dir>:/app/results annobench
```

## Architecture

### Directory Structure

```
AnnoBench/
├── annobench.py              # Main CLI script
├── annobench/                # Main package (code)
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
from annobench.evaluators.base_evaluator import BaseEvaluator, EvaluatorFactory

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
from annobench.runners.base_runner import BaseRunner, RunnerFactory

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

### Adding a New Model Provider

Model providers live in `annobench/models/`. Each provider is used for running benchmarks and as a VLM judge. Once registered, it appears automatically in the webapp (Settings and VLM Judge modal).

1. **Create a new module** in `annobench/models/`, e.g. `myprovider.py`.

2. **Implement the adapter** by subclassing `LLMModel` from `annobench.models.base`:
   - `name` (property): model identifier
   - `supports_vision` (property): whether the model accepts image inputs
   - `generate_text(prompt, *, images=..., system_prompt=..., temperature=..., max_tokens=...)` → `ModelResponse`
   - `is_available()` → `bool`
   - Optionally override `supports_image_generation` and `generate_image` for image-generation providers.

3. **Register with the factory and provider registry** at the bottom of the file:

```python
from . import ModelFactory, ProviderRegistry  # noqa: E402

ModelFactory.register("myprovider", MyProviderModel)

ProviderRegistry.register(
    "myprovider",
    {
        "label": "My Provider",                    # Display name in UI
        "default_model": "my-model-v1",
        "api_key_env": "MYPROVIDER_API_KEY",       # Env var for API key (or None)
        "api_key_placeholder": "sk-...",
        "base_url_placeholder": "https://api.myprovider.com",
        "api_key_docs_url": "https://myprovider.com/keys",  # or None
        "models": [
            {"value": "my-model-v1", "label": "My Model v1", "vision": False},
            {"value": "my-vision", "label": "My Vision", "vision": True},
        ],
        "image_generation_models": None,            # or [{"value": "...", "label": "..."}]
        "default_image_generation_model": None,
    },
)
```

4. **Import the module** in `annobench/models/__init__.py` so it loads on startup:

```python
from . import myprovider as _myprovider  # noqa: E402, F401
```

After restarting the API, the new provider appears in Settings and in the VLM Judge modal. No frontend changes are required. See `annobench/models/dummy.py` for a minimal example.

# AnnoBench

AnnoBench is a benchmark and analysis workbench for evaluating how multimodal language models understand and modify charts. It combines a Python/FastAPI evaluation backend, a SvelteKit analysis UI, reusable model adapters, and datasets covering raster, SVG, Vega, Vega-Lite, D3, and ggplot2 inputs.

## Highlights

- 400+ charts across Vega-Lite, Vega, D3, and professional chart collections
- 600+ question-answering and annotation tasks
- OpenAI, Anthropic, Google, OpenRouter, LiteLLM, and Ollama model adapters
- Exact, numeric, fuzzy, semantic, manual, and VLM-judge evaluation
- Batch runs, live progress, cost estimates, error review, and reruns
- Agreement analysis, faceted score visualizations, and ReVISit import/export
- Raster and code-generation workflows with visual diffs

## Quick start

### Docker

Build and start the complete application on <http://localhost:6570>:

```bash
cp .env.example .env   # optional; edit provider keys or HOST_UID/HOST_GID
HOST_UID="$(id -u)" HOST_GID="$(id -g)" docker compose up --build
```

`docker compose` merges `docker-compose.override.yaml`, which publishes port 6570 and bind-mounts `./results`. The container runs nginx, the SvelteKit server, and FastAPI. Its health check verifies both the frontend and `/api/health`.

### Local development

Prerequisites:

- Python 3.12 or newer
- [uv](https://docs.astral.sh/uv/)
- Node.js 22 or newer
- pnpm 12.6.0

Install and start the API:

```bash
uv sync --frozen --group dev
uv run playwright install chromium
uv run python api.py
```

In a second terminal, start the web app:

```bash
cd webapp
pnpm install --frozen-lockfile
pnpm dev
```

Open <http://localhost:5173>. The development frontend connects to the API at <http://localhost:8000> by default.

## Configuration

Provider keys can be entered in the Settings page or supplied through their standard environment variables:

| Provider | Environment variable |
| --- | --- |
| OpenAI | `OPENAI_API_KEY` |
| Anthropic | `ANTHROPIC_API_KEY` |
| Google | `GEMINI_API_KEY` |
| OpenRouter | `OPENROUTER_API_KEY` |
| LiteLLM | `LITELLM_API_KEY`; proxy URL via `LITELLM_BASE_URL` (default `http://localhost:4000`) |
| Ollama | No key; configure the base URL |

Useful application variables:

| Variable | Purpose | Default |
| --- | --- | --- |
| `ANNOBENCH_CORS_ORIGINS` | Comma-separated browser origins allowed to call FastAPI directly | `http://localhost:5173,http://127.0.0.1:5173` |
| `VITE_API_BASE` | Frontend API URL | `http://localhost:8000` in development, `/api` in production |
| `HOST_UID`, `HOST_GID` | Make container result files writable by the host user | Container root user |

Do not commit API keys. Local `.env` files and `config.local.yaml` are ignored. Copy `.env.example` to `.env` for local Compose, or set the same variables in a hosted platform's UI.

## Deploying on a Docker-Compose PaaS

A platform that builds this repository as a Docker Compose app and fronts it with a managed reverse proxy can deploy AnnoBench without publishing host ports.

1. Connect the GitHub repository as a Docker Compose resource.
2. Point the platform at `/docker-compose.yaml`.
3. Expose the app on a domain. `SERVICE_FQDN_ANNOBENCH_3000` in that file is a magic variable: platforms that recognize it generate a domain and wire their reverse proxy (HTTPS and WebSocket upgrade) to container port 3000. Otherwise, add a manual domain route to port 3000.
4. Set any provider keys you want available at startup (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `GOOGLE_API_KEY`, `OPENROUTER_API_KEY`, or `LITELLM_API_KEY`) in the platform UI. Set `LITELLM_BASE_URL` when the LiteLLM proxy is not at `http://localhost:4000`. Keys can also be entered later on the Settings page. Set `ANNOBENCH_CORS_ORIGINS` only when a browser calls FastAPI directly; traffic through the included nginx proxy is same-origin.
5. Deploy. The image `HEALTHCHECK` probes `/` and `/api/health` and can gate rollout.

Benchmark results persist in the `annobench-results` volume mounted at `/app/results`, so a redeploy of the same stack keeps them. The app does not use a database.

Local `docker compose up` also loads `docker-compose.override.yaml`, which publishes `${APP_PORT:-6570}` and bind-mounts `./results`. A platform that loads the base file with an explicit `-f` does not apply that override.

## Development checks

Run the backend suite:

```bash
uv run pytest
```

Run all frontend checks:

```bash
cd webapp
pnpm check
pnpm lint
pnpm build
```

Both lockfiles are committed. Use `uv lock --upgrade` and `pnpm update --latest` for intentional dependency refreshes, then run the checks above.

## Project layout

```text
AnnoBench/
├── annobench/                 # Core Python package
│   ├── evaluators/            # Automated, manual, and VLM judging
│   ├── models/                # Model-provider adapters and registry
│   ├── renderers/             # D3, SVG, Vega, Vega-Lite, ggplot2 rendering
│   ├── dataset_manager.py     # Dataset discovery and validation
│   ├── result_manager.py      # Result persistence and aggregation
│   ├── run_manager.py         # Background benchmark orchestration
│   └── task_executor.py       # Prompt, render, and evaluation pipeline
├── datasets/                  # Versioned benchmark datasets
├── docker/                    # nginx and supervisord configuration
├── docker-compose.yaml        # Proxy-first Compose file for hosted deploys
├── docker-compose.override.yaml
├── .env.example               # Documented Compose variables
├── results/                   # Generated benchmark output
├── scripts/                   # Dataset and result maintenance tools
├── tests/                     # Python test suite
├── webapp/                    # SvelteKit frontend
├── api.py                     # FastAPI application
├── Dockerfile                 # Production multi-stage image
├── pyproject.toml             # Python metadata and dependencies
└── uv.lock                    # Reproducible Python dependency lock
```

FastAPI exposes interactive API documentation at <http://localhost:8000/docs> during local development.

## Adding a chart or task

Each dataset has `charts/`, `tasks/`, and a top-level `metadata.json`. A chart directory contains its metadata and one or more supported representations, for example:

```text
datasets/my-dataset/
├── metadata.json
├── charts/my-chart/
│   ├── metadata.json
│   ├── render.png
│   ├── vector.svg
│   ├── spec.json
│   └── data.csv
└── tasks/my-chart/
    ├── t01_identify.json
    └── t02_annotate.json
```

Use an existing dataset in `datasets/vega` or `datasets/vega-lite` as the schema reference. Dataset validation errors are surfaced by the API and the Errors page.

## Adding a model provider

Create an `LLMModel` subclass in `annobench/models/`, register it with both `ModelFactory` and `ProviderRegistry`, and import the module from `annobench/models/__init__.py`. Registered providers automatically appear in Settings and the VLM Judge dialog.

```python
from . import ModelFactory, ProviderRegistry

ModelFactory.register("myprovider", MyProviderModel)
ProviderRegistry.register(
    "myprovider",
    {
        "label": "My Provider",
        "default_model": "my-model",
        "api_key_env": "MYPROVIDER_API_KEY",
        "models": [
            {"value": "my-model", "label": "My Model", "vision": True},
        ],
    },
)
```

Add unit tests for request construction, token usage, image handling, and error behavior under `tests/models/`.

## Adding an evaluator

Subclass `BaseEvaluator`, return results through `format_result`, and register the implementation:

```python
from annobench.evaluators.base_evaluator import BaseEvaluator, EvaluatorFactory


class MyEvaluator(BaseEvaluator):
    def evaluate(self, model_output, expected_answer):
        return self.format_result(
            correct=True,
            score=1.0,
            explanation="Matched the expected answer",
        )


EvaluatorFactory.register_evaluator("my_method", MyEvaluator)
```

## Maintenance notes

- Benchmark outputs are intentionally kept outside the Docker image and should be mounted at `/app/results`.
- D3 rendering requires the Playwright Chromium browser. ggplot2 rendering additionally requires an R installation on the host.
- Production CORS should list only the domains that call FastAPI directly. Requests routed through the included nginx proxy are same-origin and need no extra CORS origin.
- Dataset and result files make this repository large. If growth continues, consider Git LFS or publishing versioned dataset artifacts separately from the application source.

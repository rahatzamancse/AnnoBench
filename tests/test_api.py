"""Tests for lightweight API infrastructure."""

import asyncio

from api import _cors_origins, app, health


def test_health_endpoint():
    assert str(app.url_path_for("health")) == "/health"

    assert asyncio.run(health()) == {"status": "ok"}


def test_cors_origins_from_environment(monkeypatch):
    monkeypatch.setenv(
        "ANNOBENCH_CORS_ORIGINS",
        "https://bench.example.com, https://review.example.com ",
    )

    assert _cors_origins() == [
        "https://bench.example.com",
        "https://review.example.com",
    ]


def test_vlm_config_keeps_vision_flag():
    from api import LLMConfig, _build_vlm_config_dict

    config = LLMConfig(
        provider="openrouter",
        model_name="openai/gpt-4o",
        supports_vision=True,
    )
    built = _build_vlm_config_dict(config, "sk-or-test")
    assert built["supports_vision"] is True
    assert built["type"] == "openrouter"
    assert built["api_key"] == "sk-or-test"


def test_provider_models_rejects_static_catalog():
    from fastapi.testclient import TestClient

    response = TestClient(app).post("/providers/openai/models", json={})
    assert response.status_code == 400


def test_provider_models_and_raster_pricing(monkeypatch):
    from fastapi.testclient import TestClient

    from annobench.models.openrouter import OpenRouterModel

    def list_models(cls, api_key, base_url):
        assert api_key == "sk-or-test"
        return [{"value": "openai/gpt-4o", "label": "GPT-4o", "vision": True}]

    def list_raster_models(cls, api_key, base_url):
        raise RuntimeError("image catalog down")

    monkeypatch.setattr(OpenRouterModel, "list_models", classmethod(list_models))
    monkeypatch.setattr(OpenRouterModel, "list_raster_models", classmethod(list_raster_models))

    client = TestClient(app)
    listed = client.post("/providers/openrouter/models", json={"api_key": "sk-or-test"})
    assert listed.status_code == 200
    body = listed.json()
    assert body["models"][0]["value"] == "openai/gpt-4o"
    assert body["raster_generation_models"] == []

    def pricing(cls, model, api_key, base_url):
        return {"high": {"1024x1024": 0.04}}

    monkeypatch.setattr(OpenRouterModel, "raster_model_pricing", classmethod(pricing))
    priced = client.post(
        "/providers/openrouter/raster-pricing",
        json={"model": "google/gemini-2.5-flash-image", "api_key": "sk-or-test"},
    )
    assert priced.status_code == 200
    assert priced.json()["pricing"]["high"]["1024x1024"] == 0.04


def test_provider_models_upstream_failure(monkeypatch):
    from fastapi.testclient import TestClient

    from annobench.models.openrouter import OpenRouterModel

    def list_models(cls, api_key, base_url):
        raise RuntimeError("gateway down")

    monkeypatch.setattr(OpenRouterModel, "list_models", classmethod(list_models))
    response = TestClient(app).post("/providers/openrouter/models", json={})
    assert response.status_code == 502


def test_resolve_api_key_uses_provider_registry(monkeypatch):
    from annobench.run_manager import _resolve_api_key

    monkeypatch.setenv("OPENROUTER_API_KEY", "sk-or-env")
    assert _resolve_api_key({"provider": "openrouter"}) == "sk-or-env"
    assert _resolve_api_key({"provider": "openrouter", "api_key": "explicit"}) == "explicit"
    monkeypatch.setenv("LITELLM_API_KEY", "sk-proxy")
    assert _resolve_api_key({"type": "litellm"}) == "sk-proxy"

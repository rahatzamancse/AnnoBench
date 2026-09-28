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

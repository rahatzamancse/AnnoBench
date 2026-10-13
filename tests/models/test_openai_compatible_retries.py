"""
Tests for provider error handling in OpenAI-compatible gateways.
"""

import httpx
import pytest
from openai import APIStatusError

from annobench.models import ProviderAccountError
from annobench.models import openai_compatible
from annobench.models.openai_compatible import call_with_retries


def _status_error(status: int, error: dict, headers: dict | None = None) -> APIStatusError:
    request = httpx.Request("POST", "https://openrouter.ai/api/v1/chat/completions")
    response = httpx.Response(status, headers=headers or {}, request=request)
    return APIStatusError(f"Error code: {status}", response=response, body={"error": error})


@pytest.fixture
def sleeps(monkeypatch):
    calls: list[float] = []
    monkeypatch.setattr(openai_compatible.time, "sleep", calls.append)
    return calls


def _failing(errors: list[Exception], result: str = "ok"):
    def fn():
        if errors:
            raise errors.pop(0)
        return result

    return fn


def test_in_flight_limit_waits_for_retry_after(sleeps):
    err = _status_error(
        402,
        {"message": "in-flight budget", "metadata": {"reason": "in_flight_budget_exhausted", "headers": {"Retry-After": "120"}}},
    )
    assert call_with_retries(_failing([err]), label="m") == "ok"
    assert sleeps == [120.0]


def test_rate_limit_backs_off(sleeps):
    errors = [_status_error(429, {"message": "slow down"}), _status_error(503, {"message": "busy"})]
    assert call_with_retries(_failing(errors), label="m") == "ok"
    assert sleeps == [5.0, 10.0]


@pytest.mark.parametrize(
    "status, error",
    [
        (401, {"message": "bad key"}),
        (402, {"message": "This request requires more credits, can only afford 100"}),
        (403, {"message": "age check", "metadata": {"missing_attestation_types": ["age_18_plus"]}}),
        (403, {"message": "Provider returned error", "metadata": {"provider_error_code": "user_blocked"}}),
    ],
)
def test_account_errors_are_not_retried(sleeps, status, error):
    with pytest.raises(ProviderAccountError):
        call_with_retries(_failing([_status_error(status, error)]), label="m")
    assert sleeps == []


def test_other_client_errors_propagate(sleeps):
    with pytest.raises(APIStatusError):
        call_with_retries(_failing([_status_error(400, {"message": "bad request"})]), label="m")
    assert sleeps == []


def test_gives_up_after_max_wait(sleeps, monkeypatch):
    monkeypatch.setattr(openai_compatible, "MAX_RETRY_WAIT_SECONDS", 10.0)
    errors = [_status_error(429, {"message": "slow"}) for _ in range(5)]
    with pytest.raises(APIStatusError):
        call_with_retries(_failing(errors), label="m")
    assert sleeps == [5.0]

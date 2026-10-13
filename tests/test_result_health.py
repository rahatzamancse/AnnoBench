"""
Tests for failure classification of stored task results.
"""

from annobench.result_health import (
    BAD_FORMAT,
    EMPTY_OUTPUT,
    INPUT_RENDER,
    INPUT_TOO_LARGE,
    MISSING,
    PROVIDER_ACCOUNT,
    PROVIDER_RATE_LIMIT,
    REFUSED,
    RENDER_INFRA,
    RENDER_MODEL,
    RERUN_CATEGORIES,
    TRUNCATED,
    classify_entry,
    entry_error_message,
    is_reusable,
)


def _entry(*, error=None, md_error=None, model_output="<svg/>", **metadata):
    if md_error:
        metadata["error"] = md_error
    return {
        "model_info": {"config": {"max_tokens": 16384}},
        "result": {
            "model_output": model_output,
            "metadata": metadata,
            "evaluation": {"error": error} if error else {},
        },
    }


def test_healthy_entry():
    entry = _entry(output_tokens=900)
    assert classify_entry(entry) is None
    assert is_reusable(entry)


def test_missing_entry():
    assert classify_entry(None) == MISSING


def test_metadata_only_provider_errors():
    attestation = _entry(md_error="Error code: 403 - {'metadata': {'missing_attestation_types': ['age']}} attestation")
    in_flight = _entry(md_error="Error code: 402 - in-flight credit reservation exceeded")
    assert classify_entry(attestation) == PROVIDER_ACCOUNT
    assert classify_entry(in_flight) == PROVIDER_RATE_LIMIT
    assert not is_reusable(attestation)
    assert entry_error_message(in_flight).startswith("Error code: 402")


def test_input_too_large_is_not_retried():
    entry = _entry(error="Error code: 400 - input_too_large")
    assert classify_entry(entry) == INPUT_TOO_LARGE


def test_truncation_from_token_budget():
    entry = _entry(error="bad_format: no code block", output_tokens=16384)
    assert classify_entry(entry) == TRUNCATED
    assert classify_entry(_entry(output_tokens=200, truncated=True, output_render_error="unclosed tag")) == TRUNCATED
    assert entry_error_message(_entry(output_tokens=16384, output_render_error="x")) == (
        "truncated: output reached max_tokens (16384)"
    )


def test_bad_format_vs_empty_output():
    assert classify_entry(_entry(error="bad_format: no code", model_output="prose only")) == BAD_FORMAT
    assert classify_entry(_entry(error="bad_format: no code", model_output="  ")) == EMPTY_OUTPUT


def test_zero_token_output_is_a_refusal_and_not_retried():
    entry = _entry(error="bad_format: no code", model_output="", output_tokens=0)
    assert classify_entry(entry) == REFUSED
    assert REFUSED not in RERUN_CATEGORIES
    assert not is_reusable(entry)


def test_blocked_user_is_an_account_error():
    error = "Error code: 403 - {'metadata': {'provider_error_code': 'user_blocked'}}"
    assert classify_entry(_entry(error=error)) == PROVIDER_ACCOUNT


def test_render_errors():
    assert classify_entry(_entry(output_render_error="Rendering error: File not found: data/x.csv")) == RENDER_INFRA
    assert classify_entry(_entry(output_render_error="Rendering error: x is not defined")) == RENDER_MODEL
    assert classify_entry(_entry(input_render_errors={"d3": "Unexpected token '.'"})) == INPUT_RENDER
    assert classify_entry(_entry(input_render_errors={"d3": "Timeout 30000ms exceeded"})) == RENDER_INFRA

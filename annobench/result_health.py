"""
Failure classification for stored task results.

Every stored entry is either healthy (``None``) or falls into one failure
category. The category decides what fixes it:

- ``RERUN_CATEGORIES``: the model must be called again.
- ``RERENDER_CATEGORIES``: the stored model output is fine; only rendering
  failed, so re-rendering it is enough.
- everything else is a genuine model failure (or an impossible task) and is
  kept as the benchmark result. ``REFUSED`` (no output tokens at all, i.e. the
  provider's content filter) is never retried: repeated refusals get accounts
  blocked.
"""

import re
from typing import Any

PROVIDER_ACCOUNT = "provider_account"
PROVIDER_RATE_LIMIT = "provider_rate_limit"
PROVIDER_ERROR = "provider_error"
INPUT_TOO_LARGE = "input_too_large"
EXECUTION_ERROR = "execution_error"
TRUNCATED = "truncated"
EMPTY_OUTPUT = "empty_output"
REFUSED = "refused"
BAD_FORMAT = "bad_format"
INPUT_RENDER = "input_render"
RENDER_INFRA = "render_infra"
RENDER_MODEL = "render_model"
MISSING = "missing"

CATEGORIES = (
    MISSING,
    PROVIDER_ACCOUNT,
    PROVIDER_RATE_LIMIT,
    PROVIDER_ERROR,
    INPUT_TOO_LARGE,
    EXECUTION_ERROR,
    TRUNCATED,
    EMPTY_OUTPUT,
    REFUSED,
    BAD_FORMAT,
    INPUT_RENDER,
    RENDER_INFRA,
    RENDER_MODEL,
)

RERUN_CATEGORIES = frozenset({
    MISSING,
    PROVIDER_ACCOUNT,
    PROVIDER_RATE_LIMIT,
    PROVIDER_ERROR,
    EXECUTION_ERROR,
    TRUNCATED,
    EMPTY_OUTPUT,
    INPUT_RENDER,
})
RERENDER_CATEGORIES = frozenset({RENDER_INFRA})

# Categories whose message belongs in ``evaluation.error`` so the entry counts
# as an error in summaries and is never reused by later runs.
ERROR_CATEGORIES = frozenset({
    PROVIDER_ACCOUNT,
    PROVIDER_RATE_LIMIT,
    PROVIDER_ERROR,
    INPUT_TOO_LARGE,
    EXECUTION_ERROR,
    TRUNCATED,
    EMPTY_OUTPUT,
    REFUSED,
    BAD_FORMAT,
})

_STATUS_RE = re.compile(r"Error code: (\d{3})")

# Rendering failures caused by the rendering environment rather than the code.
_INFRA_RENDER_MARKERS = (
    "File not found",
    "Permission denied",
    "Timeout",
    "Executable doesn't exist",
    "not installed",
    "is not available",
)


def _provider_category(error: str) -> str:
    if "input_too_large" in error or "context window" in error or "context length" in error:
        return INPUT_TOO_LARGE
    match = _STATUS_RE.search(error)
    if not match:
        return EXECUTION_ERROR
    status = int(match.group(1))
    if status == 402 and "in-flight" in error:
        return PROVIDER_RATE_LIMIT
    if status in (401, 402) or (status == 403 and ("attestation" in error or "user_blocked" in error)):
        return PROVIDER_ACCOUNT
    if status in (408, 409, 429) or status >= 500:
        return PROVIDER_RATE_LIMIT
    return PROVIDER_ERROR


def hit_token_limit(entry: dict[str, Any]) -> bool:
    """Whether generation stopped at the max_tokens budget."""
    md = (entry.get("result") or {}).get("metadata") or {}
    if md.get("truncated"):
        return True
    budget = md.get("max_tokens") or ((entry.get("model_info") or {}).get("config") or {}).get("max_tokens")
    output_tokens = md.get("output_tokens") or 0
    return bool(budget) and output_tokens >= budget


def token_budget(entry: dict[str, Any]) -> int | None:
    """max_tokens the entry was generated with."""
    md = (entry.get("result") or {}).get("metadata") or {}
    return md.get("max_tokens") or ((entry.get("model_info") or {}).get("config") or {}).get("max_tokens")


def is_infra_render_error(message: str) -> bool:
    return any(marker in message for marker in _INFRA_RENDER_MARKERS)


def classify_entry(entry: dict[str, Any] | None) -> str | None:
    """Failure category of a stored task-result entry, or None when healthy."""
    if entry is None:
        return MISSING
    result = entry.get("result") or {}
    evaluation = result.get("evaluation") or {}
    md = result.get("metadata") or {}
    error = str(evaluation.get("error") or md.get("error") or "")

    if error.startswith("truncated") or (hit_token_limit(entry) and (error or md.get("output_render_error"))):
        return TRUNCATED
    if error.startswith("bad_format"):
        if (result.get("model_output") or "").strip():
            return BAD_FORMAT
        return REFUSED if md.get("output_tokens") == 0 else EMPTY_OUTPUT
    if error:
        return _provider_category(error)

    input_errors = md.get("input_render_errors") or {}
    if input_errors:
        if all(is_infra_render_error(str(m)) for m in input_errors.values()):
            return RENDER_INFRA
        return INPUT_RENDER

    render_error = md.get("output_render_error")
    if render_error:
        return RENDER_INFRA if is_infra_render_error(str(render_error)) else RENDER_MODEL
    return None


def entry_error_message(entry: dict[str, Any]) -> str | None:
    """Message to store in ``evaluation.error`` for entries that should count as errors."""
    category = classify_entry(entry)
    if category not in ERROR_CATEGORIES:
        return None
    result = entry.get("result") or {}
    evaluation = result.get("evaluation") or {}
    md = result.get("metadata") or {}
    if evaluation.get("error"):
        return str(evaluation["error"])
    if md.get("error"):
        return str(md["error"])
    return f"truncated: output reached max_tokens ({token_budget(entry)})"


def is_reusable(entry: dict[str, Any]) -> bool:
    """Whether a new run with the same config may reuse this entry instead of calling the model."""
    category = classify_entry(entry)
    return category not in RERUN_CATEGORIES and category not in RERENDER_CATEGORIES and category not in ERROR_CATEGORIES

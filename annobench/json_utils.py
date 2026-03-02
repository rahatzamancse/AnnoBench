"""
JSON Utilities for AnnoBench.

Provides unified loading for JSON variants (JSON, HJSON, JSONC, JSON5).
"""

import json
from pathlib import Path
from typing import Any

import hjson
import json5


class JSONParseError(Exception):
    """Raised when all JSON parsers fail to parse a file."""
    pass


def load_json_file(file_path: Path | str) -> Any:
    """
    Load a JSON file, supporting JSON, HJSON, JSONC, and JSON5 formats.
    
    The function tries parsers in order of compatibility:
    1. json5 - handles JSON, JSON5, and JSONC (comments, trailing commas)
    2. hjson - handles HJSON format
    3. standard json - fallback for strict JSON
    
    Args:
        file_path: Path to the JSON file.
    
    Returns:
        Parsed JSON content.
    
    Raises:
        FileNotFoundError: If the file does not exist.
        JSONParseError: If all parsers fail to parse the file.
    """
    file_path = Path(file_path)
    
    if not file_path.exists():
        raise FileNotFoundError(f"File not found: {file_path}")
    
    content = file_path.read_text(encoding="utf-8")
    
    # Try stdlib json first (>1000x faster than json5), fall back for
    # JSONC/JSON5/HJSON only when standard parsing fails.
    try:
        return json.loads(content)
    except json.JSONDecodeError:
        pass
    
    parsers = [
        ("json5", json5.loads),
        ("hjson", hjson.loads),
    ]
    
    errors = []
    for name, parser in parsers:
        try:
            return parser(content)
        except Exception as e:
            errors.append(f"{name}: {e}")
    
    raise JSONParseError(
        f"Failed to parse {file_path} with any JSON parser:\n" +
        "\n".join(f"  - {err}" for err in errors)
    )


# Supported JSON file extensions
JSON_EXTENSIONS = frozenset({".json", ".json5", ".hjson", ".jsonc"})


def is_json_file(file_path: Path | str) -> bool:
    """
    Check if a file has a JSON-compatible extension.
    
    Args:
        file_path: Path to check.
    
    Returns:
        True if the file has a JSON-compatible extension.
    """
    return Path(file_path).suffix.lower() in JSON_EXTENSIONS


def find_json_files(directory: Path | str) -> list[Path]:
    """
    Find all JSON-compatible files in a directory.
    
    Args:
        directory: Directory to search.
    
    Returns:
        Sorted list of JSON file paths.
    """
    directory = Path(directory)
    if not directory.exists():
        return []
    
    files = []
    for ext in JSON_EXTENSIONS:
        files.extend(directory.glob(f"*{ext}"))
    
    return sorted(set(files))

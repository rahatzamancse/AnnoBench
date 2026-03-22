#!/usr/bin/env bash
set -euo pipefail

RUNS_DIR="$(cd "$(dirname "$0")/.." && pwd)/results/runs"

if [[ $# -ne 2 ]]; then
  echo "Usage: $0 <old_name> <new_name>" >&2
  exit 1
fi

old="$1"
new="$2"
old_file="$RUNS_DIR/${old}.json"
new_file="$RUNS_DIR/${new}.json"

if [[ ! -f "$old_file" ]]; then
  echo "Error: run '$old' not found at $old_file" >&2
  exit 1
fi

if [[ -f "$new_file" ]]; then
  echo "Error: run '$new' already exists at $new_file" >&2
  exit 1
fi

sed -i "s|\"run_id\": \"${old}\"|\"run_id\": \"${new}\"|" "$old_file"
mv "$old_file" "$new_file"

echo "Renamed run '$old' -> '$new'"

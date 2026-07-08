#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

engine="${CONTAINER_ENGINE:-docker}"
if ! command -v "$engine" >/dev/null 2>&1; then
  echo "Container engine not found: $engine" >&2
  echo "Install Docker or set CONTAINER_ENGINE to a compatible command." >&2
  exit 1
fi

"$engine" run --rm \
  --user "$(id -u):$(id -g)" \
  -e HOME=/tmp/agentport-home \
  -v "$PWD:/work" \
  -w /work \
  node:22-bookworm \
  bash -lc 'mkdir -p "$HOME" && git config --global --add safe.directory /work && bash scripts/public-beta-ci.sh'

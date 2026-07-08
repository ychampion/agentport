#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

node_major="$(node -p "process.versions.node.split('.')[0]")"
if [[ "$node_major" != "22" ]]; then
  echo "Public beta gate requires Node 22; found $(node --version)." >&2
  exit 1
fi

npm ci
npm run release:check
git diff --check

echo "AgentPort public beta gate passed."

# Changelog

All notable changes to AgentPort will be documented here.

## 0.1.0 - Unreleased

- Added manifest-driven CLI wrapper schema.
- Added safe argv-array executor with cwd jail, path checks, timeouts, output caps, env allowlists, risk labels, and redaction.
- Added commands: `init`, `add`, `validate`, `run`, `test`, `audit`, `docs`, and `serve --stdio`.
- Added minimal MCP stdio server for `initialize`, `tools/list`, and `tools/call`.
- Added tested example wrappers for `rg`, `fd`, `jq`, `git status`, `git diff`, `pytest`, `cargo test`, and `bun test`.
- Added OSS repository metadata, documentation, and local CI workflow.

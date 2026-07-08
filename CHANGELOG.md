# Changelog

All notable changes to AgentPort will be documented here.

## 0.1.0 - Unreleased

- Added manifest-driven CLI wrapper schema.
- Added safe argv-array executor with cwd jail, path checks, timeouts, output caps, env allowlists, risk labels, and redaction.
- Added commands: `init`, `add`, `validate`, `run`, `test`, `audit`, `doctor`, `docs`, and `serve --stdio`.
- Added minimal MCP stdio server for `initialize`, `tools/list`, and `tools/call`.
- Added MCP resources and prompts for manifest/catalog/docs discovery and safe wrapper guidance.
- Added machine-readable `schema` and `catalog` CLI commands.
- Added `install` helpers for Claude Code `.mcp.json` and Codex `.codex/config.toml`.
- Added stdin templates, `successExitCodes`, and an explicit `ok` result field.
- Added command fallback candidates for portable wrapper execution and doctor checks.
- Added JSON output modes for validation and fixture tests.
- Added public-beta smoke scripts for self-hosted Linux CI, client configs, package installation, and public-clean scanning.
- Added release guardrails, package lifecycle checks, npm provenance release workflow, CodeQL, support policy, and release checklist.
- Added Node, npm, TypeScript, and Prettier wrapper examples plus compatibility-proof and npm publishing setup docs.
- Switched npm package name to `@ychampion/agentport` while keeping the installed CLI binary as `agentport`.
- Added agent-style grep, glob, file listing, and bounded file-read examples.
- Added tested example wrappers for `rg`, `fd`, `jq`, `git status`, `git diff`, `pytest`, `cargo test`, and `bun test`.
- Added OSS repository metadata, documentation, and local CI workflow.

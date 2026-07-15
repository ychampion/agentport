# Changelog

All notable changes to AgentPort will be documented here.

## 0.1.0 - Unreleased

- Added manifest-driven CLI wrapper schema.
- Added a shell-disabled argv-array executor with cwd jail, canonical path checks, timeouts, process-tree termination, aggregate output caps, environment allowlists, risk labels, cancellation, and redaction.
- Added commands: `init`, `add`, `validate`, `run`, `test`, `audit`, `doctor`, `docs`, and `serve --stdio`.
- Added a stateful MCP stdio server for the `2025-11-25` lifecycle, compatible `2025-06-18` negotiation, cancellation, tools, resources, and prompts.
- Added sanitized MCP resources and prompts for manifest/catalog/docs discovery and constrained wrapper guidance.
- Added machine-readable `schema` and `catalog` CLI commands.
- Added `install` helpers that launch the project-local package entrypoint for Claude Code `.mcp.json` and trusted-project Codex `.codex/config.toml`, with visible required-server failures.
- Added stdin templates, `successExitCodes`, and an explicit `ok` result field.
- Added command fallback candidates for portable wrapper execution and doctor checks.
- Added JSON output modes for validation and fixture tests.
- Added portable public-beta smoke scripts for Linux containers, committed client configs, exact-artifact package installation, and public-clean scanning.
- Added release guardrails, normalized package modes, exact-artifact verification, npm provenance publishing behind a protected environment, CodeQL, support policy, and release checklist.
- Added adversarial coverage for option injection, traversal and symlink escapes, output limits, cancellation, process-tree cleanup, malformed manifests, redaction policies, and protocol errors.
- Added end-to-end MCP verification with the official TypeScript SDK.
- Added Node, npm, TypeScript, and Prettier wrapper examples plus compatibility-proof and npm publishing setup docs.
- Switched npm package name to `@ychampion/agentport` while keeping the installed CLI binary as `agentport`.
- Added agent-style grep, glob, file listing, and bounded file-read examples.
- Added tested example wrappers for `rg`, `fd`, `jq`, `git status`, `git diff`, `pytest`, `cargo test`, and `bun test`.
- Added OSS repository metadata, documentation, and local CI workflow.

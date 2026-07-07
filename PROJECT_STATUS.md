# Project Status

Last updated: 2026-07-07

AgentPort is launch-ready as a private pre-release v0.1 repository. It is not published to npm and no GitHub release has been created.

## Completed

- TypeScript/Node npm CLI with binary name `agentport`.
- `.agentport.yaml` manifest loader, schema validation, and default normalization.
- CLI commands:
  - `agentport init`
  - `agentport add <name>`
  - `agentport validate`
  - `agentport run <tool> --json <input>`
  - `agentport test`
  - `agentport audit`
  - `agentport docs`
  - `agentport schema`
  - `agentport catalog`
  - `agentport doctor`
  - `agentport install <target>`
  - `agentport serve --stdio`
- Safe executor:
  - argv-array execution by default.
  - shell metacharacter guard.
  - cwd jail.
  - path input jail.
  - timeout kill.
  - max output cap.
  - env allowlist.
  - secret redaction.
  - destructive risk confirmation.
  - stdin templates.
  - explicit success exit code lists.
  - command fallback candidates.
  - clear typed errors.
- MCP stdio server:
  - `initialize`
  - `tools/list`
  - `tools/call`
  - `resources/list`
  - `resources/read`
  - `prompts/list`
  - `prompts/get`
- Example wrappers:
  - `rg`
  - `fd`
  - `jq`
  - `git status`
  - `git diff`
  - `pytest`
  - `cargo test`
  - `bun test`
- Generated `AGENTPORT.md` support.
- Generated JSON schema and machine-readable catalog.
- Project `.mcp.json` for Claude Code and `.codex/config.toml` for Codex.
- Local doctor report for manifest, audit, and binary availability checks.
- Unit, integration, example, safety, installer, catalog, and MCP tests.
- GitHub issue templates, CI workflow, Dependabot, PR template, and community docs.

## Verification Snapshot

The current local suite includes unit, integration, example, safety, installer, catalog, and MCP tests plus 8 manifest fixture tests and a standalone MCP stdio smoke test.

## Launch Gaps

- Package has not been published to npm.
- GitHub release has not been created.
- Repository visibility remains private until the owner changes it.
- MCP compatibility has been smoke-tested locally, but not across a broad client matrix.
- No external security review has been completed.
- Windows/macOS behavior has not been validated in CI yet.

## Public-Clean Review

- No tokens or credentials are intentionally stored in the repository.
- No fake badges, fake users, fake screenshots, or adoption claims are included.
- Fixture shims are clearly scoped to deterministic example tests.
- Example fallback commands prefer real CLIs first and use repo-local shims only when needed.

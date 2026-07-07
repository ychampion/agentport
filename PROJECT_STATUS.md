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
  - clear typed errors.
- MCP stdio server:
  - `initialize`
  - `tools/list`
  - `tools/call`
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
- Unit, integration, example, safety, and MCP tests.
- GitHub issue templates, CI workflow, Dependabot, PR template, and community docs.

## Verification Snapshot

The current local suite includes 56 Vitest tests plus 8 manifest fixture tests and a standalone MCP stdio smoke test.

## Launch Gaps

- Package has not been published to npm.
- GitHub release has not been created.
- Repository visibility remains private until the owner changes it.
- MCP compatibility has been smoke-tested locally, not across a broad client matrix.
- No external security review has been completed.
- Windows/macOS behavior has not been validated in CI yet.

## Public-Clean Review

- No tokens or credentials are intentionally stored in the repository.
- No fake badges, fake users, fake screenshots, or adoption claims are included.
- Fixture shims are clearly scoped to deterministic example tests.

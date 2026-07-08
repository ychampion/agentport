# Project Status

Last updated: 2026-07-07

AgentPort is launch-ready as a private pre-release v0.1 repository. It is not published to npm and no GitHub release has been created.

## Completed

- TypeScript/Node npm CLI with package name `@ychampion/agentport` and binary name `agentport`.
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
  - `grep_text`
  - `glob_files`
  - `list_files`
  - `read_file_head`
  - `jq`
  - `node --check`
  - `npm test`
  - `tsc --noEmit`
  - `prettier --check`
  - `git status`
  - `git diff`
  - `pytest`
  - `cargo test`
  - `bun test`
- Generated `AGENTPORT.md` support.
- Generated JSON schema and machine-readable catalog.
- Project `.mcp.json` for Claude Code and `.codex/config.toml` for Codex.
- Local doctor report for manifest, audit, and binary availability checks.
- Self-hosted Node 22 Linux container public-beta gate.
- Package install smoke test from an npm tarball into a fresh project.
- Automated committed-config smoke for Claude Code and Codex MCP entries.
- Tag-based GitHub Actions release workflow for npm provenance publishing and GitHub release artifacts.
- GitHub Actions CI matrix for Node 20/22/24 on Linux plus Node 22 on macOS and Windows.
- CodeQL workflow for TypeScript and GitHub Actions scanning.
- Public support policy and release checklist.
- Compatibility proof and npm publishing setup docs.
- Unit, integration, example, safety, installer, catalog, and MCP tests.
- GitHub issue templates, CI workflow, Dependabot, PR template, and community docs.

## Verification Snapshot

The current local suite includes unit, integration, example, safety, installer, catalog, and MCP tests plus 16 manifest fixture tests, standalone MCP stdio smoke, committed client-config smoke, package install smoke, and public-clean scan.

## Launch Gaps

- Package `@ychampion/agentport` has not been published to npm.
- The unscoped npm package name `agentport` is already published by another maintainer, so this project uses the scoped npm package name `@ychampion/agentport` while keeping the `agentport` CLI binary.
- GitHub release has not been created.
- Repository visibility remains private until the owner changes it.
- npm trusted publishing or an `NPM_TOKEN` secret still needs owner setup before tag publishing can succeed.
- MCP compatibility has automated stdio/config smoke coverage, but manual Claude Code and Codex client checks should be recorded before public launch.
- No external security review has been completed.
- Windows/macOS behavior has CI coverage configured, but it has not been observed on GitHub-hosted runners yet.

## Public-Clean Review

- No tokens or credentials are intentionally stored in the repository.
- No fake badges, fake users, fake screenshots, or adoption claims are included.
- Fixture shims are clearly scoped to deterministic example tests.
- Example fallback commands prefer real CLIs first and use repo-local shims only when needed.

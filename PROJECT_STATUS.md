# Project Status

Last updated: 2026-07-15

AgentPort v0.1.0 is a private release candidate on `ship/v0.1.0`, with [draft PR #11](https://github.com/ychampion/agentport/pull/11) open. Local Linux, package, container, official-SDK, Claude Code, and Codex checks pass. Public launch is currently **NO-GO** because the required hosted CI matrix and CodeQL jobs have not run successfully.

No npm publication, public visibility change, version tag, or GitHub Release has been created.

## Candidate Scope

- npm package `@ychampion/agentport`; installed binary `agentport`.
- Full CLI lifecycle: init, add, validate, run, test, audit, doctor, docs, schema, catalog, client install, and MCP stdio serve.
- Shell-disabled execution with schema validation, option-boundary guards, symlink-aware jailed paths, exact child PATH resolution, allowlisted environment, process-tree timeout/cancellation, aggregate output caps, redaction, and destructive-operation controls.
- MCP `2025-11-25` lifecycle with `2025-06-18` compatibility, tools, sanitized resources, prompts, cancellation, concurrency and message limits, and stable error hygiene.
- Project installers for Claude Code and trusted-project Codex, including paths containing spaces.
- Exact-artifact npm packaging with normalized modes, checksum verification, installed-package acceptance, pinned GitHub Actions, least-privilege permissions, provenance publishing, and a named release environment whose reviewer protection remains pending.
- Architecture, threat model, safety boundary, compatibility evidence, testing, release, publishing, incident-response, security, support, and launch-readiness documentation.

## Observed Verification

- Formatting, lint, script syntax, type checking, and build pass locally on Node 22.
- 118 Vitest tests and all 16 repository fixture tests pass.
- Standalone MCP, generated client-config, generated-artifact stability, strict audit, doctor, and public-clean checks pass.
- The expanded exact-tarball acceptance test passes from a fresh project path containing spaces.
- The clean Node 22 Linux container gate passes; production dependency audit reports zero vulnerabilities.
- The official MCP TypeScript SDK initializes the server and exercises tools, resources, and prompts.
- Claude Code 2.1.91 connects to the generated project config.
- Current stable Codex 0.144.4, using an isolated trusted-project config, lists and calls `example_echo`; Codex also lists and reads the sanitized catalog resource.

See [compatibility evidence](./docs/compatibility.md) and the [v0.1.0 readiness ledger](./docs/launch/v0.1.0-readiness.md) for exact scope and caveats.

## Launch Blockers

- PR CI run [29451626741](https://github.com/ychampion/agentport/actions/runs/29451626741) and CodeQL run [29451626769](https://github.com/ychampion/agentport/actions/runs/29451626769) failed every job before the first step because of an account payment/spending-limit condition. A configured workflow is not counted as green.
- Ubuntu Node 20/22/24, macOS Node 22, Windows Node 22, and hosted CodeQL results therefore remain unverified.
- GitHub Environment `npm` exists, but GitHub rejected its required-reviewer rule because the current private-repository billing plan does not support it. The exact npm trusted-publisher relationship also remains to be configured and checked before tagging.
- Repository description/topics, Discussions, vulnerability alerts, automated fixes, and `main` branch protection are configured. Visibility remains deliberately private, and private vulnerability reporting must be enabled after the repository becomes public if GitHub permits it.
- The launch branch must be reviewed and merged, then the exact irreversible-release confirmation must be given.

## Public-Clean Review

- No credentials, private paths, fake users, fabricated screenshots, or adoption claims are intentionally included.
- Fixture shims are scoped to deterministic tests and repository-local candidates are surfaced by audit.
- Security wording describes policy constraints and residual risk; it does not claim sandboxing or harmless execution.

# Project Status

Last updated: 2026-12-06

**Archived and no longer maintained.** AgentPort v0.1.0 was completed as a release candidate and merged to `main`, but it was never published to npm, tagged, or released. No further work is planned.

## Scope

- Package `@ychampion/agentport` (never published); installed binary `agentport`.
- Full CLI lifecycle: init, add, validate, run, test, audit, doctor, docs, schema, catalog, client install, and MCP stdio serve.
- Shell-disabled execution with schema validation, option-boundary guards, symlink-aware jailed paths, exact child PATH resolution, allowlisted environment, process-tree timeout/cancellation, aggregate output caps, redaction, and destructive-operation controls.
- MCP `2025-11-25` lifecycle with `2025-06-18` compatibility, tools, sanitized resources, prompts, cancellation, concurrency and message limits, and stable error hygiene.
- Project installers for Claude Code and trusted-project Codex, including paths containing spaces.
- Exact-artifact npm packaging with normalized modes, checksum verification, installed-package acceptance, pinned GitHub Actions, least-privilege permissions, and provenance publishing.
- Architecture, threat model, safety boundary, compatibility evidence, testing, release, publishing, incident-response, security, and support documentation.

## Observed Verification

- Formatting, lint, script syntax, type checking, and build pass locally on Node 22.
- 118 Vitest tests and all 16 repository fixture tests pass on Linux (re-run on the merged `main` on 2026-12-06).
- Standalone MCP, generated client-config, generated-artifact stability, strict audit, doctor, and public-clean checks pass.
- The exact-tarball acceptance test passes from a fresh project path containing spaces.
- The clean Node 22 Linux container gate passes; production dependency audit reported zero vulnerabilities.
- The official MCP TypeScript SDK initializes the server and exercises tools, resources, and prompts.
- Claude Code 2.1.91 connects to the generated project config.
- Codex 0.144.4, using an isolated trusted-project config, lists and calls `example_echo` and reads the sanitized catalog resource.
- The hosted CI matrix (Ubuntu Node 20/22/24, macOS, Windows) and CodeQL were never run for this candidate, so macOS and Windows support is unverified.

See [compatibility evidence](./docs/compatibility.md) for exact scope and caveats.

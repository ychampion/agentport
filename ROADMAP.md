# Roadmap

AgentPort v0.1 focuses on a complete local developer loop: manifests, safe execution, fixture tests, docs generation, and MCP stdio.

## Before Public Launch

- Review manifest naming and field ergonomics with early users.
- Run the self-hosted Node 22 Linux public-beta gate.
- Record manual Claude Code and Codex client checks.
- Configure npm trusted publishing or `NPM_TOKEN` for `.github/workflows/release.yml`.
- Publish the first npm package and create the first GitHub release after repository visibility changes.

## Near-Term

- Richer `agentport add` flows from command help text.
- Optional policy packs for common risk profiles.
- Cross-platform fixture strategy for Windows and macOS.
- Better golden-output diff reporting.
- Release-notes polish after the first public release.

## Later

- Capability grouping and per-tool approval hints.
- Optional OS sandbox integrations.
- Manifest composition for monorepos.
- Signed wrapper catalogs.
- Richer MCP resource templates and optional audit-report resources.

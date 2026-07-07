# Roadmap

AgentPort v0.1 focuses on a complete local developer loop: manifests, safe execution, fixture tests, docs generation, and MCP stdio.

## Before Public Launch

- Review manifest naming and field ergonomics with early users.
- Add more real-world wrappers from common developer workflows.
- Exercise the MCP server against more clients beyond local protocol smoke tests.
- Decide package publishing flow and provenance requirements.
- Add release automation after repository visibility changes.

## Near-Term

- Richer `agentport add` flows from command help text.
- Optional policy packs for common risk profiles.
- Cross-platform fixture strategy for Windows and macOS.
- Better golden-output diff reporting.
- Package publishing and release provenance once the repository is public.

## Later

- Capability grouping and per-tool approval hints.
- Optional OS sandbox integrations.
- Manifest composition for monorepos.
- Signed wrapper catalogs.
- Richer MCP resource templates and optional audit-report resources.

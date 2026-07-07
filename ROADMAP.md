# Roadmap

AgentPort v0.1 focuses on a complete local developer loop: manifests, safe execution, fixture tests, docs generation, and MCP stdio.

## Before Public Launch

- Review manifest naming and field ergonomics with early users.
- Add more real-world wrappers from common developer workflows.
- Exercise the MCP server against multiple clients.
- Decide package publishing flow and provenance requirements.
- Add release automation after repository visibility changes.

## Near-Term

- Richer `agentport add` flows from command help text.
- Optional policy packs for common risk profiles.
- Cross-platform fixture strategy for Windows and macOS.
- JSON Schema export for `.agentport.yaml`.
- Better golden-output diff reporting.

## Later

- Capability grouping and per-tool approval hints.
- Optional OS sandbox integrations.
- Manifest composition for monorepos.
- Signed wrapper catalogs.
- Richer MCP resources for generated docs and audit reports.

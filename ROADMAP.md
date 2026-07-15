# Roadmap

AgentPort v0.1 focuses on a complete local developer loop: manifests, constrained command execution, fixture tests, docs generation, and MCP stdio.

## Before Public Launch

- Resolve the GitHub Actions billing/spending-limit condition and observe the full required CI and CodeQL matrix green.
- Create and protect the GitHub Environment `npm`; configure npm trusted publishing against the exact repository, workflow, and environment.
- Finalize public repository settings, branch protection, description/topics, and private vulnerability reporting.
- Merge the launch pull request and perform the documented tag/publish/release sequence only after explicit launch confirmation.

## Near-Term

- Richer `agentport add` and scaffold generation from command help text.
- More reviewed tool presets and package-manager integrations.
- Stronger manifest audit explanations and policy packs for common risk profiles.
- Better golden-output and compatibility-diff reporting.

## Later

- Capability grouping and per-tool approval hints.
- Optional OS sandbox integrations.
- Multi-manifest composition for monorepos.
- Signed wrapper catalogs.
- Richer MCP resource templates and optional audit-report resources.

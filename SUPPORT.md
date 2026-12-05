# Support

> This repository is archived and no longer maintained, so issues are closed and no support is offered. The guidance below is kept for anyone running a fork.

AgentPort is early v0 software. Support focuses on reproducible installation, MCP setup, and constrained wrapper authoring.

## Start Here

- Quick start and local setup: [README.md](README.md)
- Agent client setup: [docs/agent-setup.md](docs/agent-setup.md)
- Manifest reference: [docs/manifest.md](docs/manifest.md)
- Safety model: [docs/safety.md](docs/safety.md)
- MCP server details: [docs/mcp.md](docs/mcp.md)

## Use Issues With The `question` Label For

- Install or upgrade help.
- "How do I wrap this CLI?" questions.
- MCP client setup help for Codex, Claude Code, or other clients.
- Safety-policy design questions.
- Sharing wrapper examples and patterns.

## Use Issues With The `bug`, `compatibility`, or `enhancement` Label For

- Reproducible bugs or regressions.
- Incorrect generated config, docs, schema, or catalog output.
- Broken MCP protocol behavior.
- Safety boundary failures.
- Concrete feature requests with expected behavior.
- Manual compatibility reports for real MCP clients and operating systems.

## Bug Report Checklist

Include as much of this as you can:

- `agentport --version`
- OS, shell, Node version, and npm version.
- Install method: npm package, `npm link`, source checkout, or tarball.
- The exact `agentport` command you ran.
- Redacted stdout and stderr.
- A minimal `.agentport.yaml` that reproduces the issue.
- Whether `agentport validate`, `agentport audit`, and `agentport doctor` pass.
- MCP client name and version when the bug involves an agent client.

Do not include tokens, private manifests, credentials, customer data, private repository paths, or sensitive command output. Redact values before posting.

## Security Issues

Do not file public issues for vulnerabilities. Follow [SECURITY.md](SECURITY.md) instead.

## Triage Labels

Maintainers should triage new issues with one label from each group:

- Type: `bug`, `enhancement`, `question`, or `security`.
- Priority: `p0`, `p1`, `p2`, or `p3`.
- Difficulty: `easy`, `medium`, or `hard`.
- Surface: `cli`, `mcp`, `manifest`, `docs`, `release`, or `security`.
- Compatibility: `compatibility` for verified client/OS reports.

Public contributors may not be able to add labels directly. Maintainers should add missing labels during first triage.

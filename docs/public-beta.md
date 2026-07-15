# Public Beta Gate

Use this gate before making the repository public, publishing to npm, or creating a GitHub release.

## Self-Hosted Linux Container

GitHub hosted Actions may be unavailable while billing is blocked. The repeatable self-hosted gate is:

```bash
npm run public-beta:container
```

This runs the public beta gate inside `node:22-bookworm` with the current checkout mounted at `/work`.

Set a different container engine when needed:

```bash
CONTAINER_ENGINE=podman npm run public-beta:container
```

## Direct Node 22 Gate

If you are already inside a clean Linux container or self-hosted runner with Node 22:

```bash
npm run public-beta:check
```

The gate runs:

```bash
npm ci
npm run release:check
git diff --check
```

## Client Compatibility

Automated config smoke:

```bash
npm run smoke:client-config
```

This launches the committed Claude Code `.mcp.json` and Codex `.codex/config.toml` server commands from the project root, then verifies `initialize`, `tools/list`, `resources/list`, `prompts/list`, and a `jq` tool call.

Manual Claude Code check:

```bash
npm ci
npm run build
npm run doctor
claude
/mcp
```

Expected result: Claude Code shows an `agentport` MCP server after project approval, and an AgentPort wrapper such as `jq` or `rg` can be called.

Manual Codex check:

```bash
npm ci
npm run build
npm run doctor
codex
/mcp
```

Expected result: Codex shows the `agentport` MCP server, the enabled tool list matches `.agentport/catalog.json`, and an AgentPort wrapper such as `jq` or `rg` can be called.

## Package Install Smoke

```bash
npm run smoke:package
```

This creates an npm tarball in a temporary directory, installs it into a fresh project, and verifies:

- `agentport init`
- `agentport validate`
- `agentport doctor`
- `agentport run example_echo`
- `agentport install claude-code`
- `agentport install codex`
- `agentport serve --stdio`

## Release Rule

Do not publish to npm, create a GitHub release, or change repository visibility until the owner explicitly approves it.

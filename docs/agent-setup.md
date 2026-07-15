# Agent Setup

AgentPort is meant to be easy to wire into local coding agents.

## Claude Code

Claude Code can read project-scoped MCP config from `.mcp.json`. Generate it with:

```bash
agentport install claude-code
```

For this repository, the committed `.mcp.json` runs the built local CLI:

```json
{
  "mcpServers": {
    "agentport": {
      "type": "stdio",
      "command": "node",
      "args": ["dist/cli.js", "--manifest", ".agentport.yaml", "serve", "--stdio"]
    }
  }
}
```

Use it:

```bash
npm install
npm run build
npm run doctor
claude
/mcp
```

Approve the project MCP server when Claude Code asks.

## Codex

Codex can read project-scoped MCP config from `.codex/config.toml` after the project is trusted. Generate it with:

```bash
agentport install codex
```

For this repository, the committed config runs the built local CLI:

```toml
[mcp_servers."agentport"]
command = "node"
args = ["dist/cli.js", "--manifest", ".agentport.yaml", "serve", "--stdio"]
cwd = "."
startup_timeout_sec = 10
tool_timeout_sec = 60
enabled = true
required = true
```

Use it:

```bash
npm install
npm run build
npm run doctor
codex
/mcp
```

## Dry Runs

Preview generated config without writing files:

```bash
agentport install claude-code --dry-run
agentport install codex --dry-run
agentport install all --dry-run
```

## Custom Launch Command

If `agentport` is not on `PATH`, pass the command an agent should run:

```bash
agentport install claude-code --command node --arg dist/cli.js
agentport install codex --command node --arg dist/cli.js
```

When AgentPort is installed locally in the project, the default installer launches its package entrypoint with `node`; an explicit `--command`/`--arg` overrides that launch. AgentPort appends:

```bash
--manifest .agentport.yaml serve --stdio
```

to the configured command arguments.

## Readiness Check

Run this before opening an agent client:

```bash
agentport doctor
```

It confirms the manifest loads, audit has no errors, and each wrapped command resolves locally.

## Compatibility Smoke

Run the automated committed-config check:

```bash
npm run smoke:client-config
```

This does not replace opening Claude Code or Codex manually, but it verifies that the checked-in config files launch AgentPort and expose tools, resources, prompts, and a callable wrapper.

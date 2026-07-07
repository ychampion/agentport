# AgentPort

**Make any CLI safe for AI agents.**

AgentPort lets you give Claude Code, Codex, and other MCP-capable agents a small, reviewed set of terminal tools instead of handing them an open-ended shell.

You describe the commands you trust in `.agentport.yaml`. AgentPort turns them into typed MCP tools with input validation, path checks, timeouts, output caps, secret redaction, fixture tests, and readable docs.

## What You Can Do

- Let an agent run `rg`, `jq`, `git diff`, `pytest`, `cargo test`, or your own internal CLI with a reviewed input shape.
- Generate Claude Code and Codex MCP config files from the same manifest.
- Run every wrapped command locally before giving it to an agent.
- Export JSON schema and a tool catalog for editors, CI, and other tooling.
- Keep everything local. No hosted service is required.

## Quick Start

```bash
npm install
npm run build
npm run ci:local
```

Try a wrapped tool:

```bash
node dist/cli.js run jq --json '{"filter":".name"}'
```

Run every example wrapper:

```bash
node dist/cli.js test
```

## Use This Repo With Claude Code

This repo includes a project `.mcp.json` for Claude Code. After building, open Claude Code in the repo and check MCP status:

```bash
npm install
npm run build
claude
/mcp
```

You should see an `agentport` server. Claude Code will ask before approving project MCP servers.

For another project, install AgentPort and generate the config there:

```bash
agentport init
agentport install claude-code
agentport validate
```

That writes `.mcp.json`.

## Use This Repo With Codex

This repo includes `.codex/config.toml` with an `agentport` MCP server entry. After building, start Codex from the repo and check MCP:

```bash
npm install
npm run build
codex
/mcp
```

For another project:

```bash
agentport init
agentport install codex
agentport validate
```

That writes `.codex/config.toml`.

## Wrap Your Own CLI

Create a manifest:

```bash
agentport init
```

Add a command:

```bash
agentport add search --command rg --arg='{{query}}' --arg='{{path}}' --description 'Search files'
```

Edit `.agentport.yaml` to define inputs, paths, risk, env, and tests:

```yaml
tools:
  - name: search
    description: Search files with ripgrep.
    command: rg
    argv:
      - "{{query}}"
      - "{{path}}"
    inputSchema:
      type: object
      additionalProperties: false
      required: [query]
      properties:
        query:
          type: string
        path:
          type: string
          default: src
          x-agentport-path: true
    risk: read
    cwdPolicy:
      mode: manifest
      jail: true
    envAllowlist: [PATH]
    timeoutMs: 5000
    maxOutputBytes: 65536
    successExitCodes: [0, 1]
    pathInputs: [path]
    tests:
      - name: finds expected text
        input:
          query: AgentPort
        expect:
          exitCode: 0
```

Then verify it:

```bash
agentport validate
agentport test
agentport docs
agentport audit
```

## Included Examples

The root manifest includes working wrappers for:

- `rg`
- `fd`
- `jq`
- `git status`
- `git diff`
- `pytest`
- `cargo test`
- `bun test`

Run them with:

```bash
node dist/cli.js test
```

## Useful Commands

```bash
agentport validate --json
agentport run <tool> --json '{"key":"value"}'
agentport run <tool> --input-file input.json
agentport test --json
agentport audit --json
agentport docs
agentport schema -o schemas/agentport-manifest.schema.json
agentport catalog -o .agentport/catalog.json
agentport install claude-code
agentport install codex
agentport serve --stdio
```

## Safety In Plain English

AgentPort does not make every command harmless. It makes the command shapes explicit and testable before an agent can use them.

By default it:

- Runs commands as argv arrays, not shell strings.
- Validates input before execution.
- Keeps cwd and marked path inputs inside a jail.
- Passes only allowlisted environment variables.
- Kills slow commands.
- Caps output.
- Redacts configured secrets.
- Labels tools as `read`, `write`, `network`, or `destructive`.
- Requires explicit approval before destructive tools run.

For stronger isolation, pair AgentPort with OS sandboxing or containers.

## Machine-Readable Outputs

AgentPort ships and generates:

- `schemas/agentport-manifest.schema.json`
- `.agentport/catalog.json`
- `AGENTPORT.md`
- `.mcp.json` for Claude Code
- `.codex/config.toml` for Codex

The MCP server also exposes resources for the manifest, catalog, and generated docs.

## Project Status

AgentPort is pre-launch v0.1 software. The repo is structured for open-source release, but no package or GitHub release has been published yet. See [PROJECT_STATUS.md](./PROJECT_STATUS.md) and [ROADMAP.md](./ROADMAP.md).

## Docs

- [Agent setup](./docs/agent-setup.md)
- [Manifest reference](./docs/manifest.md)
- [Safety model](./docs/safety.md)
- [MCP server](./docs/mcp.md)
- [Testing](./docs/testing.md)

## Contributing

Start with [CONTRIBUTING.md](./CONTRIBUTING.md), [SECURITY.md](./SECURITY.md), and the local CI command:

```bash
npm run ci:local
```

# AgentPort

**Make any CLI safe for AI agents.**

AgentPort helps you give Claude Code, Codex, and other MCP-capable agents the exact terminal tools you trust, with clear limits around what each tool can do.

Instead of giving an agent an open shell, you write a small `.agentport.yaml` file. AgentPort turns that file into:

- local CLI commands you can test yourself;
- MCP tools an agent can call;
- generated docs for humans;
- JSON schema and catalog files for other tooling.

Everything runs locally. There is no hosted service.

## Why Use It?

AI coding agents are useful, but raw terminal access is broad. AgentPort gives you a middle path:

- Let an agent search files with `rg` without letting it run arbitrary shell text.
- Let it inspect `git diff` without giving it every `git` command.
- Let it run `pytest`, `cargo test`, or `bun test` with reviewed arguments.
- Keep paths inside your project unless you explicitly change that policy.
- Test the wrapper before an agent ever sees it.

## Install

Current status: AgentPort has not been published to npm yet.

Until the first public release, use it from a checkout:

```bash
git clone https://github.com/ychampion/agentport.git
cd agentport
npm install
npm run build
node dist/cli.js --help
```

After the scoped npm package is published:

```bash
npm install -g @ychampion/agentport
agentport --help
agentport init
agentport doctor
```

The npm package is scoped as `@ychampion/agentport` because the unscoped `agentport` package name is already taken. The installed CLI command is still `agentport`.

## Try It Locally

From this repo:

```bash
npm install
npm run build
npm run doctor
```

Run one wrapped tool:

```bash
node dist/cli.js run jq --json '{"filter":".name"}'
```

Run all example wrappers:

```bash
node dist/cli.js test
```

Run the full local check before opening a PR:

```bash
npm run ci:local
```

Run the full release gate before publishing:

```bash
npm run release:check
```

Run the public-beta gate in a clean Node 22 Linux container:

```bash
npm run public-beta:container
```

## Give The Tools To Claude Code

This repo already includes `.mcp.json`.

```bash
npm install
npm run build
claude
/mcp
```

Claude Code should show an `agentport` MCP server and ask you to approve the project config.

In another project:

```bash
agentport init
agentport install claude-code
agentport doctor
```

## Give The Tools To Codex

This repo already includes `.codex/config.toml`.

```bash
npm install
npm run build
codex
/mcp
```

In another project:

```bash
agentport init
agentport install codex
agentport doctor
```

## Wrap Your First Command

Create a manifest:

```bash
agentport init
```

Add a simple search command:

```bash
agentport add search --command rg --arg='{{query}}' --arg='{{path}}' --description 'Search files'
```

Then edit `.agentport.yaml`:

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

Check it:

```bash
agentport validate
agentport test
agentport audit
agentport doctor
agentport docs
```

## Included Examples

The root manifest includes wrappers for common developer tasks:

- `rg`
- `fd`
- `grep_text`
- `glob_files`
- `list_files`
- `read_file_head`
- `jq`
- `node --check`
- `npm test`
- `tsc --noEmit`
- `prettier --check`
- `git status`
- `git diff`
- `pytest`
- `cargo test`
- `bun test`

The real command is always tried first. Some examples also include repo-local fixture fallbacks so the demo stays runnable on machines that do not have every optional tool installed.

## Useful Commands

```bash
agentport validate --json
agentport run <tool> --json '{"key":"value"}'
agentport run <tool> --input-file input.json
agentport test --json
agentport audit --json
agentport doctor --json
agentport docs
agentport schema -o schemas/agentport-manifest.schema.json
agentport catalog -o .agentport/catalog.json
agentport install claude-code
agentport install codex
agentport serve --stdio
npm run release:check
npm run public-beta:container
```

## What AgentPort Checks

AgentPort does not make every command harmless. It makes command access explicit, reviewed, and testable.

By default it:

- runs commands as argument arrays, not shell strings;
- validates inputs before running a command;
- keeps working directories and marked path inputs inside a jail;
- passes only approved environment variables;
- stops commands that run too long;
- caps captured output;
- redacts configured secrets;
- labels tools as `read`, `write`, `network`, or `destructive`;
- requires explicit opt-in before destructive tools run.

For stronger isolation, pair AgentPort with containers, OS sandboxing, or your normal CI isolation.

## Files AgentPort Generates

- `AGENTPORT.md`: human-readable wrapper docs.
- `schemas/agentport-manifest.schema.json`: schema for `.agentport.yaml`.
- `.agentport/catalog.json`: machine-readable tool catalog.
- `.mcp.json`: Claude Code MCP config.
- `.codex/config.toml`: Codex MCP config.

The MCP server also exposes manifest, catalog, and generated docs resources.

## Status

AgentPort is pre-launch v0.1 software. The repo is structured for open-source release and includes release guardrails, package smoke tests, and a tag-based npm/GitHub release workflow. It has not been published to npm yet and no GitHub release exists yet.

See [PROJECT_STATUS.md](./PROJECT_STATUS.md) for completed work and launch gaps, and [ROADMAP.md](./ROADMAP.md) for planned next steps.

## Docs

- [Agent setup](./docs/agent-setup.md)
- [Manifest reference](./docs/manifest.md)
- [Wrapper recipes](./docs/recipes.md)
- [Safety model](./docs/safety.md)
- [MCP server](./docs/mcp.md)
- [Public beta gate](./docs/public-beta.md)
- [Compatibility proof](./docs/compatibility.md)
- [Testing](./docs/testing.md)
- [Release checklist](./docs/release.md)
- [npm publishing](./docs/npm-publishing.md)
- [Support](./SUPPORT.md)

## Contributing

Read [CONTRIBUTING.md](./CONTRIBUTING.md) and [SECURITY.md](./SECURITY.md), then run:

```bash
npm run ci:local
```

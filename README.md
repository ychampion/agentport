# AgentPort

**Make any CLI safe for AI agents.**

AgentPort turns ordinary command-line tools into safe, typed, tested MCP tools. It is designed for developers who already trust tools like `rg`, `git`, `jq`, `pytest`, `cargo`, and `bun`, but do not want AI agents improvising shell strings, leaking environment variables, or wandering outside an allowed workspace.

## Status

AgentPort is pre-launch v0.1 software. The repository is structured for open-source release, but there are no adoption claims, hosted services, package releases, or compatibility guarantees yet. See [PROJECT_STATUS.md](./PROJECT_STATUS.md) for completed features and launch gaps.

## Problem

AI agents are good at choosing tools, but a raw terminal is too broad:

- Shell interpolation turns strings into behavior.
- Environment variables can expose credentials.
- Working directories and path arguments can escape intended project bounds.
- Long-running or noisy commands can stall an agent loop.
- Tool contracts are usually implicit and untested.

AgentPort narrows that surface. A `.agentport.yaml` manifest defines each CLI wrapper with typed inputs, argv templates, cwd policy, env allowlist, timeout, output cap, risk label, redaction rules, and fixture tests. The same manifest powers a local CLI and an MCP stdio server.

## Quickstart

```bash
npm install
npm run build
node dist/cli.js validate
node dist/cli.js test
node dist/cli.js run jq --json '{"filter":".name"}'
node dist/cli.js serve --stdio
```

For local development, `tsx` can run the source CLI directly:

```bash
node --import tsx src/cli.ts validate
```

To scaffold a new project:

```bash
agentport init
agentport add search --command rg --arg='{{query}}' --arg='{{path}}' --description 'Search files with ripgrep'
agentport validate
agentport docs
```

## Sample Manifest

```yaml
version: 1
name: my-agent-tools
defaults:
  risk: read
  cwdPolicy:
    mode: manifest
    jail: true
  envAllowlist:
    - PATH
  timeoutMs: 5000
  maxOutputBytes: 65536
tools:
  - name: rg
    description: Search project text with ripgrep.
    command: rg
    argv:
      - "{{query}}"
      - "{{path}}"
    inputSchema:
      type: object
      additionalProperties: false
      required:
        - query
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
    envAllowlist:
      - PATH
    timeoutMs: 5000
    maxOutputBytes: 65536
    pathInputs:
      - path
    tests:
      - name: finds source files
        input:
          query: AgentPort
        expect:
          exitCode: 0
```

## CLI

```bash
agentport init
agentport add <name> --command <command> [--arg <segment>...]
agentport validate
agentport run <tool> --json '{"key":"value"}'
agentport test
agentport audit
agentport docs
agentport serve --stdio
```

## MCP Usage

AgentPort serves manifest tools over stdio:

```bash
agentport serve --stdio
```

MCP clients can initialize the server, call `tools/list`, and then call manifest-backed tools with `tools/call`. AgentPort returns command results as structured JSON inside MCP text content, including `exitCode`, `stdout`, `stderr`, timeout state, output cap state, and duration.

## Safety Model

AgentPort is safe by default:

- Uses argv-array execution by default, not shell strings.
- Rejects command metacharacters unless `shell: true` is explicit.
- Validates JSON input against each tool schema.
- Applies defaults before execution.
- Jails cwd and path-marked inputs to the manifest directory unless a manifest explicitly changes policy.
- Passes only allowlisted environment variables.
- Requires explicit `--allow-risk destructive` for destructive tools.
- Kills commands after their timeout.
- Caps stdout/stderr.
- Redacts configured secrets and secret-looking environment values from output and spawn errors.
- Audits risky manifest settings.

AgentPort does not make arbitrary third-party CLIs harmless. It gives developers a typed, reviewable, testable boundary around the specific command shapes they intend agents to use.

## Examples

The repository ships tested wrappers for:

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
npm run build
node dist/cli.js test
```

The `fd` and `pytest` example tests use deterministic fixture shims on `PATH` so the suite can pass on a clean Node/Rust/Bun development machine while still documenting normal command wrappers.

## Development

```bash
npm install
npm run format:check
npm run lint
npm run typecheck
npm run build
npm test
npm run test:examples
npm run smoke:mcp
npm run docs:generate
npm run audit
```

`npm run ci:local` runs the full local CI sequence.

## Roadmap

Near-term work is tracked in [ROADMAP.md](./ROADMAP.md). The main themes are richer manifest ergonomics, stronger cross-platform fixture handling, optional policy packs, and deeper MCP client compatibility testing.

## Contributing

Contributions are welcome after the public launch. Start with [CONTRIBUTING.md](./CONTRIBUTING.md), [SECURITY.md](./SECURITY.md), and the manifest docs in [docs/manifest.md](./docs/manifest.md).

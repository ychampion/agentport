# AgentPort

> **No longer maintained.** This repository is archived and kept as a showcase. AgentPort v0.1.0 was finished and tested but never published to npm. The code is MIT licensed; you are welcome to fork it.

**Give AI agents reviewed CLI capabilities instead of an unrestricted shell.**

AgentPort is a local TypeScript/Node CLI for developers who want Claude Code, Codex, and other MCP clients to use a small, typed command surface. You review a `.agentport.yaml` manifest; AgentPort turns it into testable local wrappers, MCP tools, generated documentation, a JSON Schema, and a machine-readable catalog.

Everything runs locally. There is no hosted service.

> AgentPort makes terminal access narrower and easier to review; it does not make a wrapped executable harmless. It is not a kernel sandbox, network firewall, container runtime, or defense against malicious code. Wrapped binaries keep every permission of your operating-system user.

## Five-Minute Quickstart

AgentPort supports Node.js 20 or newer. It is not on npm, so install it from a checkout; the installed executable is `agentport`.

```bash
git clone https://github.com/ychampion/agentport.git
cd agentport
npm ci
npm run build
npm link
cd ..
mkdir agentport-demo
cd agentport-demo
agentport init
```

Add a useful, argument-free wrapper:

```bash
agentport add node_version \
  --command node \
  --arg=--version \
  --description "Print the installed Node.js version"
```

`agentport add` creates a conservative entry with no fixture tests. Review the new `node_version` entry in `.agentport.yaml`, then replace its empty `tests: []` with:

```yaml
tests:
  - name: prints a Node version
    input: {}
    expect:
      exitCode: 0
      stdoutContains:
        - v
```

Validate the policy and run it through the same executor that MCP uses:

```bash
agentport validate
agentport test
agentport audit --strict
agentport doctor
agentport run node_version
agentport docs
```

Preview and install MCP client configuration:

```bash
agentport install all --dry-run
agentport install claude-code
agentport install codex
```

Open the trusted project in Claude Code or Codex, inspect `/mcp`, confirm `node_version` is listed, and call it. Claude Code asks for one-time approval of project MCP configuration; Codex loads project configuration only for trusted projects.

That is the complete first workflow: create, review, validate, fixture-test, audit, diagnose, run, and expose one constrained wrapper.

## What It Produces

From one reviewed manifest, AgentPort provides:

- `agentport run`: structured local CLI execution;
- `agentport serve --stdio`: MCP tools, sanitized resources, and prompts;
- `agentport docs`: human-readable wrapper documentation;
- `agentport schema`: the manifest JSON Schema;
- `agentport catalog`: a machine-readable tool and policy catalog;
- `agentport install`: Claude Code and Codex project configuration.

## Why It Is Safer Than Open Shell Access

AgentPort constrains the interface an agent can request:

- commands run as executable-plus-argv arrays; shell mode is disabled;
- JSON Schema validation runs before templates are rendered;
- input-derived argv values beginning with `-` fail closed unless the reviewed wrapper supplies a fixed option prefix, places them after `--`, or explicitly opts in;
- jailed cwd and path inputs reject traversal and existing symlink/junction components;
- only allowlisted environment variables reach the child;
- command resolution uses the same allowlisted `PATH` given to the child;
- timeouts, MCP cancellation, and output overflow terminate practical process trees;
- stdout and stderr share one byte-accurate capture budget;
- configured secrets are redacted from AgentPort-controlled results;
- destructive CLI tools require `--allow-risk destructive` and are denied over MCP in v0.1;
- `audit --strict` and fixture tests make risky policy visible before client use.

These controls constrain AgentPort's inputs and outputs. A wrapped program can still ignore its arguments, read other files, use the network, spawn processes, or transform a secret so redaction cannot recognize it. The filesystem check is also subject to residual time-of-check/time-of-use races. Pair AgentPort with a least-privilege account, container, VM, or OS sandbox for untrusted repositories, executables, credentials, or high-impact workflows.

## Manifest Example

This wrapper lets an agent search a reviewed relative path with ripgrep:

```yaml
version: 1
name: my-project
tools:
  - name: search
    description: Search project text with ripgrep.
    command: rg
    argv:
      - --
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
      - name: finds expected project text
        input:
          query: AgentPort
        expect:
          exitCode: 0
```

`maxOutputBytes` is a combined stdout/stderr budget. Path fields are relative to the jail. The literal `--` prevents a search value from being reinterpreted as a new ripgrep option.

## Risk Labels and Approval

- `read`: intended to inspect state;
- `write`: intended to modify local state;
- `network`: intended to communicate remotely;
- `destructive`: intended for difficult-to-reverse actions.

Labels communicate reviewed intent; they are not operating-system permissions. Only the destructive label has an AgentPort execution gate. CLI users must pass `--allow-risk destructive`. MCP destructive calls are denied because v0.1 cannot independently verify a client's human-approval ceremony.

## Claude Code

Generate project-scoped `.mcp.json`:

```bash
agentport install claude-code --dry-run
agentport install claude-code
claude
# then inspect /mcp
```

AgentPort uses Claude Code's project-directory environment so a relative manifest continues to resolve when Claude was launched elsewhere. Review and approve `.mcp.json` before enabling it.

## Codex

Generate project-scoped `.codex/config.toml`:

```bash
agentport install codex --dry-run
agentport install codex
codex
# then inspect /mcp
```

The generated entry enables only manifest tools, marks the server as required so startup failures remain visible, and aligns the Codex tool timeout with the longest declared wrapper timeout. Codex project configuration is honored only for trusted projects; Codex's own approval policy remains client configuration.

## Command Reference

```text
agentport init [--force]
agentport add <name> --command <command> [--arg <segment>] [--risk <label>]
agentport validate [--json]
agentport run <tool> [--json <object> | --input-file <path>] [--allow-risk <label>]
agentport test [--json]
agentport audit [--strict] [--json]
agentport doctor [--json]
agentport docs [-o <path>]
agentport schema [-o <path>]
agentport catalog [-o <path>]
agentport install <claude-code|codex|all> [--dry-run]
agentport serve --stdio
```

Run `agentport <command> --help` for complete options.

## Repository Examples

The repository manifest contains reviewed examples for ripgrep, fd, bounded file reading, jq, Node syntax checking, npm tests, TypeScript, Prettier, Git, pytest, Cargo, and Bun. Repository-local command candidates exist only to make deterministic fixtures possible; they execute code from the checkout and must be reviewed like any other binary.

From a source checkout:

```bash
npm ci
npm run build
npm run ci:local
npm run release:check
npm run public-beta:container
```

## Documentation

- [Architecture](https://github.com/ychampion/agentport/blob/main/docs/architecture.md)
- [Threat model](https://github.com/ychampion/agentport/blob/main/docs/threat-model.md)
- [Manifest reference](https://github.com/ychampion/agentport/blob/main/docs/manifest.md)
- [Safety model](https://github.com/ychampion/agentport/blob/main/docs/safety.md)
- [MCP server](https://github.com/ychampion/agentport/blob/main/docs/mcp.md)
- [Compatibility evidence](https://github.com/ychampion/agentport/blob/main/docs/compatibility.md)
- [Testing](https://github.com/ychampion/agentport/blob/main/docs/testing.md)
- [Release process](https://github.com/ychampion/agentport/blob/main/docs/release.md)
- [Incident response](https://github.com/ychampion/agentport/blob/main/docs/incident-response.md)
- [Security policy](https://github.com/ychampion/agentport/blob/main/SECURITY.md)
- [Support](https://github.com/ychampion/agentport/blob/main/SUPPORT.md)

## Contributing

Read the [contribution guide](https://github.com/ychampion/agentport/blob/main/CONTRIBUTING.md), [security policy](https://github.com/ychampion/agentport/blob/main/SECURITY.md), and threat model. Keep manifests and fixtures free of credentials, private paths, and sensitive output. Before opening a pull request:

```bash
npm ci
npm run ci:local
```

AgentPort is MIT licensed.

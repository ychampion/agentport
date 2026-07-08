# Compatibility Proof

Compatibility proof is evidence that AgentPort works from a clean install and from real MCP clients, not just from this checkout.

## Automated Proof

Run:

```bash
npm run public-beta:check
```

This proves the local release path on Node 22:

- clean `npm ci`;
- format, lint, typecheck, and build;
- unit, integration, and example fixture tests;
- MCP stdio smoke;
- committed Claude Code and Codex config smoke;
- generated docs/schema/catalog stability;
- audit and doctor;
- public-clean scan;
- npm pack dry run;
- installed-package smoke in a fresh project.

For a clean Linux container, run:

```bash
npm run public-beta:container
```

## GitHub Actions Proof

The CI workflow should pass on:

- Ubuntu, Node 20;
- Ubuntu, Node 22;
- Ubuntu, Node 24;
- macOS, Node 22;
- Windows, Node 22.

Record the passing workflow URL in the release notes.

## Manual MCP Client Proof

Automated stdio smoke does not replace opening real clients. Before the first public release, record this matrix:

| Client      | OS    | Node | Install source             | Result  |
| ----------- | ----- | ---- | -------------------------- | ------- |
| Claude Code | macOS | 22   | npm tarball or npm package | Pending |
| Claude Code | Linux | 22   | npm tarball or npm package | Pending |
| Codex       | macOS | 22   | npm tarball or npm package | Pending |
| Codex       | Linux | 22   | npm tarball or npm package | Pending |

For each row:

```bash
npm install -g @ychampion/agentport
mkdir agentport-compat-smoke
cd agentport-compat-smoke
agentport init
agentport doctor
agentport install claude-code
agentport install codex
```

Then open the client, run `/mcp`, and verify:

- the `agentport` MCP server appears;
- `example_echo` is listed;
- a tool call returns the expected message;
- `agentport://manifest`, `agentport://catalog`, and `agentport://docs` resources are visible if the client exposes resources.

## Evidence To Save

For each manual check, save:

- AgentPort version;
- OS and architecture;
- Node and npm versions;
- client name and version;
- install source;
- redacted `/mcp` output or screenshot;
- command transcript for `agentport init`, `agentport doctor`, and one successful tool call.

Do not include private paths, usernames, tokens, private manifests, or sensitive command output.

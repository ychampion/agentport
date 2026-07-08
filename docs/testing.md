# Testing

AgentPort has three layers of tests.

## Unit and Integration Tests

```bash
npm test
```

This runs Vitest tests for:

- argv template rendering.
- path jail behavior.
- secret redaction.
- manifest validation.
- audit reporting.
- docs rendering.
- catalog and agent config generation.
- doctor reports.
- safe executor behavior.
- CLI commands.
- MCP stdio integration.

## Example Fixture Tests

```bash
npm run test:examples
```

This runs Vitest checks for the example catalog and then executes `agentport test` against the manifest.

## MCP Smoke

```bash
npm run smoke:mcp
```

The smoke test starts the built `dist/cli.js` MCP server, sends `initialize`, `tools/list`, `resources/list`, `prompts/list`, and `tools/call`, and verifies that the `jq` tool responds.

## Client Config Smoke

```bash
npm run smoke:client-config
```

This launches the committed Claude Code `.mcp.json` and Codex `.codex/config.toml` server commands and verifies MCP tools, resources, prompts, and a `jq` call.

## Package Install Smoke

```bash
npm run smoke:package
```

This packs AgentPort, installs the tarball into a fresh temporary project, and verifies init, validation, doctor, generated Claude Code/Codex config, and MCP stdio.

## Local CI

```bash
npm run ci:local
```

This is the main GitHub Actions verification sequence.

It includes generated docs/schema/catalog checks, audit, doctor, MCP smoke, client-config smoke, and public-clean scanning:

```bash
npm run generated:check
npm run smoke:mcp
npm run smoke:client-config
npm run audit
npm run doctor
npm run smoke:public-clean
```

## Release Gate

```bash
npm run release:check
```

This runs `ci:local`, npm pack dry run, and the package install smoke. It is also the `prepublishOnly` gate.

## Public Beta Gate

```bash
npm run public-beta:container
```

This runs the release gate in a clean Node 22 Linux container. See [Public beta gate](./public-beta.md) for the exact command list and manual client checks.

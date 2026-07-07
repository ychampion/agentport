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

The smoke test starts the built `dist/cli.js` MCP server, sends `initialize`, `tools/list`, `resources/list`, and `tools/call`, and verifies that the `jq` tool responds.

## Local CI

```bash
npm run ci:local
```

This is the same sequence used by the GitHub Actions workflow.

It includes docs, schema, catalog generation, audit, and doctor checks:

```bash
npm run docs:generate
npm run schema:generate
npm run catalog:generate
npm run audit
npm run doctor
```

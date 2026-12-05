# Testing and Release Evidence

AgentPort's security claims require tests at the renderer, filesystem, executor, protocol, client-config, package, and supported-platform layers. A configured script is not evidence until its output is recorded at the candidate commit.

## Fast Development Checks

```bash
npm run format:check
npm run lint
npm run typecheck
npm run build
npm test
```

Vitest covers unit and integration behavior. Targeted security cases must include:

- shell-sensitive characters without a shell on Unix and Windows;
- leading-hyphen exact values before/after fixed `--` and with explicit schema authorization;
- exact/embedded placeholders, arrays, nested fields, objects, missing/null/false/zero/empty values, and defaults;
- relative, absolute, traversal, mixed-separator, drive, UNC, NUL, Unicode, symlink/junction, nested, and not-yet-existing paths across every cwd policy;
- exact child environment/PATH resolution, fallback ordering, missing/non-executable candidates, and Windows extensions;
- wildcard rejection, suspicious secret environment names, overlapping/multiline/Unicode redaction, and invalid/pathological patterns;
- stdout, stderr, simultaneous streams, exact total cap, one byte over, multibyte and incomplete UTF-8 (including documented `U+FFFD` decoding), huge chunks, and output after termination;
- timeout, descendants, ignored graceful termination, forced process-tree termination, stdin/backpressure, spawn failure, and cancellation;
- CLI `successExitCodes` agreement with `ok` and process exit status;
- malformed YAML/JSON-RPC, invalid schema/params, duplicate names, unexpected fields, extreme input, lifecycle order, supported version negotiation, request IDs, notifications, shutdown, and sanitized errors/resources;
- CLI destructive approval and MCP destructive denial.

Where a platform behavior differs, run the case on that platform rather than mocking the conclusion.

## Manifest Fixture Tests

```bash
npm run test:examples
```

This runs example-catalog Vitest checks and `agentport test` against the repository manifest. Fixtures use the production render/resolve/execute path and should include successful and fail-closed cases. They do not replace adversarial unit/integration coverage.

## MCP and Client-Configuration Smoke

```bash
npm run smoke:mcp
npm run smoke:client-config
```

MCP smoke must exercise both `2025-11-25` and compatible `2025-06-18` initialization, `notifications/initialized`, tool/resource/prompt listing, a safe tool call, error `isError` semantics, cancellation, sanitized resources, and process shutdown. Client-config smoke launches the generated Claude Code and Codex stdio commands, including a project path containing spaces.

Automated stdio smoke does not replace a real Claude Code or Codex check. See [Compatibility evidence](./compatibility.md).

## Generated and Diagnostic Checks

```bash
npm run generated:check
npm run audit
node dist/cli.js audit --strict
npm run doctor
npm run smoke:public-clean
```

Generated checks prove committed docs/schema/catalog match their generators. Strict audit must fail unsafe policy combinations. Doctor and errors must avoid private absolute paths. Public-clean scanning covers the files that can be shipped or published; review scanner exclusions.

## Local CI

```bash
npm run ci:local
```

This is the repository-wide local sequence: formatting, lint, typecheck, build, unit/integration/example tests, MCP/client-config smoke, generated stability, audit, doctor, and public-clean scan. Read the output; an early failure means later chained checks did not run.

## Exact Tarball Acceptance

```bash
npm run release:check
```

The release gate adds package dry-run and installed-package smoke. The acceptance implementation must pack once to a temporary location and test that exact file from a fresh project outside the repository. It verifies:

- `agentport --version`, top-level help, and every subcommand help;
- `init`, repeated `init`, `init --force`, and `add`;
- `validate`, `run`, `test`, `audit`, and `doctor`, including JSON modes and `run --input-file`;
- docs, schema, and catalog generation;
- Claude Code, Codex, and all-client dry-run installers;
- MCP stdio initialization and a safe call;
- valid JSON output and uncontaminated MCP stdout;
- operation from paths containing spaces and outside the checkout;
- tarball contents, package metadata, shebang, executable permissions, compiled imports, and absence of private/unrelated files.

The tarball later uploaded, checksummed, published, and attached to GitHub must be this same artifact or an identically gated artifact tied to the final commit; never infer equivalence from a second pack command.

Build and verify the release-directory identity record with:

```bash
npm run release:pack-artifact
npm run release:verify-artifact
```

## Clean Linux and Hosted Matrix

```bash
npm run public-beta:container
```

Run the clean Node 22 Linux container gate when Docker or a compatible `CONTAINER_ENGINE` is available. GitHub Actions must also record successful runs for:

- Ubuntu: Node 20, 22, and 24;
- macOS: Node 22;
- Windows: Node 22.

The Node 20 baseline applies to runtime use. The release-publishing job may use Node 22 plus a newer npm to meet OIDC/provenance requirements.

## Completion Record

For every final command, save the date, full commit, clean-tree status, OS/architecture, Node/npm, exit status, and a concise sanitized conclusion in a readiness record for the release. Link required CI and safe-dispatch workflow URLs. Record unavailable container, hosted, or client evidence as unverified; do not convert intended coverage into a pass.

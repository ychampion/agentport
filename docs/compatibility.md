# Compatibility Evidence

Compatibility is established by recorded execution at a named commit, not by configuration files or intended CI matrices. This page records only checks that were actually observed. Unavailable hosted checks remain unverified.

## Supported Target

- Node.js: 20 or newer.
- Operating systems: Ubuntu with Node 20, 22, and 24; macOS with Node 22; Windows with Node 22.
- Transport: local MCP stdio.
- MCP lifecycle: `2025-11-25`, with negotiated compatibility for `2025-06-18` clients.

## Local Evidence Recorded 2026-07-15

The initial read-only audit used commit `b04365203061e25c9d4cc338db426894208d28bc` on branch `ship/v0.1.0`:

| Check                         | Environment                                             | Observed result                                                                                              |
| ----------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Runtime versions              | Linux 6.8.0-71-generic x86_64; Node 22.22.2; npm 10.9.7 | Versions recorded; this npm is below the publishing workflow requirement and was not used to publish         |
| Generated artifact comparison | Same local environment and commit                       | Docs, schema, and catalog matched their then-current compiled generators in a read-only in-memory comparison |
| Source/distribution surface   | Same local environment and commit                       | Source and `dist` module basenames matched                                                                   |
| Production dependency audit   | `npm audit --omit=dev --json`                           | 9 production dependencies and zero reported vulnerabilities at that time                                     |
| Package dry run               | `npm pack --dry-run --ignore-scripts --json`            | 58 entries; estimated 35,913 packed bytes and 175,434 unpacked bytes; no tarball created                     |

These observations describe the pre-hardening snapshot only. They are not v0.1.0 release-candidate proof, and no fresh `npm ci`, build, test, package install, container, or real MCP-client run was claimed by that audit. The final readiness ledger must replace or supplement them with candidate-commit evidence.

## Release-Candidate Evidence Recorded 2026-07-15

- Source commit: `134b04856861687dfd43ca68d2ba8fe8af20a244`
- Exact npm artifact: `ychampion-agentport-0.1.0.tgz`
- SHA-256: `a167cfcb3e994d60fbadbb1995962d4cd83d6aa856d6d60a3f9e8ce6f9072db7`
- Local environment: Linux 6.8.0-71-generic x86_64; Node 22.22.2; npm 10.9.7

Observed release-candidate results:

- `npm run release:check` passed, including formatting, lint, script syntax, type checking, build, 118 Vitest tests, 16 fixture tests, standalone MCP/config smoke, generated-file stability, strict audit, doctor, public-clean scan, package inspection, and fresh-project tarball acceptance.
- `npm audit --omit=dev --audit-level=high` reported zero vulnerabilities.
- `npm run public-beta:container` passed in a clean Node 22 Linux container.
- The exact tarball was packed once, SHA-256 verified, installed and smoke-tested, then verified again without mutation.
- Package acceptance checked the full command/help surface, a path containing spaces, CLI status semantics, installers, server calls, resources/prompts, file allowlist, shebang, and normalized modes.

Documentation-only commits after the source commit do not change the npm package file allowlist. The tag workflow will nevertheless repack and reverify the final tagged tree before publication.

## Hosted CI Evidence

| Workflow  | URL                                                                                | Observed result                                                                                                                                                  | Status     |
| --------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| CI matrix | [run 29451626741](https://github.com/ychampion/agentport/actions/runs/29451626741) | All five jobs failed in 3–5 seconds with zero steps; GitHub reported failed account payments or a spending limit that must be increased; public-beta was skipped | Unverified |
| CodeQL    | [run 29451626769](https://github.com/ychampion/agentport/actions/runs/29451626769) | Both analyzers failed in 3–4 seconds with zero steps and the same GitHub account annotation                                                                      | Unverified |

The workflow definitions are not evidence that Ubuntu, macOS, Windows, Node 20, Node 22, or Node 24 pass. Record new successful run URLs before launch.

## Real MCP Client Matrix

The tests below installed the exact candidate tarball into a disposable Git repository whose path contained spaces. Generated project configuration, not a checkout-only command, launched the server.

| Date       | Client and version       | OS / architecture               | Node / npm       | Candidate source and artifact                                                                   | Result                                                                                                                                                                                                                               |
| ---------- | ------------------------ | ------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-07-15 | Claude Code 2.1.91       | Linux 6.8.0-71-generic / x86_64 | 22.22.2 / 10.9.7 | `134b048`; exact tarball SHA-256 `a167cfcb…9072db7`                                             | Pass for project registration and health: generated `.mcp.json` connected successfully. A separate noninteractive inference call stalled before API use and was aborted, so no Claude tool-call result is claimed.                   |
| 2026-07-15 | Codex CLI stable 0.144.4 | Linux 6.8.0-71-generic / x86_64 | 22.22.2 / 10.9.7 | `134b048`; exact tarball SHA-256 `a167cfcb…9072db7`; isolated trusted-project Codex base config | Pass: generated `.codex/config.toml` loaded; `example_echo` returned the expected value; an empty call produced sanitized `INPUT_INVALID`; `agentport://catalog` was read and contained no command, argv, values, or absolute paths. |

The installed Codex binary was `0.144.0-alpha.4`; the current stable `0.144.4` package was selected with an isolated `npx` run after the npm registry showed it as the `latest` distribution tag. Codex ignored project configuration until the disposable repository was explicitly trusted in base configuration, matching the documented trust boundary. The temporary config set the client approval policy to `never` only for these bounded read-only fixture checks; AgentPort's generated config does not override the client's approval policy.

## Exact Owner-Run Client Check

Use the exact candidate tarball produced and checksummed by the safe release dispatch; do not silently repack it. Replace the placeholders with recorded values:

```bash
export AGENTPORT_TARBALL=/absolute/path/to/ychampion-agentport-0.1.0.tgz
export AGENTPORT_COMMIT=<full-release-candidate-commit>
test "$(git rev-parse HEAD)" = "$AGENTPORT_COMMIT"
node --version
npm --version
uname -a
claude --version
codex --version

tmp="$(mktemp -d)"
cd "$tmp"
npm init -y
npm install "$AGENTPORT_TARBALL"
./node_modules/.bin/agentport --version
./node_modules/.bin/agentport init
./node_modules/.bin/agentport validate
./node_modules/.bin/agentport test
./node_modules/.bin/agentport audit --strict
./node_modules/.bin/agentport doctor
./node_modules/.bin/agentport install claude-code
./node_modules/.bin/agentport install codex
```

Then, in each client:

1. Trust the temporary project after reviewing `.agentport.yaml` and the generated config.
2. Inspect MCP servers with `/mcp`. From a shell, also record `claude mcp list` and `codex mcp list`.
3. Confirm `example_echo` is listed and call it with a non-secret value.
4. If the client supports resources, read `agentport://manifest`, `agentport://catalog`, and `agentport://docs`; confirm no command/argv, environment/input/default values, absolute paths, or fixture inputs appear. Policy names such as allowlisted environment fields, path fields, and fixture names are expected.
5. Trigger one validation failure and confirm it is intelligible and sanitized.
6. Save a redacted transcript with client version, OS/architecture, Node/npm, tarball SHA-256, full AgentPort commit, command results, and conclusion.

Do not save usernames, private paths, tokens, private manifests, raw client logs, or sensitive screenshots in the repository.

## Local and Package Owner Scripts

Run from the exact candidate commit:

```bash
npm ci
npm run ci:local
npm run release:check
npm run public-beta:container
```

`npm run ci:local` covers format, lint, typecheck, build, unit/integration/example tests, MCP and client-config smoke, generated-file stability, audit, doctor, and the public-clean scan. `release:check` adds package dry-run and a fresh-project tarball install smoke. `public-beta:container` is the clean Node 22 Linux gate when a container engine is available.

The GitHub CI matrix must separately prove Ubuntu Node 20/22/24, macOS Node 22, and Windows Node 22.

## Current Client Configuration References

- Claude Code: [Connect Claude Code to tools via MCP](https://code.claude.com/docs/en/mcp). Project configuration is `.mcp.json`; the client requires project trust/approval and exposes `/mcp` and `claude mcp list` inspection.
- Codex: [Model Context Protocol in Codex](https://developers.openai.com/codex/mcp). Project configuration is `.codex/config.toml` in a trusted project; stdio servers support `command`, `args`, `env`, and `cwd`, with startup/tool timeouts and approval controls. Inspect with `/mcp` or `codex mcp list`.
- MCP current lifecycle: [2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle).
- MCP compatibility lifecycle: [2025-06-18](https://modelcontextprotocol.io/specification/2025-06-18/basic/lifecycle).

Documentation links were reviewed on 2026-07-15. Client behavior and documentation can change; record the actual version used for every check.

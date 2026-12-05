# Architecture

AgentPort is a local TypeScript/Node CLI that turns a reviewed `.agentport.yaml` file into narrow CLI wrappers, MCP tools, generated reference material, and client configuration. It does not send manifests to a hosted service. Its central trust decision is the manifest: a manifest chooses the executable and the permitted command shape, while each invocation supplies only schema-validated values.

This document describes the v0.1.0 release contract. A control is not release evidence by itself; the corresponding tests and release gates must pass at the candidate commit before publication.

## Execution Flow

```mermaid
flowchart LR
  A["Discover .agentport.yaml"] --> B["Parse, normalize, validate"]
  B --> C["Validate tool input"]
  C --> D["Render argv and stdin"]
  D --> E["Resolve jailed cwd and paths"]
  E --> F["Build allowlisted environment"]
  F --> G["Resolve executable with child PATH"]
  G --> H["Spawn without a shell"]
  H --> I["Cap, redact, and summarize result"]
```

The CLI, fixture runner, and MCP server share this execution path so they do not develop different safety semantics.

## Manifest Discovery, Parsing, Normalization, and Validation

AgentPort walks upward from the requested starting directory until it finds `.agentport.yaml`. YAML is parsed into an object, defaults are applied, and the complete normalized manifest is validated with AJV. Unknown manifest fields, invalid risk values, duplicate tool names, invalid JSON Schemas, unsafe redaction expressions, and unsupported shell settings fail before execution. The generated JSON Schema is derived from the same manifest schema used at runtime.

A manifest is policy code, not untrusted data that can be approved blindly. Reviewers must inspect executable names, fallback candidates, argv templates, cwd policy, path fields, environment access, risk labels, limits, and fixtures. YAML aliases or other parser conveniences do not make a manifest trustworthy.

## Template and Argument Rendering

`argv` is an array of template segments. AgentPort renders it directly to an argv array; it does not concatenate a command string or perform shell splitting. An exact placeholder such as `{{path}}` becomes one argument, and an array value expands to multiple arguments. An embedded placeholder such as `--format={{format}}` accepts a scalar only. Objects are rejected.

Exact placeholders omit `undefined`, `null`, and `false`. Zero and the empty string remain explicit arguments; `true` becomes `true`. Missing or false optional values therefore do not produce accidental empty option values.

An input-derived argv value beginning with `-` fails closed before a fixed `--` delimiter. A wrapper may allow it by placing a literal `--` before the placeholder, using a reviewed fixed option prefix such as `--format={{format}}`, or marking every input property that can create the leading value with `x-agentport-allow-leading-hyphen: true`. The extension is an explicit policy choice and should be rare.

Optional `stdin` templates use the same scalar rendering rules. Secrets should be passed through an allowlisted environment variable or stdin, not argv.

## Command Resolution and Fallbacks

AgentPort tries `command` and then `commandCandidates` in manifest order. Absolute paths are checked directly. Relative paths are resolved from the manifest directory. Bare command names are searched with the exact `PATH` that will be given to the child; on Windows, executable extensions are considered using the configured `PATHEXT` behavior.

This alignment prevents validation against one PATH followed by execution with another. It does not make PATH entries trustworthy: a binary earlier in PATH, or a repository-local fallback in an untrusted checkout, can be malicious. The manifest and the environment that selects its binaries both require review.

## Working Directory and Path Policy

`cwdPolicy` chooses the manifest directory, the caller workspace, a fixed relative directory, or an input field. A jailed policy establishes a root and requires the cwd and each declared path input to be relative to and contained by that root. Both `/` and `\` are treated as separators; absolute, drive-qualified, UNC, empty, NUL-containing, and traversal paths are rejected.

Containment is symlink-aware. The jail root is canonicalized and may not itself be a symlink or junction. Existing path components are inspected and symlink/junction traversal is rejected. For a not-yet-existing output, AgentPort checks the nearest existing ancestor with `realpath`. This prevents the common case where a lexically contained path resolves outside the jail.

This is still a user-space check followed by a later process operation. A concurrently modified filesystem can swap a component after validation, and the wrapped binary can ignore the supplied paths entirely. AgentPort does not claim to eliminate time-of-check/time-of-use races. Use a container, VM, or OS sandbox when hostile concurrent mutation or stronger filesystem isolation is in scope.

## Environment Construction

The child environment starts empty. AgentPort copies only names in `envAllowlist` from the parent and then applies explicitly supplied invocation or fixture overrides under the same policy. Wildcards fail closed. The executable search uses `childEnv.PATH`, not an ambient PATH that the child will not receive.

Allowlisting a secret-bearing variable is an explicit exposure to the wrapped executable. Audit flags suspicious names. Redaction reduces accidental reflection in AgentPort-controlled output but is not a substitute for withholding the secret.

## Command Execution and Process Lifecycle

AgentPort spawns an executable and argv array with shell mode disabled. The manifest schema accepts omission or `shell: false`; `shell: true` is invalid, and runtime execution never enables a command shell. This avoids platform-specific shell interpretation of quotes, redirects, pipes, substitutions, and metacharacters in input values.

The executor streams optional stdin with backpressure, captures stdout and stderr, and tracks exit status, signal, timeout, cancellation, truncation, and duration. `successExitCodes` defines semantic success. The CLI exits zero when the wrapped result is `ok`, even if an allowed success code is nonzero; failed wrapped executions use a nonzero CLI status.

A timeout or MCP cancellation terminates the practical process tree rather than only the immediate child: process groups are used where supported, with graceful termination followed by forced termination. Windows uses its platform process-tree termination mechanism. No timeout or cancelled result is reported as successful. Operating-system races can still exist during process creation and teardown.

## Output Capture, Redaction, and Results

`maxOutputBytes` is one combined byte budget across stdout and stderr. Accounting is in bytes, not JavaScript characters. Capture marks truncation and terminates the process tree when the total budget is exceeded so simultaneous streams cannot double the declared limit. If the final captured byte ends inside a multibyte UTF-8 sequence, decoding can produce the replacement character `U+FFFD`; the byte cap still remains exact.

Before output crosses a CLI, MCP, fixture, or diagnostic boundary, AgentPort redacts configured environment values, secret-looking allowed environment values, and reviewed bounded regular-expression patterns. Redaction expressions are validated to avoid known pathological constructs. Redaction is best effort: a wrapped binary can transform, encode, split, hash, or transmit a secret in ways a text redactor cannot recognize.

CLI results replace the resolved executable with its basename, replace rendered argv with an omission-count marker, and express cwd relative to the manifest (or as outside it); raw invocation values are not reflected. MCP results omit all three invocation fields. This reduces machine-path and credential leakage but does not make arbitrary command output safe to publish.

## Fixture Testing

Each tool may declare success and safety fixtures. `agentport test` validates the manifest, executes fixtures through the same renderer, path policy, environment builder, resolver, executor, limits, and redactor as normal calls, and checks exit code and positive/negative stdout or stderr assertions. `testDefaults.prependPath` supports deterministic fixture binaries without changing production command selection.

Fixtures prove only the reviewed cases. Risky wrappers should include success, rejection, and failure cases, and the repository test suite separately exercises cross-cutting adversarial behavior.

## Audit and Doctor

`agentport audit` statically reviews the normalized manifest. It reports missing tests, disabled jail controls, dangerous environment choices, high output limits or timeouts, destructive labels, leading-hyphen opt-ins, repository-local candidates, and other risky combinations. `audit --strict` is a release gate. Audit is not runtime mediation and cannot establish that a selected executable is benign.

`agentport doctor` checks the local project and command availability without executing wrapped tools. Diagnostics are sanitized and prefer relative descriptions rather than leaking absolute machine paths.

## Generated Docs, Schema, and Catalog

`agentport docs`, `agentport schema`, and `agentport catalog` derive artifacts from the same normalized manifest and schema definitions. Generated docs explain the callable contract. The JSON Schema supports editor and validation tooling. The machine-readable catalog carries tool metadata and AgentPort safety capabilities.

Generated local docs and catalogs deliberately describe reviewed policy and can include commands, argv templates, and environment names; treat them as project files and review them before publication. MCP resources use a reduced view: they may expose policy structure such as allowlisted environment names, path-field names, and fixture names, but never environment/input/default values, raw command or argv templates, or absolute paths. The release gate regenerates committed artifacts and fails on drift.

## Client Configuration Installers

`agentport install claude-code`, `agentport install codex`, and `agentport install all` create project-local MCP configuration for the stdio server. Dry-run mode prints the proposed configuration without writing it. The installers quote and encode paths through the target configuration format rather than through a shell, including paths containing spaces. Client approval, timeout, and trust behavior still belongs to the client.

## MCP Server

`agentport serve --stdio` implements a newline-delimited JSON-RPC MCP server. It supports the current `2025-11-25` lifecycle and negotiates the compatible `2025-06-18` revision when requested. `initialize` must be the first request; the client then sends `notifications/initialized`. Operational requests before initialization or after shutdown are rejected, unknown notifications are ignored, and unknown requests receive JSON-RPC errors.

`tools/list` returns sanitized tool metadata and input schemas. `tools/call` validates parameters and uses the shared executor. Destructive tools are not callable over MCP in v0.1.0 because the stdio transport has no AgentPort-owned approval ceremony; CLI users must pass `--allow-risk destructive`. Tool execution failures use MCP tool-result `isError` semantics, while malformed or unknown protocol requests use JSON-RPC errors.

`resources/list` and `resources/read` expose sanitized manifest, catalog, and documentation views. `prompts/list` and `prompts/get` provide constrained-use and review guidance. Errors are reduced to stable codes and sanitized messages. `notifications/cancelled` can cancel an active non-initialization request and releases its process resources. Parent `SIGINT` or `SIGTERM` cancels active work and re-raises the signal; normal stdin EOF stops accepting messages and waits for already accepted, bounded requests. Protocol frames remain the only stdout output.

The MCP server version comes from the package version rather than a second hardcoded value.

## Package and Release Flow

The public package is `@ychampion/agentport`; its installed command is `agentport`. TypeScript compiles to `dist/`, the manifest schema is generated into `schemas/`, and npm packing includes only declared public files. `npm run release:check` runs the local verification and installed-package smoke before publication.

The release workflow first creates one exact npm tarball. Verification, checksum generation, workflow artifact upload, npm publication, and the GitHub Release must all consume that same file rather than independently repacking the tree. A safe manual dispatch may build and inspect the artifact but cannot publish. A version tag matching `package.json` authorizes the release path after owner confirmation.

## Trust Boundaries and Non-Goals

AgentPort constrains what arguments an agent can ask a reviewed wrapper to run. It is not a kernel sandbox, network firewall, container runtime, anti-malware scanner, package trust service, or defense against a malicious wrapped executable. A selected binary inherits all permissions of the operating-system user and may read, modify, spawn, or communicate as those permissions allow.

Risk labels describe intent and drive the explicit destructive controls; `read`, `write`, and `network` labels are not complete OS enforcement boundaries. For untrusted repositories, untrusted executables, valuable credentials, hostile concurrent filesystem access, or high-impact commands, combine AgentPort with least-privilege accounts and OS-level isolation.

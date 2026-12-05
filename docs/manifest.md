# Manifest Reference

AgentPort uses `.agentport.yaml` as the reviewed source of truth for local CLI wrappers. The manifest is policy code: review it before allowing an agent or MCP client to use it.

For complete examples, see [Wrapper recipes](./recipes.md).

## Top-Level Fields

- `version`: Manifest version. v0.1.0 accepts `1`.
- `name`: Project or wrapper-catalog name.
- `description`: Optional human-readable summary.
- `defaults`: Optional defaults applied to each tool before validation.
- `testDefaults`: Optional fixture settings.
- `tools`: One or more tool definitions. Tool names must be unique.

Unknown fields fail validation.

## Tool Fields

- `name`: Stable CLI and MCP identifier.
- `title`: Optional display title.
- `description`: Human-readable purpose and scope.
- `command`: Preferred executable name or path.
- `commandCandidates`: Optional fallback names or paths, tried in order after `command`.
- `argv`: Reviewed argv template array.
- `stdin`: Optional scalar stdin template.
- `inputSchema`: JSON-Schema-like input contract.
- `defaults`: Optional input defaults.
- `risk`: `read`, `write`, `network`, or `destructive`.
- `cwdPolicy`: Working-directory and jail policy.
- `envAllowlist`: Exact environment variable names available to the child.
- `timeoutMs`: Positive process timeout in milliseconds.
- `maxOutputBytes`: Positive combined byte cap across stdout and stderr.
- `successExitCodes`: Codes treated as successful; defaults to `[0]`.
- `secretRedaction`: Environment names and bounded patterns to redact.
- `pathInputs`: Additional nested input fields treated as paths.
- `shell`: Deprecated compatibility spelling. It may be omitted or set to `false`; `true` is invalid and runtime shell execution is disabled.
- `tests`: Fixture tests used by `agentport test`.

Defaults may set `risk`, `cwdPolicy`, `envAllowlist`, `timeoutMs`, `maxOutputBytes`, and `secretRedaction`.

## Command Resolution

```yaml
command: fd
commandCandidates:
  - fdfind
  - tests/fixtures/bin/fd
```

AgentPort tries the primary command and then each candidate. An absolute path is checked directly. A relative path is resolved from the manifest directory. A bare name is searched with the exact allowlisted PATH passed to the child; Windows executable extensions are considered where applicable.

Fallbacks improve portability but enlarge the review surface. A repository-local candidate in an untrusted checkout has the current user's OS permissions.

## argv Templates

Exact placeholders become argv elements without shell parsing:

```yaml
argv:
  - "--query"
  - "{{query}}"
  - "--"
  - "{{paths}}"
```

Exact array placeholders expand to multiple arguments. `undefined`, `null`, and `false` exact values are omitted. Zero and the empty string are retained; `true` renders as `true`. AgentPort never whitespace-splits the result, so `hello world` remains one argument.

Embedded placeholders are supported for scalar values:

```yaml
argv:
  - "--format={{format}}"
```

An object in either position is rejected rather than coerced.

### Leading-Hyphen Inputs

A placeholder controlled by a caller fails closed when it makes an argv value begin with `-` before the wrapper's fixed end-of-options delimiter. A reviewed fixed option prefix such as `--format={{format}}` remains allowed. Prefer a fixed `--` for positional values:

```yaml
argv:
  - "--"
  - "{{path}}"
```

If the wrapped CLI intentionally expects caller-selected options, authorize only that schema property:

```yaml
inputSchema:
  type: object
  properties:
    selector:
      type: string
      x-agentport-allow-leading-hyphen: true
```

This extension is a security-sensitive manifest decision. It applies to placeholders for that field, including nested field paths, array items, and leading embedded values. It does not enable shell interpretation.

## stdin Templates

Use stdin for CLIs designed to read content from standard input:

```yaml
stdin: "{{body}}"
```

stdin placeholders accept scalar values. Prefer stdin or a narrowly allowlisted environment variable for secrets; do not put secrets in argv.

## Input Schema Extensions

AgentPort supports ordinary JSON Schema fields needed by the manifest plus:

- `x-agentport-path: true`: Treat the property value as a jailed path.
- `x-agentport-allow-leading-hyphen: true`: Allow this placeholder field to contribute to a leading `-` before fixed `--`.

Invalid schemas or schemas that cannot compile fail before execution.

## Working Directory and Path Jail

```yaml
cwdPolicy:
  mode: manifest
  jail: true
```

Modes:

- `manifest`: Run from the manifest directory.
- `workspace`: Run from the caller's workspace when it is within the allowed root.
- `fixed`: Run from `cwdPolicy.path`. A jailed value must be relative to the jail root; an unjailed policy can resolve an absolute value but is less portable and receives audit scrutiny.
- `input`: Read the cwd from `cwdPolicy.field`.

`jailRoot` may choose a different relative root. Avoid absolute machine-specific roots in a portable manifest.

Jailed paths must be nonempty and relative. AgentPort rejects traversal, absolute paths, drive-qualified paths, UNC paths, NULs, symlink/junction roots, and existing symlinked components. A not-yet-existing output is checked through its nearest existing ancestor. Both slash styles are treated as separators on every platform.

The jail is not an OS sandbox and cannot eliminate filesystem races after validation. See [Safety model](./safety.md).

Mark path fields either in the schema or explicitly:

```yaml
inputSchema:
  type: object
  properties:
    output:
      type: string
      x-agentport-path: true
pathInputs:
  - output
```

Nested paths use dotted names. Arrays are checked item by item.

## Environment and Redaction

```yaml
envAllowlist:
  - PATH
secretRedaction:
  env:
    - API_TOKEN
  patterns:
    - "Bearer [A-Za-z0-9._-]+"
  replacement: "[REDACTED]"
```

The child environment contains only exact allowlisted names and permitted explicit overrides; `*` and wildcard-like entries fail closed. Executable lookup uses the child PATH. Allowlisting a secret exposes it to the executable even if later output is redacted.

Patterns must be bounded and pass validation that rejects constructs associated with unpredictable runtime. Redaction covers AgentPort-controlled results, errors, MCP output, fixtures, and diagnostics, but cannot recognize every transformation a child can perform.

## Process and Output Limits

`timeoutMs` applies to the process operation. On timeout, output overflow, cancellation, or shutdown, AgentPort terminates the practical process tree and reports failure.

`maxOutputBytes` is one total byte budget shared by stdout and stderr. It is not a per-stream character limit. Truncated output is reported. If the cap cuts through a multibyte UTF-8 sequence, decoded text may end with `U+FFFD`; the raw-byte limit remains exact.

## Risk Labels

- `read`: intended to inspect state.
- `write`: intended to change local state.
- `network`: intended to access remote systems.
- `destructive`: intended for difficult-to-reverse operations.

Labels communicate intent and feed audit. They are not OS permissions. `agentport run` requires `--allow-risk destructive` for destructive tools. AgentPort denies destructive tools over MCP in v0.1.0 because it does not own the client's human-approval ceremony.

## Success Exit Codes

Some CLIs use nonzero codes for expected states:

```yaml
successExitCodes: [0, 1]
```

AgentPort sets `ok` from this list. The CLI exits zero when `ok` is true and returns a nonzero status when it is false; structured output retains the wrapped exit code.

## Fixture Tests

```yaml
tests:
  - name: finds expected output
    input:
      query: AgentPort
    expect:
      exitCode: 0
      stdoutContains:
        - AgentPort
      stderrNotContains:
        - secret
```

Supported expectations are `exitCode`, `stdoutContains`, `stderrContains`, `stdoutNotContains`, and `stderrNotContains`. Fixtures use the production rendering and execution path. Include rejection cases for risky wrappers; fixtures are examples, not proof of executable integrity.

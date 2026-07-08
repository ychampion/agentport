# Manifest Reference

AgentPort uses `.agentport.yaml` as the source of truth for CLI wrappers.

For copy-paste examples, see [Wrapper recipes](./recipes.md).

## Top-Level Fields

- `version`: Manifest version. Current value is `1`.
- `name`: Project or wrapper catalog name.
- `description`: Optional human-readable summary.
- `defaults`: Optional default values applied to tools before validation.
- `testDefaults`: Optional fixture-test settings.
- `tools`: Tool definitions.

## Tool Fields

- `name`: Stable MCP and CLI identifier.
- `title`: Optional display title.
- `description`: Human-readable tool purpose.
- `command`: Executable name or path.
- `commandCandidates`: Optional fallback executable names or paths. AgentPort tries `command` first, then these candidates in order.
- `argv`: Array of argv template segments.
- `stdin`: Optional stdin template for CLIs that read standard input.
- `inputSchema`: JSON-schema-like object for input validation.
- `defaults`: Optional input defaults.
- `risk`: One of `read`, `write`, `network`, or `destructive`.
- `cwdPolicy`: Working-directory policy.
- `envAllowlist`: Environment variable names allowed into the process.
- `timeoutMs`: Kill timeout in milliseconds.
- `maxOutputBytes`: Maximum captured stdout or stderr bytes.
- `successExitCodes`: Exit codes that count as successful. Defaults to `[0]`.
- `secretRedaction`: Env names and regex patterns to redact.
- `pathInputs`: Input fields that must stay inside the path jail.
- `shell`: Optional explicit shell mode. Default is `false`.
- `tests`: Fixture tests for `agentport test`.

## Command Fallbacks

Use `commandCandidates` when a wrapper has a compatible fallback command. This is useful for portable examples and for platforms where the same tool has different binary names:

```yaml
command: fd
commandCandidates:
  - fdfind
  - tests/fixtures/bin/fd
```

Relative candidate paths are resolved from the manifest directory. The primary `command` remains the preferred executable.

## argv Templates

Exact placeholders become argv elements:

```yaml
argv:
  - "{{query}}"
  - "{{path}}"
```

Array values expand into multiple argv elements. Embedded placeholders are supported only for scalar values:

```yaml
argv:
  - "--format={{format}}"
```

AgentPort does not split rendered strings on whitespace. `hello world` remains one argv value.

## stdin Templates

Some CLIs read input from stdin instead of file paths or argv. Use `stdin` for that shape:

```yaml
stdin: "{{body}}"
```

The same scalar placeholder rules apply as argv templates.

## Success Exit Codes

Some useful CLIs return non-zero status for expected states. For example, `git diff --no-index` returns `1` when files differ. Declare those codes so MCP clients see `ok: true`:

```yaml
successExitCodes: [0, 1]
```

## Path Inputs

Mark path-like inputs with `x-agentport-path: true` and/or list them in `pathInputs`.

```yaml
inputSchema:
  type: object
  properties:
    path:
      type: string
      x-agentport-path: true
pathInputs:
  - path
```

Path inputs must be relative and must resolve inside the configured jail root.

## cwd Policy

```yaml
cwdPolicy:
  mode: manifest
  jail: true
```

Supported modes:

- `manifest`: Run from the manifest directory.
- `workspace`: Run from the current process working directory, clamped to the jail when needed.
- `fixed`: Run from a fixed path relative to the manifest.
- `input`: Read cwd from an input field.

`jailRoot` can override the default jail root, but should stay relative to the manifest for reviewability.

## Tests

Each tool can define fixture tests:

```yaml
tests:
  - name: finds expected output
    input:
      query: AgentPort
    expect:
      exitCode: 0
      stdoutContains:
        - AgentPort
```

Supported expectations:

- `exitCode`
- `stdoutContains`
- `stderrContains`
- `stdoutNotContains`
- `stderrNotContains`

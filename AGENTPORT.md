# agentport-examples AgentPort Tools

Working example wrappers for common developer CLIs.

## Safety Model

- Commands run as argv arrays by default, without shell interpolation.
- Inputs are validated against each tool input schema before execution.
- cwd policies are jailed to the manifest directory unless explicitly changed.
- Environment variables are passed only when allowlisted.
- Output is capped, timeouts kill long-running processes, and configured secrets are redacted.

## Tools

### bun_test

Run bun test against the JavaScript fixture test.

- Command: `bun test {{path}}`
- Command fallbacks: `tests/fixtures/bin/bun`
- Risk: `read`
- Success exit codes: `0`
- Timeout: `30000ms`
- Output cap: `262144 bytes`
- cwd policy: `manifest`

Input schema:

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "path": {
      "type": "string",
      "default": "examples/fixtures/bun/math.test.js",
      "x-agentport-path": true
    }
  }
}
```

Fixture tests:

- runs Bun fixture tests

### cargo_test

Run cargo test against the Rust fixture crate.

- Command: `cargo test --manifest-path {{manifestPath}} --quiet`
- Command fallbacks: `tests/fixtures/bin/cargo`
- Risk: `read`
- Success exit codes: `0`
- Timeout: `30000ms`
- Output cap: `262144 bytes`
- cwd policy: `manifest`

Input schema:

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "manifestPath": {
      "type": "string",
      "default": "examples/fixtures/cargo/Cargo.toml",
      "x-agentport-path": true
    }
  }
}
```

Fixture tests:

- runs Rust fixture tests

### fd

Find files by pattern while keeping searched paths inside the manifest jail.

- Command: `fd {{pattern}} {{path}}`
- Command fallbacks: `fdfind`, `tests/fixtures/bin/fd`
- Risk: `read`
- Success exit codes: `0`
- Timeout: `5000ms`
- Output cap: `65536 bytes`
- cwd policy: `manifest`

Input schema:

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": [
    "pattern"
  ],
  "properties": {
    "pattern": {
      "type": "string"
    },
    "path": {
      "type": "string",
      "default": "examples/fixtures/search",
      "x-agentport-path": true
    }
  }
}
```

Fixture tests:

- finds notes file with fd-compatible fixture

### git_diff

Compare two fixture files with git diff without requiring a repository checkout.

- Command: `git diff --no-index -- {{left}} {{right}}`
- Risk: `read`
- Success exit codes: `0, 1`
- Timeout: `5000ms`
- Output cap: `131072 bytes`
- cwd policy: `manifest`

Input schema:

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "left": {
      "type": "string",
      "default": "examples/fixtures/diff/a.txt",
      "x-agentport-path": true
    },
    "right": {
      "type": "string",
      "default": "examples/fixtures/diff/b.txt",
      "x-agentport-path": true
    }
  }
}
```

Fixture tests:

- shows fixture difference

### git_status

Show short status for the current repository.

- Command: `git status --short`
- Risk: `read`
- Success exit codes: `0`
- Timeout: `5000ms`
- Output cap: `131072 bytes`
- cwd policy: `manifest`

Input schema:

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {}
}
```

Fixture tests:

- reports status successfully

### jq

Query a local JSON fixture with jq.

- Command: `jq {{filter}} {{path}}`
- Command fallbacks: `tests/fixtures/bin/jq`
- Risk: `read`
- Success exit codes: `0`
- Timeout: `5000ms`
- Output cap: `65536 bytes`
- cwd policy: `manifest`

Input schema:

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": [
    "filter"
  ],
  "properties": {
    "filter": {
      "type": "string",
      "default": ".name"
    },
    "path": {
      "type": "string",
      "default": "examples/fixtures/data/tool.json",
      "x-agentport-path": true
    }
  }
}
```

Fixture tests:

- extracts tool name

### pytest

Run pytest against a fixture test directory.

- Command: `pytest {{path}}`
- Command fallbacks: `tests/fixtures/bin/pytest`
- Risk: `read`
- Success exit codes: `0`
- Timeout: `10000ms`
- Output cap: `131072 bytes`
- cwd policy: `manifest`

Input schema:

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "path": {
      "type": "string",
      "default": "examples/fixtures/python",
      "x-agentport-path": true
    }
  }
}
```

Fixture tests:

- runs pytest-compatible fixture

### rg

Search fixture text with ripgrep using argv-array execution.

- Command: `rg {{query}} {{path}}`
- Command fallbacks: `tests/fixtures/bin/rg`
- Risk: `read`
- Success exit codes: `0`
- Timeout: `5000ms`
- Output cap: `65536 bytes`
- cwd policy: `manifest`

Input schema:

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": [
    "query"
  ],
  "properties": {
    "query": {
      "type": "string",
      "description": "Search pattern passed as one argv value."
    },
    "path": {
      "type": "string",
      "default": "examples/fixtures/search",
      "description": "Relative path to search.",
      "x-agentport-path": true
    }
  }
}
```

Fixture tests:

- finds AgentPort in fixture notes

# agentport-examples AgentPort Tools

Working example wrappers for common developer CLIs.

## Safety Model

- Commands run as argv arrays; shell execution is disabled in v0.1.
- Inputs are validated against each tool input schema before execution.
- Input-derived argv values beginning with `-` are rejected before a fixed `--` delimiter unless the reviewed schema explicitly opts in.
- Jailed cwd and path inputs reject lexical escapes and existing symlink/junction components.
- Environment variables are passed only when allowlisted.
- Total captured output is byte-capped, timeouts terminate process trees, and configured secrets are redacted.
- AgentPort is a policy constraint, not an OS sandbox; wrapped binaries keep the current user's permissions.

## Tools

### bun_test

Run bun test against the JavaScript fixture test.

- Command: `bun test {{path}}`
- Command fallbacks: `tests/fixtures/bin/bun`
- Risk: `read`
- Success exit codes: `0`
- Timeout: `30000ms`
- Total output cap: `262144 bytes`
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
- Total output cap: `262144 bytes`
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
- Total output cap: `65536 bytes`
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
- Total output cap: `131072 bytes`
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
- Total output cap: `131072 bytes`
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

### glob_files

Find files by glob pattern without relying on shell expansion.

- Command: `fd --glob {{pattern}} {{path}}`
- Command fallbacks: `fdfind`, `tests/fixtures/bin/fd`
- Risk: `read`
- Success exit codes: `0`
- Timeout: `5000ms`
- Total output cap: `65536 bytes`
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
      "type": "string",
      "default": "*.md"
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

- matches markdown fixture

### grep_text

Search text with line and column numbers while keeping paths inside the manifest jail.

- Command: `rg --line-number --column --glob {{glob}} {{query}} {{path}}`
- Command fallbacks: `tests/fixtures/bin/rg`
- Risk: `read`
- Success exit codes: `0, 1`
- Timeout: `5000ms`
- Total output cap: `65536 bytes`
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
      "description": "Search text passed as one argv value."
    },
    "glob": {
      "type": "string",
      "default": "*.md",
      "description": "File glob passed to ripgrep without shell expansion."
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

- finds text with line metadata

### jq

Query a local JSON fixture with jq.

- Command: `jq {{filter}} {{path}}`
- Command fallbacks: `tests/fixtures/bin/jq`
- Risk: `read`
- Success exit codes: `0`
- Timeout: `5000ms`
- Total output cap: `65536 bytes`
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

### list_files

List files below a reviewed path while keeping traversal inside the manifest jail.

- Command: `fd --type f --glob * {{path}}`
- Command fallbacks: `fdfind`, `tests/fixtures/bin/fd`
- Risk: `read`
- Success exit codes: `0`
- Timeout: `5000ms`
- Total output cap: `65536 bytes`
- cwd policy: `manifest`

Input schema:

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "path": {
      "type": "string",
      "default": "examples/fixtures/search",
      "x-agentport-path": true
    }
  }
}
```

Fixture tests:

- lists fixture file

### node_check

Syntax-check a JavaScript file without executing it.

- Command: `node --check {{path}}`
- Risk: `read`
- Success exit codes: `0`
- Timeout: `5000ms`
- Total output cap: `65536 bytes`
- cwd policy: `manifest`

Input schema:

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "path": {
      "type": "string",
      "default": "examples/fixtures/node/syntax-ok.js",
      "x-agentport-path": true
    }
  }
}
```

Fixture tests:

- syntax-checks JavaScript fixture

### npm_test

Run npm test for a reviewed package directory.

- Command: `npm --prefix {{project}} test --silent`
- Risk: `write`
- Success exit codes: `0`
- Timeout: `30000ms`
- Total output cap: `262144 bytes`
- cwd policy: `manifest`

Input schema:

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "project": {
      "type": "string",
      "default": "examples/fixtures/npm",
      "x-agentport-path": true
    }
  }
}
```

Fixture tests:

- runs npm fixture test script

### prettier_check

Check formatting for a reviewed path with Prettier.

- Command: `prettier --check {{path}}`
- Command fallbacks: `tests/fixtures/bin/prettier`
- Risk: `read`
- Success exit codes: `0`
- Timeout: `30000ms`
- Total output cap: `262144 bytes`
- cwd policy: `manifest`

Input schema:

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "path": {
      "type": "string",
      "default": "examples/fixtures/format/good.json",
      "x-agentport-path": true
    }
  }
}
```

Fixture tests:

- checks formatted JSON fixture

### pytest

Run pytest against a fixture test directory.

- Command: `pytest {{path}}`
- Command fallbacks: `tests/fixtures/bin/pytest`
- Risk: `read`
- Success exit codes: `0`
- Timeout: `10000ms`
- Total output cap: `131072 bytes`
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

### read_file_head

Read the first N lines of one reviewed file without exposing arbitrary shell access.

- Command: `head -n {{lines}} -- {{path}}`
- Command fallbacks: `tests/fixtures/bin/head`
- Risk: `read`
- Success exit codes: `0`
- Timeout: `5000ms`
- Total output cap: `65536 bytes`
- cwd policy: `manifest`

Input schema:

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "lines": {
      "type": "integer",
      "default": 20,
      "minimum": 1,
      "maximum": 200
    },
    "path": {
      "type": "string",
      "default": "examples/fixtures/search/notes.md",
      "x-agentport-path": true
    }
  }
}
```

Fixture tests:

- reads first lines of fixture

### rg

Search fixture text with ripgrep using argv-array execution.

- Command: `rg {{query}} {{path}}`
- Command fallbacks: `tests/fixtures/bin/rg`
- Risk: `read`
- Success exit codes: `0`
- Timeout: `5000ms`
- Total output cap: `65536 bytes`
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

### tsc_no_emit

Type-check a TypeScript project without writing build output.

- Command: `tsc --project {{config}} --pretty false --noEmit`
- Command fallbacks: `tests/fixtures/bin/tsc`
- Risk: `read`
- Success exit codes: `0`
- Timeout: `30000ms`
- Total output cap: `262144 bytes`
- cwd policy: `manifest`

Input schema:

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "config": {
      "type": "string",
      "default": "examples/fixtures/typescript/tsconfig.json",
      "x-agentport-path": true
    }
  }
}
```

Fixture tests:

- type-checks TypeScript fixture

# Wrapper Recipes

These snippets are starting points. Review risk, paths, env, output caps, and tests before exposing any wrapper to an agent.

## Search Files With rg

```yaml
- name: search
  description: Search project files with ripgrep.
  command: rg
  argv:
    - "{{query}}"
    - "{{path}}"
  inputSchema:
    type: object
    additionalProperties: false
    required: [query]
    properties:
      query:
        type: string
      path:
        type: string
        default: src
        x-agentport-path: true
  risk: read
  cwdPolicy:
    mode: manifest
    jail: true
  envAllowlist: [PATH]
  timeoutMs: 5000
  maxOutputBytes: 65536
  successExitCodes: [0, 1]
  pathInputs: [path]
  tests:
    - name: finds expected text
      input:
        query: AgentPort
      expect:
        exitCode: 0
```

## Inspect Git Status

```yaml
- name: git_status
  description: Show short git status.
  command: git
  argv: [status, --short]
  inputSchema:
    type: object
    additionalProperties: false
    properties: {}
  risk: read
  cwdPolicy:
    mode: manifest
    jail: true
  envAllowlist: [PATH, HOME]
  timeoutMs: 5000
  maxOutputBytes: 131072
  tests:
    - name: status runs
      input: {}
      expect:
        exitCode: 0
```

## Query JSON With jq

```yaml
- name: jq_file
  description: Query a JSON file with jq.
  command: jq
  argv:
    - "{{filter}}"
    - "{{path}}"
  inputSchema:
    type: object
    additionalProperties: false
    required: [filter]
    properties:
      filter:
        type: string
        default: .
      path:
        type: string
        default: data.json
        x-agentport-path: true
  risk: read
  cwdPolicy:
    mode: manifest
    jail: true
  envAllowlist: [PATH]
  timeoutMs: 5000
  maxOutputBytes: 65536
  pathInputs: [path]
  tests:
    - name: reads name
      input:
        filter: .name
      expect:
        exitCode: 0
```

## Grep Text With rg

```yaml
- name: grep_text
  description: Search text with line and column numbers.
  command: rg
  argv:
    - --line-number
    - --column
    - --glob
    - "{{glob}}"
    - "{{query}}"
    - "{{path}}"
  inputSchema:
    type: object
    additionalProperties: false
    required: [query]
    properties:
      query:
        type: string
      glob:
        type: string
        default: "*.ts"
      path:
        type: string
        default: src
        x-agentport-path: true
  risk: read
  cwdPolicy:
    mode: manifest
    jail: true
  envAllowlist: [PATH, NO_COLOR]
  timeoutMs: 5000
  maxOutputBytes: 65536
  successExitCodes: [0, 1]
  pathInputs: [path]
  tests:
    - name: finds expected text
      input:
        query: AgentPort
      expect:
        exitCode: 0
```

## Glob Files Without Shell Expansion

```yaml
- name: glob_files
  description: Find files by glob pattern without relying on shell expansion.
  command: fd
  argv: [--glob, "{{pattern}}", "{{path}}"]
  inputSchema:
    type: object
    additionalProperties: false
    required: [pattern]
    properties:
      pattern:
        type: string
        default: "*.md"
      path:
        type: string
        default: .
        x-agentport-path: true
  risk: read
  cwdPolicy:
    mode: manifest
    jail: true
  envAllowlist: [PATH]
  timeoutMs: 5000
  maxOutputBytes: 65536
  pathInputs: [path]
  tests:
    - name: finds markdown
      input:
        pattern: "*.md"
      expect:
        exitCode: 0
```

## List Files

```yaml
- name: list_files
  description: List files below a reviewed path.
  command: fd
  argv: [--type, f, --glob, "*", "{{path}}"]
  inputSchema:
    type: object
    additionalProperties: false
    properties:
      path:
        type: string
        default: .
        x-agentport-path: true
  risk: read
  cwdPolicy:
    mode: manifest
    jail: true
  envAllowlist: [PATH]
  timeoutMs: 5000
  maxOutputBytes: 65536
  pathInputs: [path]
  tests:
    - name: lists files
      input: {}
      expect:
        exitCode: 0
```

## Read File Head

```yaml
- name: read_file_head
  description: Read the first N lines of one reviewed file.
  command: head
  argv: [-n, "{{lines}}", "{{path}}"]
  inputSchema:
    type: object
    additionalProperties: false
    properties:
      lines:
        type: integer
        default: 80
        minimum: 1
        maximum: 200
      path:
        type: string
        x-agentport-path: true
  risk: read
  cwdPolicy:
    mode: manifest
    jail: true
  envAllowlist: [PATH]
  timeoutMs: 5000
  maxOutputBytes: 65536
  pathInputs: [path]
  tests:
    - name: reads fixture
      input:
        path: README.md
        lines: 20
      expect:
        exitCode: 0
```

## Run Python Tests

```yaml
- name: pytest
  description: Run pytest for a reviewed path.
  command: pytest
  argv:
    - "{{path}}"
  inputSchema:
    type: object
    additionalProperties: false
    properties:
      path:
        type: string
        default: tests
        x-agentport-path: true
  risk: read
  cwdPolicy:
    mode: manifest
    jail: true
  envAllowlist: [PATH, PYTHONPATH]
  timeoutMs: 30000
  maxOutputBytes: 262144
  pathInputs: [path]
  tests:
    - name: pytest starts
      input: {}
      expect:
        exitCode: 0
```

## Run Package Tests

```yaml
- name: npm_test
  description: Run npm test for a reviewed package directory.
  command: npm
  argv: [--prefix, "{{project}}", test, --silent]
  inputSchema:
    type: object
    additionalProperties: false
    properties:
      project:
        type: string
        default: .
        x-agentport-path: true
  risk: write
  cwdPolicy:
    mode: manifest
    jail: true
  envAllowlist: [PATH, HOME, CI]
  timeoutMs: 60000
  maxOutputBytes: 524288
  pathInputs: [project]
  tests:
    - name: npm test starts
      input: {}
      expect:
        exitCode: 0
```

## Syntax-Check JavaScript

```yaml
- name: node_check
  description: Syntax-check a JavaScript file without executing it.
  command: node
  argv: [--check, "{{path}}"]
  inputSchema:
    type: object
    additionalProperties: false
    properties:
      path:
        type: string
        default: src/index.js
        x-agentport-path: true
  risk: read
  cwdPolicy:
    mode: manifest
    jail: true
  envAllowlist: [PATH]
  timeoutMs: 5000
  maxOutputBytes: 65536
  pathInputs: [path]
  tests:
    - name: syntax check starts
      input: {}
      expect:
        exitCode: 0
```

## Type-Check TypeScript

```yaml
- name: tsc_no_emit
  description: Type-check a TypeScript project without writing build output.
  command: tsc
  argv: [--project, "{{config}}", --pretty, "false", --noEmit]
  inputSchema:
    type: object
    additionalProperties: false
    properties:
      config:
        type: string
        default: tsconfig.json
        x-agentport-path: true
  risk: read
  cwdPolicy:
    mode: manifest
    jail: true
  envAllowlist: [PATH, HOME, NO_COLOR]
  timeoutMs: 30000
  maxOutputBytes: 262144
  pathInputs: [config]
  tests:
    - name: typecheck starts
      input: {}
      expect:
        exitCode: 0
```

## Check Formatting

```yaml
- name: prettier_check
  description: Check formatting for a reviewed path with Prettier.
  command: prettier
  argv: [--check, "{{path}}"]
  inputSchema:
    type: object
    additionalProperties: false
    properties:
      path:
        type: string
        default: .
        x-agentport-path: true
  risk: read
  cwdPolicy:
    mode: manifest
    jail: true
  envAllowlist: [PATH, HOME, NO_COLOR]
  timeoutMs: 30000
  maxOutputBytes: 262144
  pathInputs: [path]
  tests:
    - name: prettier check starts
      input: {}
      expect:
        exitCode: 0
```

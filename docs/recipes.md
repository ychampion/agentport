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
  description: Run npm test.
  command: npm
  argv: [test]
  inputSchema:
    type: object
    additionalProperties: false
    properties: {}
  risk: read
  cwdPolicy:
    mode: manifest
    jail: true
  envAllowlist: [PATH, HOME, CI]
  timeoutMs: 60000
  maxOutputBytes: 524288
  tests:
    - name: npm test starts
      input: {}
      expect:
        exitCode: 0
```

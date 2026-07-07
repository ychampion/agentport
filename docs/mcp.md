# MCP Server

AgentPort exposes manifest tools over MCP stdio:

```bash
agentport serve --stdio
```

The server implements the core local flow:

- `initialize`
- `tools/list`
- `tools/call`
- `resources/list`
- `resources/read`
- `prompts/list`
- `prompts/get`

`tools/list` returns deterministic tool metadata from `.agentport.yaml`, including each tool name, title, description, and input schema.

`tools/call` executes the selected wrapper with safe AgentPort execution and returns JSON as MCP text content:

```json
{
  "tool": "jq",
  "command": "jq",
  "argv": [".name", "examples/fixtures/data/tool.json"],
  "cwd": "/repo",
  "exitCode": 0,
  "signal": null,
  "ok": true,
  "stdout": "\"agentport\"\n",
  "stderr": "",
  "timedOut": false,
  "outputTruncated": false,
  "durationMs": 19
}
```

The server also exposes resources for:

- `agentport://manifest`
- `agentport://catalog`
- `agentport://docs`

Prompts provide safe tool-use and manifest-review guidance for clients that surface MCP prompts.

## Agent Config

Generate Claude Code config:

```bash
agentport install claude-code
```

Generate Codex config:

```bash
agentport install codex
```

See [Agent setup](./agent-setup.md) for exact files and dry-run options.

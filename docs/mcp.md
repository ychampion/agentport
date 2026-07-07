# MCP Server

AgentPort exposes manifest tools over MCP stdio:

```bash
agentport serve --stdio
```

The server implements the core local flow:

- `initialize`
- `tools/list`
- `tools/call`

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
  "stdout": "\"agentport\"\n",
  "stderr": "",
  "timedOut": false,
  "outputTruncated": false,
  "durationMs": 19
}
```

The implementation follows MCP's JSON-RPC stdio shape and keeps server capabilities minimal: tools only, no resources or prompts in v0.1.

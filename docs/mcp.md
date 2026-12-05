# MCP Server

AgentPort exposes reviewed manifest tools over local MCP stdio:

```bash
agentport serve --stdio
```

stdout is reserved for newline-delimited JSON-RPC frames. Diagnostics go to sanitized stderr, and EOF shuts down active work.

## Protocol Versions and Lifecycle

The v0.1.0 server implements the current MCP `2025-11-25` lifecycle and negotiates `2025-06-18` for compatible clients. The client proposes a supported protocol version during `initialize`; the server returns the negotiated version and the package-derived AgentPort version.

Lifecycle order is strict:

1. `initialize` is the first request.
2. The client sends `notifications/initialized`.
3. Tools, resources, and prompts may be used.
4. EOF or transport shutdown stops active work and closes the server.

Operational requests before initialization and reinitialization are rejected. For another proposed protocol version, the server returns its preferred supported version so the client can either continue under the MCP negotiation rules or disconnect. Unknown requests receive JSON-RPC method errors; unknown notifications are ignored. Notifications never receive responses.

Primary references:

- [MCP 2025-11-25 lifecycle](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle)
- [MCP 2025-06-18 lifecycle](https://modelcontextprotocol.io/specification/2025-06-18/basic/lifecycle)
- [MCP cancellation](https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/cancellation)

## Tools

`tools/list` returns each tool's name, title, description, input schema, and risk-oriented annotations. It does not expose the executable, argv template, environment names, local roots, fixtures, or other manifest policy internals.

`tools/call` validates the request and executes through the same renderer, jail, environment, resolver, process-tree, output-cap, and redaction path as the CLI. Raw invocation values, resolved executables, rendered argv, and cwd are omitted from the MCP result. A result includes execution status, redacted stdout/stderr, timeout/truncation/cancellation state, and duration. The CLI's separate structured result uses only an executable basename, an argv omission-count marker, and a cwd relative to the manifest.

Example shape:

```json
{
  "tool": "jq",
  "exitCode": 0,
  "signal": null,
  "ok": true,
  "stdout": "\"agentport\"\n",
  "stderr": "",
  "timedOut": false,
  "outputTruncated": false,
  "cancelled": false,
  "durationMs": 19
}
```

Invalid tool names or parameters are protocol errors. A wrapper spawn, timeout, non-success exit, cancellation, or output-limit failure is returned as an MCP tool result with `isError: true` and sanitized content, following the [MCP tools error model](https://modelcontextprotocol.io/specification/2025-11-25/server/tools). No internal error object or sensitive input is serialized.

### Destructive Tools

AgentPort denies `destructive` tools over MCP in v0.1.0. MCP clients differ in approval UX, and the local stdio server cannot prove that a human approved a particular destructive call. Use the CLI and pass the explicit release-time control:

```bash
agentport run destructive_tool --allow-risk destructive
```

Other risk labels remain intent metadata and audit input, not OS permissions.

## Cancellation and Process Lifetime

For an active non-initialization request, `notifications/cancelled` identifies the request ID. AgentPort stops its process tree, frees resources, and does not emit a later response for the cancelled request. Initialization is not cancellable. Completion and cancellation can race; once a response has been sent, a later cancellation is ignored.

Timeouts, output overflow, transport shutdown, and cancellation all use the same process-tree termination path and cannot report `ok: true`.

## Resources

`resources/list` and `resources/read` expose:

- `agentport://manifest`: sanitized tool names, descriptions, schemas, risk, and limits;
- `agentport://catalog`: sanitized machine-readable capabilities;
- `agentport://docs`: generated public wrapper documentation.

These views intentionally omit commands, argv templates, environment/input/default values, cwd roots, local absolute paths, and fixture inputs. They may expose policy names and structure, including allowlisted environment names, path-field names, fixture names, descriptions, and schemas. Those names and descriptions must not contain secrets. See the [MCP resources specification](https://modelcontextprotocol.io/specification/2025-11-25/server/resources).

## Prompts

`prompts/list` and `prompts/get` provide guidance for constrained tool use and manifest review. Prompts do not grant permissions or bypass input validation, risk controls, or client approval.

## Errors and Limits

AgentPort distinguishes JSON-RPC protocol errors from tool execution failures. Error responses use stable codes and bounded, redacted messages. Malformed JSON, invalid request objects, duplicate or unknown methods, invalid parameters, oversized input lines, and requests in the wrong lifecycle state fail without dumping raw request values.

The MCP server inherits each tool's timeout and combined output-byte cap. Client-side timeouts can be shorter and may trigger cancellation.

## Client Configuration

Generate project configuration:

```bash
agentport install claude-code
agentport install codex
```

Use `--dry-run` to inspect output before writing. Current official setup references are [Claude Code MCP](https://code.claude.com/docs/en/mcp) and [Codex MCP](https://developers.openai.com/codex/mcp). See [Agent setup](./agent-setup.md) for the files produced and [Compatibility proof](./compatibility.md) for evidence status.

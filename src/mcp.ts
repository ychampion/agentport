import { once } from "node:events";
import { isAgentPortError } from "./errors.js";
import { executeTool } from "./executor.js";
import { getTool } from "./manifest.js";
import type {
  AgentPortManifest,
  AgentPortTool,
  JsonSchema,
  LoadedManifest,
  RunResult
} from "./types.js";
import { agentPortVersion } from "./version.js";

export const MCP_PROTOCOL_VERSION = "2025-11-25";
export const MCP_COMPATIBLE_PROTOCOL_VERSION = "2025-06-18";
export const MCP_MAX_MESSAGE_BYTES = 1024 * 1024;
export const MCP_MAX_CONCURRENT_REQUESTS = 8;

const supportedProtocolVersions = new Set([MCP_PROTOCOL_VERSION, MCP_COMPATIBLE_PROTOCOL_VERSION]);

type RpcId = string | number;
type LifecycleState = "uninitialized" | "awaiting-initialized" | "ready";

interface RpcRequest {
  jsonrpc: "2.0";
  id?: RpcId;
  method: string;
  params?: unknown;
}

interface RpcError {
  code: number;
  message: string;
}

type RpcOutcome = { result: unknown } | { error: RpcError };

interface InFlightRequest {
  controller: AbortController;
  method: string;
  task: Promise<void>;
}

interface PublicRunResult {
  tool: string;
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  ok: boolean;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  outputTruncated: boolean;
  cancelled: boolean;
  durationMs: number;
}

export async function serveMcpStdio(loaded: LoadedManifest): Promise<void> {
  const writer = new JsonRpcWriter();
  const server = new McpServer(loaded, writer);
  let shutdownSignal: NodeJS.Signals | undefined;
  const requestShutdown = (signal: NodeJS.Signals): void => {
    shutdownSignal ??= signal;
    server.cancelAll();
    process.stdin.destroy();
  };
  const onSigterm = (): void => requestShutdown("SIGTERM");
  const onSigint = (): void => requestShutdown("SIGINT");
  process.once("SIGTERM", onSigterm);
  process.once("SIGINT", onSigint);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let lineChunks: Buffer[] = [];
  let lineBytes = 0;
  let discardingOversizedLine = false;

  const resetLine = (): void => {
    lineChunks = [];
    lineBytes = 0;
    discardingOversizedLine = false;
  };

  const appendLinePiece = async (piece: Buffer): Promise<void> => {
    if (discardingOversizedLine || piece.length === 0) {
      return;
    }
    if (lineBytes + piece.length > MCP_MAX_MESSAGE_BYTES) {
      lineChunks = [];
      lineBytes = 0;
      discardingOversizedLine = true;
      await writer.writeError(null, -32600, "Request exceeds the maximum message size");
      return;
    }
    lineChunks.push(piece);
    lineBytes += piece.length;
  };

  const dispatchLine = async (): Promise<void> => {
    if (discardingOversizedLine) {
      return;
    }
    let line = Buffer.concat(lineChunks, lineBytes);
    if (line.at(-1) === 0x0d) {
      line = line.subarray(0, line.length - 1);
    }
    let text: string;
    try {
      text = decoder.decode(line);
    } catch {
      await writer.writeError(null, -32700, "Parse error");
      return;
    }
    await server.accept(text);
  };

  try {
    for await (const rawChunk of process.stdin) {
      const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk as Uint8Array);
      let offset = 0;
      for (let index = 0; index < chunk.length; index += 1) {
        if (chunk[index] !== 0x0a) {
          continue;
        }
        await appendLinePiece(chunk.subarray(offset, index));
        await dispatchLine();
        resetLine();
        offset = index + 1;
      }
      await appendLinePiece(chunk.subarray(offset));
    }

    if (lineBytes > 0 && !discardingOversizedLine) {
      await dispatchLine();
    }
    await server.waitForRequests();
    await writer.flush();
  } catch (error) {
    if (!shutdownSignal) {
      throw error;
    }
    await server.waitForRequests();
    await writer.flush();
  } finally {
    process.off("SIGTERM", onSigterm);
    process.off("SIGINT", onSigint);
  }
  if (shutdownSignal) {
    process.kill(process.pid, shutdownSignal);
  }
}

class McpServer {
  private state: LifecycleState = "uninitialized";
  private negotiatedProtocolVersion = MCP_PROTOCOL_VERSION;
  private readonly inFlight = new Map<string, InFlightRequest>();
  private readonly tasks = new Set<Promise<void>>();

  constructor(
    private readonly loaded: LoadedManifest,
    private readonly writer: JsonRpcWriter
  ) {}

  async accept(line: string): Promise<void> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line) as unknown;
    } catch {
      await this.writer.writeError(null, -32700, "Parse error");
      return;
    }

    const request = parseRequest(parsed);
    if (!request) {
      await this.writer.writeError(null, -32600, "Invalid Request");
      return;
    }

    if (request.id === undefined) {
      this.handleNotification(request);
      return;
    }

    this.scheduleRequest(request as RpcRequest & { id: RpcId });
  }

  async waitForRequests(): Promise<void> {
    await Promise.allSettled([...this.tasks]);
  }

  cancelAll(): void {
    for (const pending of this.inFlight.values()) {
      if (pending.method !== "initialize") {
        pending.controller.abort();
      }
    }
  }

  private scheduleRequest(request: RpcRequest & { id: RpcId }): void {
    const key = requestKey(request.id);
    if (this.inFlight.has(key)) {
      void this.writer.writeError(request.id, -32600, "Duplicate request id");
      return;
    }
    if (this.inFlight.size >= MCP_MAX_CONCURRENT_REQUESTS) {
      void this.writer.writeError(request.id, -32000, "Too many concurrent requests");
      return;
    }

    const controller = new AbortController();
    const pending = this.dispatchRequest(request, controller.signal);
    const task = pending
      .then(async (outcome) => {
        if (controller.signal.aborted) {
          return;
        }
        if ("error" in outcome) {
          await this.writer.writeError(request.id, outcome.error.code, outcome.error.message);
        } else {
          await this.writer.writeResult(request.id, outcome.result);
        }
      })
      .catch(async () => {
        if (!controller.signal.aborted) {
          await this.writer.writeError(request.id, -32603, "Internal error");
        }
      })
      .finally(() => {
        this.inFlight.delete(key);
        this.tasks.delete(task);
      });

    this.inFlight.set(key, { controller, method: request.method, task });
    this.tasks.add(task);
  }

  private async dispatchRequest(
    request: RpcRequest & { id: RpcId },
    signal: AbortSignal
  ): Promise<RpcOutcome> {
    if (request.method === "initialize") {
      return this.initialize(request.params);
    }
    if (this.state !== "ready") {
      return rpcError(-32002, "Server is not initialized");
    }

    switch (request.method) {
      case "ping":
        return validateNoParams(request.params) ? rpcResult({}) : invalidParams();
      case "tools/list":
        return this.listTools(request.params);
      case "tools/call":
        return await this.callTool(request.params, signal);
      case "resources/list":
        return this.listResources(request.params);
      case "resources/read":
        return this.readResource(request.params);
      case "prompts/list":
        return this.listPrompts(request.params);
      case "prompts/get":
        return this.getPrompt(request.params);
      default:
        return rpcError(-32601, "Method not found");
    }
  }

  private initialize(params: unknown): RpcOutcome {
    if (this.state !== "uninitialized") {
      return rpcError(-32600, "Server is already initialized");
    }
    if (
      !isRecord(params) ||
      !hasOnlyKeys(params, ["protocolVersion", "capabilities", "clientInfo", "_meta"])
    ) {
      return invalidParams();
    }
    if (
      typeof params.protocolVersion !== "string" ||
      !isRecord(params.capabilities) ||
      !isRecord(params.clientInfo) ||
      typeof params.clientInfo.name !== "string" ||
      typeof params.clientInfo.version !== "string" ||
      !validMeta(params._meta)
    ) {
      return invalidParams();
    }

    this.negotiatedProtocolVersion = supportedProtocolVersions.has(params.protocolVersion)
      ? params.protocolVersion
      : MCP_PROTOCOL_VERSION;
    this.state = "awaiting-initialized";
    return rpcResult({
      protocolVersion: this.negotiatedProtocolVersion,
      capabilities: { tools: {}, resources: {}, prompts: {} },
      serverInfo: {
        name: "agentport",
        title: "AgentPort",
        version: agentPortVersion,
        ...(this.negotiatedProtocolVersion === MCP_PROTOCOL_VERSION
          ? { description: "Local manifest-backed MCP tools for constrained CLI execution." }
          : {})
      },
      instructions:
        "Use reviewed AgentPort tools according to their risk annotations. Tool results expose bounded stdout/stderr and status only; execution metadata and manifest fixture values are not returned."
    });
  }

  private listTools(params: unknown): RpcOutcome {
    if (!validListParams(params)) {
      return invalidParams();
    }
    return rpcResult({
      tools: this.loaded.manifest.tools
        .map((tool) => ({
          name: tool.name,
          title: tool.title ?? tool.name,
          description: `[risk: ${tool.risk}] ${tool.description}`,
          inputSchema: tool.inputSchema,
          annotations: toolAnnotations(tool)
        }))
        .sort((left, right) => left.name.localeCompare(right.name))
    });
  }

  private async callTool(params: unknown, signal: AbortSignal): Promise<RpcOutcome> {
    if (!isRecord(params) || !hasOnlyKeys(params, ["name", "arguments", "_meta"])) {
      return invalidParams();
    }
    if (
      typeof params.name !== "string" ||
      (params.arguments !== undefined && !isRecord(params.arguments)) ||
      !validMeta(params._meta)
    ) {
      return invalidParams();
    }

    let tool: AgentPortTool;
    try {
      tool = getTool(this.loaded.manifest, params.name);
    } catch {
      return rpcError(-32602, "Unknown tool");
    }

    try {
      const executionOptions: Parameters<typeof executeTool>[2] & { signal: AbortSignal } = {
        input: params.arguments ?? {},
        signal
      };
      const result = await executeTool(this.loaded, tool, executionOptions);
      const publicResult = toPublicRunResult(result);
      return rpcResult(toolResult(publicResult, !publicResult.ok));
    } catch (error) {
      if (signal.aborted) {
        return rpcResult(
          toolResult(
            { ok: false, error: { code: "CANCELLED", message: "Tool execution was cancelled." } },
            true
          )
        );
      }
      if (!isAgentPortError(error)) {
        throw error;
      }
      return rpcResult(toolResult(publicToolError(error), true));
    }
  }

  private listResources(params: unknown): RpcOutcome {
    if (!validListParams(params)) {
      return invalidParams();
    }
    return rpcResult({
      resources: [
        {
          uri: "agentport://manifest",
          name: "manifest",
          title: "AgentPort manifest summary",
          description: "Sanitized policy metadata for the loaded AgentPort manifest.",
          mimeType: "application/json"
        },
        {
          uri: "agentport://catalog",
          name: "catalog",
          title: "AgentPort tool catalog",
          description: "Sanitized machine-readable tool and risk metadata.",
          mimeType: "application/json"
        },
        {
          uri: "agentport://docs",
          name: "docs",
          title: "AgentPort tool summary",
          description: "Sanitized human-readable documentation for the loaded tools.",
          mimeType: "text/markdown"
        }
      ]
    });
  }

  private readResource(params: unknown): RpcOutcome {
    if (
      !isRecord(params) ||
      !hasOnlyKeys(params, ["uri", "_meta"]) ||
      typeof params.uri !== "string" ||
      !validMeta(params._meta)
    ) {
      return invalidParams();
    }

    if (params.uri === "agentport://manifest") {
      return rpcResult({
        contents: [jsonResource(params.uri, publicManifest(this.loaded.manifest))]
      });
    }
    if (params.uri === "agentport://catalog") {
      return rpcResult({
        contents: [
          jsonResource(
            params.uri,
            publicCatalog(this.loaded.manifest, this.negotiatedProtocolVersion)
          )
        ]
      });
    }
    if (params.uri === "agentport://docs") {
      return rpcResult({
        contents: [
          {
            uri: params.uri,
            mimeType: "text/markdown",
            text: publicDocs(this.loaded.manifest)
          }
        ]
      });
    }
    return rpcError(-32002, "Resource not found");
  }

  private listPrompts(params: unknown): RpcOutcome {
    if (!validListParams(params)) {
      return invalidParams();
    }
    return rpcResult({
      prompts: [
        {
          name: "use_agentport_tools",
          title: "Use AgentPort Tools",
          description: "Guidance for choosing and calling reviewed AgentPort wrappers."
        },
        {
          name: "review_agentport_manifest",
          title: "Review AgentPort Manifest",
          description: "Checklist for reviewing a manifest before exposing tools to agents."
        }
      ]
    });
  }

  private getPrompt(params: unknown): RpcOutcome {
    if (
      !isRecord(params) ||
      !hasOnlyKeys(params, ["name", "arguments", "_meta"]) ||
      typeof params.name !== "string" ||
      (params.arguments !== undefined && !isRecord(params.arguments)) ||
      !validMeta(params._meta)
    ) {
      return invalidParams();
    }
    const prompt = promptByName(params.name);
    return prompt ? rpcResult(prompt) : rpcError(-32602, "Unknown prompt");
  }

  private handleNotification(notification: RpcRequest): void {
    if (notification.method === "notifications/initialized") {
      if (this.state === "awaiting-initialized" && validateNoParams(notification.params)) {
        this.state = "ready";
      }
      return;
    }
    if (notification.method !== "notifications/cancelled" || !isRecord(notification.params)) {
      return;
    }
    const requestId = notification.params.requestId;
    if (!isRpcId(requestId)) {
      return;
    }
    const pending = this.inFlight.get(requestKey(requestId));
    if (!pending || pending.method === "initialize") {
      return;
    }
    pending.controller.abort();
  }
}

class JsonRpcWriter {
  private tail: Promise<void> = Promise.resolve();

  writeResult(id: RpcId, result: unknown): Promise<void> {
    return this.enqueue({ jsonrpc: "2.0", id, result });
  }

  writeError(id: RpcId | null, code: number, message: string): Promise<void> {
    return this.enqueue({ jsonrpc: "2.0", id, error: { code, message } });
  }

  async flush(): Promise<void> {
    await this.tail;
  }

  private enqueue(message: unknown): Promise<void> {
    const payload = `${JSON.stringify(message)}\n`;
    this.tail = this.tail.then(
      () =>
        new Promise<void>((resolve, reject) => {
          const onError = (error: Error): void => {
            process.stdout.off("error", onError);
            reject(error);
          };
          process.stdout.once("error", onError);
          if (process.stdout.write(payload, "utf8")) {
            process.stdout.off("error", onError);
            resolve();
            return;
          }
          void once(process.stdout, "drain").then(() => {
            process.stdout.off("error", onError);
            resolve();
          }, reject);
        })
    );
    return this.tail;
  }
}

function parseRequest(value: unknown): RpcRequest | undefined {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(value, ["jsonrpc", "id", "method", "params"]) ||
    value.jsonrpc !== "2.0" ||
    typeof value.method !== "string" ||
    value.method.length === 0
  ) {
    return undefined;
  }
  const hasId = Object.prototype.hasOwnProperty.call(value, "id");
  if (hasId && !isRpcId(value.id)) {
    return undefined;
  }
  const hasParams = Object.prototype.hasOwnProperty.call(value, "params");
  if (hasParams && !isRecord(value.params) && !Array.isArray(value.params)) {
    return undefined;
  }
  return {
    jsonrpc: "2.0",
    method: value.method,
    ...(hasId ? { id: value.id as RpcId } : {}),
    ...(hasParams ? { params: value.params } : {})
  };
}

function isRpcId(value: unknown): value is RpcId {
  return typeof value === "string" || (typeof value === "number" && Number.isSafeInteger(value));
}

function requestKey(id: RpcId): string {
  return `${typeof id}:${String(id)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: string[]): boolean {
  const allowedKeys = new Set(allowed);
  return Object.keys(value).every((key) => allowedKeys.has(key));
}

function validMeta(value: unknown): boolean {
  return value === undefined || isRecord(value);
}

function validateNoParams(params: unknown): boolean {
  return (
    params === undefined ||
    (isRecord(params) && hasOnlyKeys(params, ["_meta"]) && validMeta(params._meta))
  );
}

function validListParams(params: unknown): boolean {
  return (
    params === undefined ||
    (isRecord(params) &&
      hasOnlyKeys(params, ["cursor", "_meta"]) &&
      params.cursor === undefined &&
      validMeta(params._meta))
  );
}

function rpcResult(result: unknown): RpcOutcome {
  return { result };
}

function rpcError(code: number, message: string): RpcOutcome {
  return { error: { code, message } };
}

function invalidParams(): RpcOutcome {
  return rpcError(-32602, "Invalid params");
}

function toolAnnotations(tool: AgentPortTool): {
  readOnlyHint: boolean;
  destructiveHint: boolean;
  openWorldHint: boolean;
} {
  return {
    readOnlyHint: tool.risk === "read",
    destructiveHint: tool.risk === "destructive",
    openWorldHint: tool.risk === "network"
  };
}

function toPublicRunResult(result: RunResult): PublicRunResult {
  return {
    tool: result.tool,
    exitCode: result.exitCode,
    signal: result.signal,
    ok: result.ok,
    stdout: result.stdout,
    stderr: result.stderr,
    timedOut: result.timedOut,
    outputTruncated: result.outputTruncated,
    cancelled: "cancelled" in result && result.cancelled === true,
    durationMs: result.durationMs
  };
}

function toolResult(
  value: unknown,
  isError: boolean
): {
  content: Array<{ type: "text"; text: string }>;
  isError: boolean;
} {
  return {
    content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
    isError
  };
}

function publicToolError(error: { code: string }): {
  ok: false;
  error: { code: string; message: string };
} {
  const messages: Record<string, string> = {
    INPUT_INVALID: "Tool input did not match the declared schema.",
    PATH_INPUT_TYPE: "A path input had an invalid type.",
    PATH_NUL: "A path input violated the path policy.",
    PATH_ABSOLUTE: "A path input violated the path policy.",
    PATH_ESCAPE: "A path input violated the path policy.",
    PATH_EMPTY: "A path input violated the path policy.",
    PATH_SYMLINK: "A path input violated the symlink policy.",
    PATH_JAIL_ROOT: "The configured path jail is unavailable.",
    PATH_JAIL_SYMLINK: "The configured path jail violates the symlink policy.",
    CWD_POLICY_FIELD: "The tool working-directory policy is invalid.",
    CWD_POLICY_VALUE: "The tool working-directory input is invalid.",
    RISK_NOT_ALLOWED: "The tool risk policy denied execution.",
    COMMAND_UNSAFE: "The command policy denied execution.",
    SHELL_DISABLED: "Shell execution is disabled.",
    COMMAND_NOT_FOUND: "No reviewed command candidate was available.",
    SPAWN_FAILED: "The tool process could not be started.",
    TEMPLATE_OBJECT: "A tool argument had an invalid structured value.",
    TEMPLATE_VALUE: "A tool argument had an invalid value.",
    TEMPLATE_OPTION_INJECTION: "A tool argument could be interpreted as an unintended option."
  };
  return {
    ok: false,
    error: {
      code: error.code,
      message: messages[error.code] ?? "Tool execution failed."
    }
  };
}

function publicManifest(manifest: AgentPortManifest): unknown {
  return {
    version: manifest.version,
    name: manifest.name,
    ...(manifest.description === undefined ? {} : { description: manifest.description }),
    tools: [...manifest.tools]
      .sort((left, right) => left.name.localeCompare(right.name))
      .map((tool) => publicToolMetadata(tool))
  };
}

function publicCatalog(manifest: AgentPortManifest, protocolVersion: string): unknown {
  return {
    schemaVersion: 1,
    name: manifest.name,
    ...(manifest.description === undefined ? {} : { description: manifest.description }),
    mcp: {
      serverName: "agentport",
      protocolVersion,
      capabilities: { tools: true, resources: true, prompts: true }
    },
    safety: {
      riskLabels: ["read", "write", "network", "destructive"],
      executionMetadataExposed: false
    },
    tools: [...manifest.tools]
      .sort((left, right) => left.name.localeCompare(right.name))
      .map((tool) => publicToolMetadata(tool))
  };
}

function publicToolMetadata(tool: AgentPortTool): unknown {
  return {
    name: tool.name,
    title: tool.title ?? tool.name,
    description: tool.description,
    risk: tool.risk,
    annotations: toolAnnotations(tool),
    inputSchema: schemaSummary(tool.inputSchema),
    cwdPolicy: { mode: tool.cwdPolicy.mode, jail: tool.cwdPolicy.jail !== false },
    envAllowlist: [...tool.envAllowlist].sort(),
    timeoutMs: tool.timeoutMs,
    maxOutputBytes: tool.maxOutputBytes,
    successExitCodes: tool.successExitCodes ?? [0],
    pathInputs: [...(tool.pathInputs ?? [])].sort(),
    hasStdin: tool.stdin !== undefined,
    fixtureTests: tool.tests.map((test) => test.name).sort()
  };
}

function schemaSummary(schema: JsonSchema): unknown {
  return {
    ...(schema.type === undefined ? {} : { type: schema.type }),
    ...(schema.title === undefined ? {} : { title: schema.title }),
    ...(schema.description === undefined ? {} : { description: schema.description }),
    ...(schema.required === undefined ? {} : { required: schema.required }),
    ...(schema.properties === undefined
      ? {}
      : {
          properties: Object.fromEntries(
            Object.entries(schema.properties).map(([name, property]) => [
              name,
              {
                ...(property.type === undefined ? {} : { type: property.type }),
                ...(property.title === undefined ? {} : { title: property.title }),
                ...(property.description === undefined
                  ? {}
                  : { description: property.description }),
                ...(property["x-agentport-path"] === undefined
                  ? {}
                  : { "x-agentport-path": property["x-agentport-path"] })
              }
            ])
          )
        })
  };
}

function jsonResource(
  uri: string,
  value: unknown
): {
  uri: string;
  mimeType: "application/json";
  text: string;
} {
  return { uri, mimeType: "application/json", text: JSON.stringify(value, null, 2) };
}

function publicDocs(manifest: AgentPortManifest): string {
  const lines = [
    `# ${manifest.name} AgentPort Tools`,
    "",
    "This MCP resource intentionally omits executable paths, argv templates, working-directory paths, fixture inputs, and environment values.",
    ""
  ];
  for (const tool of [...manifest.tools].sort((left, right) =>
    left.name.localeCompare(right.name)
  )) {
    lines.push(
      `## ${tool.title ?? tool.name}`,
      "",
      tool.description,
      "",
      `- Name: \`${tool.name}\``,
      `- Risk: \`${tool.risk}\``,
      `- Timeout: \`${tool.timeoutMs}ms\``,
      ""
    );
  }
  return `${lines.join("\n").trim()}\n`;
}

function promptByName(name: string):
  | {
      description: string;
      messages: Array<{ role: "user"; content: { type: "text"; text: string } }>;
    }
  | undefined {
  if (name === "use_agentport_tools") {
    return {
      description: "Guidance for constrained AgentPort tool use.",
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: "Use only reviewed AgentPort tools that match the requested operation. Treat risk annotations as hints rather than an OS sandbox, inspect each result status, and do not request destructive operations without explicit user approval."
          }
        }
      ]
    };
  }
  if (name === "review_agentport_manifest") {
    return {
      description: "Manifest review checklist.",
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: "Review command and fallback identity, argv option boundaries, path and cwd containment, environment allowlists, timeouts, output caps, redaction, risk labels, and fixture tests before exposing this manifest to an agent."
          }
        }
      ]
    };
  }
  return undefined;
}

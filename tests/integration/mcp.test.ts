import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { makeTempDir } from "../helpers.js";

const root = process.cwd();
const cliPath = path.join(root, "src/cli.ts");
const latestProtocolVersion = "2025-11-25";
const compatibleProtocolVersion = "2025-06-18";
const maxMessageBytes = 1024 * 1024;

interface RpcMessage {
  jsonrpc?: unknown;
  id?: unknown;
  result?: unknown;
  error?: { code?: unknown; message?: unknown };
}

interface MessageWaiter {
  predicate: (message: RpcMessage) => boolean;
  resolve: (message: RpcMessage) => void;
  reject: (error: Error) => void;
  timeout: NodeJS.Timeout;
}

const sessions = new Set<McpSession>();

afterEach(async () => {
  await Promise.all([...sessions].map(async (session) => await session.dispose()));
  sessions.clear();
});

describe("MCP stdio server", () => {
  it("requires initialization, negotiates the stable protocol, and reports the package version", async () => {
    const session = startSession();
    session.send(request(0, "tools/list"));
    expect(await session.waitForId(0)).toMatchObject({ error: { code: -32002 } });

    session.send(initializeRequest(1, latestProtocolVersion));
    const initialization = await session.waitForId(1);
    const initializationResult = record(initialization.result);
    const packageJson = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8")) as {
      version: string;
    };
    expect(initializationResult.protocolVersion).toBe(latestProtocolVersion);
    expect(record(initializationResult.serverInfo).version).toBe(packageJson.version);

    session.send(request(2, "tools/list"));
    expect(await session.waitForId(2)).toMatchObject({ error: { code: -32002 } });

    session.send(notification("notifications/initialized"));
    session.send(request(3, "tools/list"));
    expect(array(record((await session.waitForId(3)).result).tools).length).toBeGreaterThan(0);

    await session.close();
  });

  it.each([
    [compatibleProtocolVersion, compatibleProtocolVersion],
    [latestProtocolVersion, latestProtocolVersion],
    ["2099-01-01", latestProtocolVersion]
  ])("negotiates client version %s as %s", async (requestedVersion, expectedVersion) => {
    const session = startSession();
    session.send(initializeRequest(1, requestedVersion));
    const response = await session.waitForId(1);
    expect(record(response.result).protocolVersion).toBe(expectedVersion);
    session.send(notification("notifications/initialized"));
    session.send(request(2, "ping"));
    expect((await session.waitForId(2)).result).toEqual({});
    await session.close();
  });

  it("strictly validates JSON-RPC envelopes, methods, ids, notifications, and params", async () => {
    const session = startSession();
    session.sendRaw("{");
    session.sendRaw("null");
    session.send({ jsonrpc: "1.0", id: 10, method: "ping" });
    session.send({ jsonrpc: "2.0", id: null, method: "ping" });
    session.send({ jsonrpc: "2.0", id: 11, method: "ping", params: "invalid" });
    session.send({ jsonrpc: "2.0", id: 12, method: "ping", unexpected: true });

    await session.waitForMessageCount(6);
    expect(session.messages.slice(0, 6)).toEqual([
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } },
      { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request" } },
      { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request" } },
      { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request" } },
      { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request" } },
      { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request" } }
    ]);

    await initialize(session);
    session.send(request(20, "unknown/method"));
    session.send(request(21, "resources/read", []));
    session.send(request(22, "resources/read", { uri: "agentport://missing" }));
    session.send(notification("unknown/notification", { ignored: true }));
    session.send(notification("notifications/cancelled", { requestId: null }));
    session.send(request(23, "ping", { unexpected: true }));

    expect(await session.waitForId(20)).toMatchObject({ error: { code: -32601 } });
    expect(await session.waitForId(21)).toMatchObject({ error: { code: -32602 } });
    expect(await session.waitForId(22)).toMatchObject({ error: { code: -32002 } });
    expect(await session.waitForId(23)).toMatchObject({ error: { code: -32602 } });
    expect(session.messages.some((message) => message.id === undefined)).toBe(false);

    await session.close();
  });

  it("lists annotated tools and returns sanitized resources, prompts, and tool results", async () => {
    const session = startSession();
    await initialize(session);

    session.send(request(10, "tools/list"));
    session.send(request(11, "resources/list"));
    session.send(request(12, "resources/read", { uri: "agentport://manifest" }));
    session.send(request(13, "resources/read", { uri: "agentport://catalog" }));
    session.send(request(14, "resources/read", { uri: "agentport://docs" }));
    session.send(request(15, "prompts/list"));
    session.send(request(16, "prompts/get", { name: "use_agentport_tools" }));
    session.send(request(17, "tools/call", { name: "jq", arguments: { filter: ".name" } }));
    session.send(request(18, "tools/call", { name: "jq", arguments: { filter: 42 } }));
    session.send(request(19, "tools/call", { name: "missing", arguments: {} }));

    const tools = array(record((await session.waitForId(10)).result).tools).map(record);
    const readTool = tools.find((tool) => tool.name === "rg");
    const writeTool = tools.find((tool) => tool.name === "npm_test");
    expect(readTool?.description).toContain("[risk: read]");
    expect(readTool?.annotations).toEqual({
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false
    });
    expect(writeTool?.annotations).toEqual({
      readOnlyHint: false,
      destructiveHint: false,
      openWorldHint: false
    });

    expect(
      array(record((await session.waitForId(11)).result).resources).some(
        (resource) => record(resource).uri === "agentport://catalog"
      )
    ).toBe(true);

    for (const id of [12, 13, 14]) {
      const response = await session.waitForId(id);
      const text = String(record(array(record(response.result).contents)[0]).text);
      expect(text).not.toContain(root);
      expect(text).not.toContain('"command"');
      expect(text).not.toContain('"argv"');
      expect(text).not.toContain('"cwd"');
    }

    expect(
      array(record((await session.waitForId(15)).result).prompts).some(
        (prompt) => record(prompt).name === "use_agentport_tools"
      )
    ).toBe(true);
    expect(JSON.stringify((await session.waitForId(16)).result)).toContain("risk annotations");

    const successfulCall = await session.waitForId(17);
    const successfulResult = record(successfulCall.result);
    expect(successfulResult.isError).toBe(false);
    const successfulPayload = JSON.parse(
      String(record(array(successfulResult.content)[0]).text)
    ) as {
      stdout: string;
      command?: unknown;
      argv?: unknown;
      cwd?: unknown;
    };
    expect(successfulPayload.stdout).toContain("agentport");
    expect(successfulPayload).not.toHaveProperty("command");
    expect(successfulPayload).not.toHaveProperty("argv");
    expect(successfulPayload).not.toHaveProperty("cwd");

    const invalidInput = await session.waitForId(18);
    expect(invalidInput.error).toBeUndefined();
    expect(record(invalidInput.result).isError).toBe(true);
    expect(JSON.stringify(invalidInput.result)).toContain("INPUT_INVALID");
    expect(await session.waitForId(19)).toMatchObject({ error: { code: -32602 } });

    await session.close();
  });

  it("rejects oversized input without retaining it and recovers on the next line", async () => {
    const session = startSession();
    const oversized = JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "ping",
      params: { value: "x".repeat(maxMessageBytes) }
    });
    session.sendRaw(oversized);
    expect(await session.waitFor((message) => message.id === null)).toMatchObject({
      error: { code: -32600, message: "Request exceeds the maximum message size" }
    });

    session.send(initializeRequest(2, latestProtocolVersion));
    expect(record((await session.waitForId(2)).result).protocolVersion).toBe(latestProtocolVersion);
    session.send(notification("notifications/initialized"));
    session.send(request(3, "ping"));
    expect((await session.waitForId(3)).result).toEqual({});

    await session.close();
  });

  it("dispatches tool calls concurrently and rejects work above the concurrency bound", async () => {
    const manifestPath = await writeConcurrencyManifest();
    const session = startSession(manifestPath);
    await initialize(session);

    session.send(toolCall(10, "slow", 300));
    session.send(toolCall(11, "fast", 20));
    await session.waitForId(11);
    await session.waitForId(10);
    expect(session.indexOfId(11)).toBeLessThan(session.indexOfId(10));

    session.send(toolCall(12, "first-duplicate-id", 150));
    session.send(toolCall(12, "second-duplicate-id", 150));
    await session.waitFor(
      () => session.messages.filter((message) => message.id === 12).length === 2
    );
    const duplicateResponses = session.messages.filter((message) => message.id === 12);
    expect(duplicateResponses.some((message) => message.error?.code === -32600)).toBe(true);
    expect(duplicateResponses.some((message) => message.result !== undefined)).toBe(true);

    for (let id = 20; id < 29; id += 1) {
      session.send(toolCall(id, `bounded-${id}`, 250));
    }
    await session.waitForId(28);
    expect(await session.waitForId(28)).toMatchObject({ error: { code: -32000 } });
    await Promise.all(Array.from({ length: 8 }, (_, index) => session.waitForId(20 + index)));

    await session.close();
  });

  it("cancels in-flight tool calls, suppresses their responses, and continues serving", async () => {
    const manifestPath = await writeConcurrencyManifest();
    const session = startSession(manifestPath);
    await initialize(session);

    const started = performance.now();
    session.send(toolCall(30, "cancel-me", 5000));
    await new Promise((resolve) => setTimeout(resolve, 100));
    session.send(notification("notifications/cancelled", { requestId: 30, reason: "test" }));
    session.send(request(31, "ping"));
    expect((await session.waitForId(31)).result).toEqual({});
    await session.close(2500);

    expect(session.messages.some((message) => message.id === 30)).toBe(false);
    expect(performance.now() - started).toBeLessThan(2500);
  });
});

class McpSession {
  readonly child: ChildProcessWithoutNullStreams;
  readonly messages: RpcMessage[] = [];
  stderr = "";
  private stdoutBuffer = "";
  private protocolError: Error | undefined;
  private readonly waiters = new Set<MessageWaiter>();
  private readonly closePromise: Promise<number | null>;
  private closed = false;

  constructor(manifestPath?: string) {
    const args = ["--import", "tsx", cliPath];
    if (manifestPath) {
      args.push("--manifest", manifestPath);
    }
    args.push("serve", "--stdio");
    this.child = spawn(process.execPath, args, { cwd: root, env: process.env });
    this.closePromise = new Promise((resolve) => this.child.once("close", resolve));
    this.child.stdout.on("data", (chunk) => this.consumeStdout(String(chunk)));
    this.child.stderr.on("data", (chunk) => {
      this.stderr += String(chunk);
    });
    this.child.on("error", (error) => {
      this.protocolError = error;
      this.rejectWaiters(error);
    });
  }

  send(value: unknown): void {
    this.sendRaw(JSON.stringify(value));
  }

  sendRaw(value: string): void {
    this.child.stdin.write(value);
    this.child.stdin.write("\n");
  }

  waitForId(id: RpcMessage["id"], timeoutMs = 5000): Promise<RpcMessage> {
    return this.waitFor((message) => message.id === id, timeoutMs);
  }

  waitFor(predicate: (message: RpcMessage) => boolean, timeoutMs = 5000): Promise<RpcMessage> {
    const existing = this.messages.find(predicate);
    if (existing) {
      return Promise.resolve(existing);
    }
    if (this.protocolError) {
      return Promise.reject(this.protocolError);
    }
    return new Promise((resolve, reject) => {
      const waiter: MessageWaiter = {
        predicate,
        resolve,
        reject,
        timeout: setTimeout(() => {
          this.waiters.delete(waiter);
          reject(new Error(`Timed out waiting for MCP response. stderr:\n${this.stderr}`));
        }, timeoutMs)
      };
      this.waiters.add(waiter);
    });
  }

  async waitForMessageCount(count: number, timeoutMs = 5000): Promise<void> {
    if (this.messages.length >= count) {
      return;
    }
    await this.waitFor(() => this.messages.length >= count, timeoutMs);
  }

  indexOfId(id: RpcMessage["id"]): number {
    return this.messages.findIndex((message) => message.id === id);
  }

  async close(timeoutMs = 10_000): Promise<void> {
    if (!this.closed) {
      this.closed = true;
      this.child.stdin.end();
    }
    const code = await withTimeout(this.closePromise, timeoutMs, "MCP server did not exit");
    if (this.protocolError) {
      throw this.protocolError;
    }
    if (this.stdoutBuffer.trim()) {
      throw new Error(`MCP server emitted an unterminated stdout line: ${this.stdoutBuffer}`);
    }
    expect(code).toBe(0);
    expect(this.stderr).toBe("");
  }

  async dispose(): Promise<void> {
    if (!this.closed) {
      this.closed = true;
      this.child.stdin.end();
    }
    const code = await Promise.race([
      this.closePromise,
      new Promise<"timeout">((resolve) => setTimeout(() => resolve("timeout"), 500))
    ]);
    if (code === "timeout") {
      this.child.kill("SIGKILL");
      await this.closePromise;
    }
  }

  private consumeStdout(chunk: string): void {
    this.stdoutBuffer += chunk;
    while (true) {
      const newline = this.stdoutBuffer.indexOf("\n");
      if (newline === -1) {
        return;
      }
      const line = this.stdoutBuffer.slice(0, newline);
      this.stdoutBuffer = this.stdoutBuffer.slice(newline + 1);
      if (!line) {
        this.protocolError = new Error("MCP server emitted a blank stdout line");
        this.rejectWaiters(this.protocolError);
        continue;
      }
      try {
        const message = JSON.parse(line) as RpcMessage;
        if (message.jsonrpc !== "2.0") {
          throw new Error(`Invalid JSON-RPC response: ${line}`);
        }
        this.messages.push(message);
        this.resolveWaiters(message);
      } catch (error) {
        this.protocolError = error instanceof Error ? error : new Error(String(error));
        this.rejectWaiters(this.protocolError);
      }
    }
  }

  private resolveWaiters(message: RpcMessage): void {
    for (const waiter of [...this.waiters]) {
      if (!waiter.predicate(message)) {
        continue;
      }
      clearTimeout(waiter.timeout);
      this.waiters.delete(waiter);
      waiter.resolve(message);
    }
  }

  private rejectWaiters(error: Error): void {
    for (const waiter of this.waiters) {
      clearTimeout(waiter.timeout);
      waiter.reject(error);
    }
    this.waiters.clear();
  }
}

function startSession(manifestPath?: string): McpSession {
  const session = new McpSession(manifestPath);
  sessions.add(session);
  return session;
}

async function initialize(
  session: McpSession,
  version = latestProtocolVersion,
  id = 1
): Promise<RpcMessage> {
  session.send(initializeRequest(id, version));
  const response = await session.waitForId(id);
  session.send(notification("notifications/initialized"));
  return response;
}

function initializeRequest(id: RpcMessage["id"], protocolVersion: string): unknown {
  return request(id, "initialize", {
    protocolVersion,
    capabilities: {},
    clientInfo: { name: "agentport-integration-test", version: "1" }
  });
}

function request(id: RpcMessage["id"], method: string, params?: unknown): unknown {
  return { jsonrpc: "2.0", id, method, ...(params === undefined ? {} : { params }) };
}

function notification(method: string, params?: unknown): unknown {
  return { jsonrpc: "2.0", method, ...(params === undefined ? {} : { params }) };
}

function toolCall(id: number, label: string, delay: number): unknown {
  return request(id, "tools/call", { name: "slow", arguments: { label, delay } });
}

async function writeConcurrencyManifest(): Promise<string> {
  const dir = await makeTempDir("mcp-concurrency");
  const manifestPath = path.join(dir, ".agentport.yaml");
  await fs.writeFile(
    manifestPath,
    `${JSON.stringify(
      {
        version: 1,
        name: "mcp-concurrency",
        tools: [
          {
            name: "slow",
            description: "Wait for a bounded delay.",
            command: process.execPath,
            argv: [
              "-e",
              "setTimeout(() => console.log(process.argv[1]), Number(process.argv[2]))",
              "{{label}}",
              "{{delay}}"
            ],
            inputSchema: {
              type: "object",
              additionalProperties: false,
              required: ["label", "delay"],
              properties: {
                label: { type: "string" },
                delay: { type: "integer", minimum: 1, maximum: 10_000 }
              }
            },
            risk: "read",
            cwdPolicy: { mode: "manifest", jail: true },
            envAllowlist: ["PATH"],
            timeoutMs: 10_000,
            maxOutputBytes: 65_536,
            tests: []
          }
        ]
      },
      null,
      2
    )}\n`,
    "utf8"
  );
  return manifestPath;
}

function record(value: unknown): Record<string, unknown> {
  expect(value).not.toBeNull();
  expect(typeof value).toBe("object");
  expect(Array.isArray(value)).toBe(false);
  return value as Record<string, unknown>;
}

function array(value: unknown): unknown[] {
  expect(Array.isArray(value)).toBe(true);
  return value as unknown[];
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timeout: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timeout = setTimeout(() => reject(new Error(message)), timeoutMs);
      })
    ]);
  } finally {
    if (timeout) {
      clearTimeout(timeout);
    }
  }
}

import { spawn } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

interface RpcResponse {
  id?: number;
  result?: {
    protocolVersion?: string;
    tools?: Array<{ name: string }>;
    resources?: Array<{ uri: string }>;
    prompts?: Array<{ name: string }>;
    contents?: Array<{ text: string }>;
    content?: Array<{ text: string }>;
  };
}

describe("MCP stdio server", () => {
  it("initializes, lists tools, and calls a wrapped tool", async () => {
    const child = spawn(
      process.execPath,
      ["--import", "tsx", path.join(root, "src/cli.ts"), "serve", "--stdio"],
      {
        cwd: root,
        env: process.env
      }
    );
    const responses: string[] = [];
    child.stdout.on("data", (chunk) => {
      responses.push(...String(chunk).trim().split("\n").filter(Boolean));
    });

    child.stdin.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "test", version: "0" }
        }
      })}\n`
    );
    child.stdin.write(
      `${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`
    );
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" })}\n`);
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 3, method: "resources/list" })}\n`);
    child.stdin.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: 4,
        method: "resources/read",
        params: { uri: "agentport://catalog" }
      })}\n`
    );
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 5, method: "prompts/list" })}\n`);
    child.stdin.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: 6,
        method: "prompts/get",
        params: { name: "use_agentport_tools" }
      })}\n`
    );
    child.stdin.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: 7,
        method: "tools/call",
        params: { name: "jq", arguments: { filter: ".name" } }
      })}\n`
    );
    child.stdin.end();

    const code = await new Promise<number | null>((resolve) => child.on("close", resolve));
    expect(code).toBe(0);
    const parsed = responses.map((line) => JSON.parse(line) as RpcResponse);
    expect(parsed.find((message) => message.id === 1)?.result.protocolVersion).toBe("2025-06-18");
    expect(
      parsed.find((message) => message.id === 2)?.result.tools?.some((tool) => tool.name === "jq")
    ).toBe(true);
    expect(
      parsed
        .find((message) => message.id === 3)
        ?.result.resources?.some((resource) => resource.uri === "agentport://catalog")
    ).toBe(true);
    expect(parsed.find((message) => message.id === 4)?.result.contents?.[0]?.text).toContain(
      '"schemaVersion": 1'
    );
    expect(
      parsed
        .find((message) => message.id === 5)
        ?.result.prompts?.some((prompt) => prompt.name === "use_agentport_tools")
    ).toBe(true);
    expect(JSON.stringify(parsed.find((message) => message.id === 6)?.result)).toContain(
      "schema-valid"
    );
    expect(parsed.find((message) => message.id === 7)?.result.content?.[0]?.text).toContain(
      "agentport"
    );
  });
});

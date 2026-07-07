import { spawn } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

interface RpcResponse {
  id?: number;
  result?: {
    protocolVersion?: string;
    tools?: Array<{ name: string }>;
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
    child.stdin.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: 3,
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
    expect(parsed.find((message) => message.id === 3)?.result.content?.[0]?.text).toContain(
      "agentport"
    );
  });
});

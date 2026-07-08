import { spawn } from "node:child_process";
import path from "node:path";

const root = process.cwd();
const child = spawn(process.execPath, [path.join(root, "dist/cli.js"), "serve", "--stdio"], {
  cwd: root,
  env: process.env
});

const responses = [];
let stderr = "";
child.stdout.on("data", (chunk) => {
  responses.push(...String(chunk).trim().split("\n").filter(Boolean));
});
child.stderr.on("data", (chunk) => {
  stderr += String(chunk);
});

child.stdin.write(
  `${JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "smoke", version: "0" }
    }
  })}\n`
);
child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);
child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" })}\n`);
child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 3, method: "resources/list" })}\n`);
child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 4, method: "prompts/list" })}\n`);
child.stdin.write(
  `${JSON.stringify({
    jsonrpc: "2.0",
    id: 5,
    method: "tools/call",
    params: { name: "jq", arguments: { filter: ".name" } }
  })}\n`
);
child.stdin.end();

const code = await new Promise((resolve) => child.on("close", resolve));
if (code !== 0) {
  console.error(stderr);
  process.exit(1);
}

const parsed = responses.map((line) => JSON.parse(line));
if (parsed.find((message) => message.id === 1)?.result?.protocolVersion !== "2025-06-18") {
  throw new Error("MCP initialize smoke failed");
}
if (
  !parsed.find((message) => message.id === 2)?.result?.tools?.some((tool) => tool.name === "jq")
) {
  throw new Error("MCP tools/list smoke failed");
}
if (
  !parsed
    .find((message) => message.id === 3)
    ?.result?.resources?.some((resource) => resource.uri === "agentport://catalog")
) {
  throw new Error("MCP resources/list smoke failed");
}
if (
  !parsed
    .find((message) => message.id === 4)
    ?.result?.prompts?.some((prompt) => prompt.name === "use_agentport_tools")
) {
  throw new Error("MCP prompts/list smoke failed");
}
if (
  !parsed.find((message) => message.id === 5)?.result?.content?.[0]?.text?.includes("agentport")
) {
  throw new Error("MCP tools/call smoke failed");
}

console.log("MCP stdio smoke passed");

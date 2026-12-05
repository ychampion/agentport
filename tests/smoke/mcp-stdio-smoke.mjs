import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const packageJson = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8"));
const child = spawn(process.execPath, [path.join(root, "dist/cli.js"), "serve", "--stdio"], {
  cwd: root,
  env: process.env
});

const responses = [];
let stdoutBuffer = "";
let stderr = "";
child.stdout.on("data", (chunk) => {
  stdoutBuffer += String(chunk);
  while (true) {
    const newline = stdoutBuffer.indexOf("\n");
    if (newline === -1) {
      break;
    }
    const line = stdoutBuffer.slice(0, newline);
    stdoutBuffer = stdoutBuffer.slice(newline + 1);
    if (!line) {
      throw new Error("MCP server emitted a blank stdout line");
    }
    const message = JSON.parse(line);
    if (message.jsonrpc !== "2.0") {
      throw new Error(`MCP server emitted a non-protocol stdout line: ${line}`);
    }
    responses.push(message);
  }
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
      protocolVersion: "2025-11-25",
      capabilities: {},
      clientInfo: { name: "smoke", version: "0" }
    }
  })}\n`
);
child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);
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

const code = await new Promise((resolve) => child.on("close", resolve));
if (code !== 0) {
  throw new Error(`MCP stdio smoke exited with ${code}: ${stderr}`);
}
if (stderr || stdoutBuffer) {
  throw new Error(`MCP stdio emitted unexpected output: stderr=${stderr} tail=${stdoutBuffer}`);
}

const initialization = responses.find((message) => message.id === 1)?.result;
if (initialization?.protocolVersion !== "2025-11-25") {
  throw new Error("MCP initialize did not negotiate the stable protocol");
}
if (initialization?.serverInfo?.version !== packageJson.version) {
  throw new Error("MCP server version does not match package.json");
}

const jqTool = responses
  .find((message) => message.id === 2)
  ?.result?.tools?.find((tool) => tool.name === "jq");
if (!jqTool || jqTool.annotations?.readOnlyHint !== true) {
  throw new Error("MCP tools/list did not include jq read-risk annotations");
}
if (
  !responses
    .find((message) => message.id === 3)
    ?.result?.resources?.some((resource) => resource.uri === "agentport://catalog")
) {
  throw new Error("MCP resources/list did not include catalog");
}
const catalogText = responses.find((message) => message.id === 4)?.result?.contents?.[0]?.text;
if (!catalogText?.includes('"schemaVersion": 1') || catalogText.includes('"command"')) {
  throw new Error("MCP catalog resource was missing or exposed execution metadata");
}
if (
  !responses
    .find((message) => message.id === 5)
    ?.result?.prompts?.some((prompt) => prompt.name === "use_agentport_tools")
) {
  throw new Error("MCP prompts/list did not include use_agentport_tools");
}
if (
  !JSON.stringify(responses.find((message) => message.id === 6)?.result).includes(
    "risk annotations"
  )
) {
  throw new Error("MCP prompts/get did not return constrained-use guidance");
}

const callResult = responses.find((message) => message.id === 7)?.result;
const callText = callResult?.content?.[0]?.text;
if (callResult?.isError !== false || !callText?.includes("agentport")) {
  throw new Error("MCP tools/call jq failed");
}
const callPayload = JSON.parse(callText);
if ("command" in callPayload || "argv" in callPayload || "cwd" in callPayload) {
  throw new Error("MCP tools/call exposed execution metadata");
}

console.log("MCP stdio smoke passed");

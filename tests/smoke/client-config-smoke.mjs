import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();

const mcpConfig = JSON.parse(await fs.readFile(path.join(root, ".mcp.json"), "utf8"));
await smokeConfig("Claude Code .mcp.json", {
  command: mcpConfig.mcpServers.agentport.command,
  args: mcpConfig.mcpServers.agentport.args.map((value) =>
    value.replaceAll("${CLAUDE_PROJECT_DIR}", root)
  ),
  cwd: root,
  env: {
    ...mcpConfig.mcpServers.agentport.env,
    AGENTPORT_PROJECT_DIR: root,
    CLAUDE_PROJECT_DIR: root
  }
});

const codexConfig = parseCodexConfig(
  await fs.readFile(path.join(root, ".codex/config.toml"), "utf8")
);
const catalog = JSON.parse(await fs.readFile(path.join(root, ".agentport/catalog.json"), "utf8"));
const catalogTools = catalog.tools.map((tool) => tool.name).sort();
if (JSON.stringify(codexConfig.enabledTools.sort()) !== JSON.stringify(catalogTools)) {
  throw new Error("Codex enabled_tools does not match the AgentPort catalog");
}
await smokeConfig("Codex .codex/config.toml", {
  command: codexConfig.command,
  args: codexConfig.args,
  cwd: path.resolve(root, codexConfig.cwd ?? ".")
});

console.log("Client config smoke passed");

async function smokeConfig(label, config) {
  const child = spawn(config.command, config.args, {
    cwd: config.cwd,
    env: { ...process.env, ...config.env }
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
        clientInfo: { name: "agentport-config-smoke", version: "0" }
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
    throw new Error(`${label} server exited with ${code}: ${stderr}`);
  }

  const parsed = responses.map((line) => JSON.parse(line));
  if (parsed.find((message) => message.id === 1)?.result?.serverInfo?.name !== "agentport") {
    throw new Error(`${label} initialize failed`);
  }
  if (
    !parsed.find((message) => message.id === 2)?.result?.tools?.some((tool) => tool.name === "jq")
  ) {
    throw new Error(`${label} tools/list did not include jq`);
  }
  if (
    !parsed
      .find((message) => message.id === 3)
      ?.result?.resources?.some((resource) => resource.uri === "agentport://catalog")
  ) {
    throw new Error(`${label} resources/list did not include catalog`);
  }
  if (
    !parsed
      .find((message) => message.id === 4)
      ?.result?.prompts?.some((prompt) => prompt.name === "use_agentport_tools")
  ) {
    throw new Error(`${label} prompts/list did not include use_agentport_tools`);
  }
  if (
    !parsed.find((message) => message.id === 5)?.result?.content?.[0]?.text?.includes("agentport")
  ) {
    throw new Error(`${label} tools/call jq failed`);
  }
}

function parseCodexConfig(content) {
  const command = matchString(content, "command");
  const cwd = matchString(content, "cwd");
  const args = matchArray(content, "args");
  const enabledTools = matchArray(content, "enabled_tools");
  return { command, cwd, args, enabledTools };
}

function matchString(content, key) {
  const match = content.match(new RegExp(`^${key}\\s*=\\s*"([^"]+)"`, "m"));
  if (!match) {
    throw new Error(`Missing Codex config string: ${key}`);
  }
  return match[1];
}

function matchArray(content, key) {
  const match = content.match(new RegExp(`^${key}\\s*=\\s*(\\[[^\\n]+\\])`, "m"));
  if (!match) {
    throw new Error(`Missing Codex config array: ${key}`);
  }
  return JSON.parse(match[1]);
}

import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildCatalog } from "../../src/catalog.js";
import { installAgentConfigs } from "../../src/installers.js";
import { makeTempDir, loadedWithTool } from "../helpers.js";

describe("machine-readable catalog", () => {
  it("describes MCP capabilities and tool safety metadata", async () => {
    const dir = await makeTempDir("catalog");
    const loaded = loadedWithTool(dir);
    const catalog = buildCatalog(loaded);
    expect(catalog.schemaVersion).toBe(1);
    expect(catalog.mcp.capabilities).toEqual({ tools: true, resources: true, prompts: true });
    expect(catalog.tools[0]?.successExitCodes).toEqual([0]);
    expect(catalog.tools[0]?.commandCandidates).toEqual([]);
    expect(catalog.tools[0]?.risk).toBe("read");
  });
});

describe("agent config installers", () => {
  it("generates Claude Code .mcp.json without writing in dry-run mode", async () => {
    const dir = await makeTempDir("install-claude");
    const loaded = loadedWithTool(dir);
    const [result] = await installAgentConfigs(loaded, "claude-code", {
      serverName: "agentport",
      command: "agentport",
      args: [],
      manifestRef: ".agentport.yaml",
      dryRun: true
    });
    expect(result?.wrote).toBe(false);
    expect(JSON.parse(result?.content ?? "{}")).toEqual({
      mcpServers: {
        agentport: {
          type: "stdio",
          command: "agentport",
          args: ["--manifest", ".agentport.yaml", "serve", "--stdio"],
          env: { AGENTPORT_PROJECT_DIR: "${CLAUDE_PROJECT_DIR}" }
        }
      }
    });
    await expect(fs.access(path.join(dir, ".mcp.json"))).rejects.toThrow();
  });

  it("writes Codex project config with enabled tool allowlist", async () => {
    const dir = await makeTempDir("install-codex");
    const loaded = loadedWithTool(dir);
    const [result] = await installAgentConfigs(loaded, "codex", {
      serverName: "agentport",
      command: "agentport",
      args: [],
      manifestRef: ".agentport.yaml",
      dryRun: false
    });
    expect(result?.wrote).toBe(true);
    const content = await fs.readFile(path.join(dir, ".codex", "config.toml"), "utf8");
    expect(content).toContain('[mcp_servers."agentport"]');
    expect(content).toContain('args = ["--manifest", ".agentport.yaml", "serve", "--stdio"]');
    expect(content).toContain('cwd = "."');
    expect(content).toContain("required = true");
    expect(content).toContain('enabled_tools = ["node_echo"]');
    expect(content).not.toContain("default_tools_approval_mode");
  });

  it("rejects config-injection control characters in installer options", async () => {
    const dir = await makeTempDir("install-invalid");
    const loaded = loadedWithTool(dir);
    await expect(
      installAgentConfigs(loaded, "codex", {
        serverName: "bad\nserver",
        command: "agentport",
        args: [],
        manifestRef: ".agentport.yaml",
        dryRun: true
      })
    ).rejects.toThrow(/server name/);
  });
});

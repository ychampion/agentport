import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { load as loadYaml } from "js-yaml";
import { describe, expect, it } from "vitest";
import { makeTempDir, makeTool } from "../helpers.js";

const root = process.cwd();
const tsxLoader = path.join(root, "node_modules", "tsx", "dist", "loader.mjs");

interface CliResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

function runCli(args: string[], cwd = root): Promise<CliResult> {
  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      ["--import", tsxLoader, path.join(root, "src/cli.ts"), ...args],
      {
        cwd,
        env: process.env
      }
    );
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });
}

describe("agentport CLI", () => {
  it("validates the repository manifest", async () => {
    const result = await runCli(["validate"]);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("Validated 16 tools");
  });

  it("validates the repository manifest as JSON", async () => {
    const result = await runCli(["validate", "--json"]);
    expect(result.code).toBe(0);
    const parsed = JSON.parse(result.stdout) as { ok: boolean; tools: string[] };
    expect(parsed.ok).toBe(true);
    expect(parsed.tools).toContain("jq");
  });

  it("runs a jq wrapped tool and emits structured JSON", async () => {
    const result = await runCli(["run", "jq", "--json", '{"filter":".tagline"}']);
    expect(result.code).toBe(0);
    const parsed = JSON.parse(result.stdout) as { ok: boolean; stdout: string };
    expect(parsed.ok).toBe(true);
    expect(parsed.stdout).toContain("Constrain reviewed CLI access");
  });

  it("runs a tool with JSON input from a file", async () => {
    const dir = await makeTempDir("cli-input-file");
    const input = path.join(dir, "input.json");
    await fs.writeFile(input, '{"filter":".name"}', "utf8");
    const result = await runCli(["run", "jq", "--input-file", input]);
    expect(result.code).toBe(0);
    const parsed = JSON.parse(result.stdout) as { stdout: string };
    expect(parsed.stdout).toContain("agentport");
  });

  it("rejects path escapes through the CLI", async () => {
    const result = await runCli(["run", "jq", "--json", '{"filter":".","path":"../package.json"}']);
    expect(result.code).not.toBe(0);
    expect(result.stderr).toContain("PATH_ESCAPE");
  });

  it("prints JSON audit reports", async () => {
    const result = await runCli(["audit", "--json"]);
    expect(result.code).toBe(0);
    const issues = JSON.parse(result.stdout) as Array<{ severity: string; code: string }>;
    expect(issues.every((issue) => issue.severity === "info")).toBe(true);
    expect(issues.some((issue) => issue.code === "REPOSITORY_COMMAND_CANDIDATE")).toBe(true);
  });

  it("passes audit --strict when only informational findings exist", async () => {
    const result = await runCli(["audit", "--strict"]);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("REPOSITORY_COMMAND_CANDIDATE");
  });

  it("prints JSON doctor reports", async () => {
    const result = await runCli(["doctor", "--json"]);
    expect(result.code).toBe(0);
    const parsed = JSON.parse(result.stdout) as { ok: boolean; checks: Array<{ name: string }> };
    expect(parsed.ok).toBe(true);
    expect(parsed.checks.some((check) => check.name === "audit")).toBe(true);
  });

  it("prints the manifest schema as JSON", async () => {
    const result = await runCli(["schema"]);
    expect(result.code).toBe(0);
    const parsed = JSON.parse(result.stdout) as { required: string[] };
    expect(parsed.required).toContain("tools");
  });

  it("prints the machine-readable catalog as JSON", async () => {
    const result = await runCli(["catalog"]);
    expect(result.code).toBe(0);
    const parsed = JSON.parse(result.stdout) as {
      mcp: { capabilities: { resources: boolean; prompts: boolean } };
      tools: Array<{ name: string }>;
    };
    expect(parsed.mcp.capabilities.resources).toBe(true);
    expect(parsed.mcp.capabilities.prompts).toBe(true);
    expect(parsed.tools.some((tool) => tool.name === "rg")).toBe(true);
  });

  it("dry-runs Claude Code MCP config", async () => {
    const result = await runCli(["install", "claude-code", "--dry-run"]);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(".mcp.json");
    expect(result.stdout).toContain('"mcpServers"');
    expect(result.stdout).toContain('"command": "node"');
    expect(result.stdout).toContain("${CLAUDE_PROJECT_DIR}/dist/cli.js");
  });

  it("dry-runs Codex MCP config", async () => {
    const result = await runCli(["install", "codex", "--dry-run"]);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(".codex/config.toml");
    expect(result.stdout).toContain('[mcp_servers."agentport"]');
    expect(result.stdout).toContain('enabled_tools = ["bun_test"');
  });

  it("generates docs from the manifest", async () => {
    const dir = await makeTempDir("cli-docs");
    const output = "AGENTPORT.generated.md";
    const result = await runCli([
      "--manifest",
      path.join(root, ".agentport.yaml"),
      "docs",
      "-o",
      path.join(dir, output)
    ]);
    expect(result.code).toBe(0);
    expect(await fs.readFile(path.join(dir, output), "utf8")).toContain("agentport-examples");
  });

  it("runs all manifest fixture tests", async () => {
    const result = await runCli(["test"]);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("16/16 fixture tests passed");
  });

  it("runs all manifest fixture tests as JSON", async () => {
    const result = await runCli(["test", "--json"]);
    expect(result.code).toBe(0);
    const parsed = JSON.parse(result.stdout) as {
      ok: boolean;
      results: Array<{ passed: boolean }>;
    };
    expect(parsed.ok).toBe(true);
    expect(parsed.results).toHaveLength(16);
    expect(parsed.results.every((item) => item.passed)).toBe(true);
  });

  it("initializes a new AgentPort project", async () => {
    const dir = await makeTempDir("cli-init");
    const result = await runCli(["init"], dir);
    expect(result.code).toBe(0);
    expect(await fs.readFile(path.join(dir, ".agentport.yaml"), "utf8")).toContain("example_echo");
  });

  it("keeps repeated init idempotent and supports init --force", async () => {
    const dir = await makeTempDir("cli-init-repeat");
    expect((await runCli(["init"], dir)).code).toBe(0);
    const repeated = await runCli(["init"], dir);
    expect(repeated.code).toBe(0);
    expect(repeated.stdout).toContain("already exists");
    const forced = await runCli(["init", "--force"], dir);
    expect(forced.code).toBe(0);
    expect(forced.stdout).toContain(".agentport.yaml");
  });

  it("adds a tool to an initialized project", async () => {
    const dir = await makeTempDir("cli-add");
    expect((await runCli(["init"], dir)).code).toBe(0);
    const result = await runCli(
      [
        "add",
        "node_version",
        "--command",
        process.execPath,
        "--arg=--version",
        "--description",
        "Print Node version"
      ],
      dir
    );
    expect(result.code).toBe(0);
    expect(await fs.readFile(path.join(dir, ".agentport.yaml"), "utf8")).toContain("node_version");
  });

  it("infers input schema fields from add argv templates", async () => {
    const dir = await makeTempDir("cli-add-infer");
    expect((await runCli(["init"], dir)).code).toBe(0);
    const result = await runCli(
      [
        "add",
        "search",
        "--command",
        "rg",
        "--arg={{query}}",
        "--arg={{path}}",
        "--description",
        "Search files"
      ],
      dir
    );
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("Inferred input fields: path, query");
    const manifest = loadYaml(await fs.readFile(path.join(dir, ".agentport.yaml"), "utf8")) as {
      tools: Array<{
        name: string;
        inputSchema: { required?: string[]; properties: Record<string, unknown> };
        pathInputs?: string[];
      }>;
    };
    const tool = manifest.tools.find((item) => item.name === "search");
    expect(tool?.inputSchema.required).toEqual(["path", "query"]);
    expect(Object.keys(tool?.inputSchema.properties ?? {}).sort()).toEqual(["path", "query"]);
    expect(tool?.pathInputs).toEqual(["path"]);
  });

  it("fails cleanly for missing tools", async () => {
    const result = await runCli(["run", "does_not_exist", "--json", "{}"]);
    expect(result.code).not.toBe(0);
    expect(result.stderr).toContain("TOOL_NOT_FOUND");
  });

  it("exits zero when a configured non-zero wrapped status is successful", async () => {
    const dir = await makeTempDir("cli-success-code");
    const file = path.join(dir, ".agentport.yaml");
    const tool = makeTool({
      name: "accepted",
      argv: ["-e", "process.exit(2)"],
      successExitCodes: [2]
    });
    await fs.writeFile(
      file,
      JSON.stringify({ version: 1, name: "success-code", tools: [tool] }),
      "utf8"
    );
    const result = await runCli(["--manifest", file, "run", "accepted", "--json", "{}"], dir);
    expect(result.code).toBe(0);
    expect((JSON.parse(result.stdout) as { ok: boolean; exitCode: number }).ok).toBe(true);
  });

  it("propagates an unaccepted non-zero wrapped status", async () => {
    const dir = await makeTempDir("cli-failure-code");
    const file = path.join(dir, ".agentport.yaml");
    const tool = makeTool({ name: "rejected", argv: ["-e", "process.exit(3)"] });
    await fs.writeFile(
      file,
      JSON.stringify({ version: 1, name: "failure-code", tools: [tool] }),
      "utf8"
    );
    const result = await runCli(["--manifest", file, "run", "rejected", "--json", "{}"], dir);
    expect(result.code).toBe(3);
    expect((JSON.parse(result.stdout) as { ok: boolean }).ok).toBe(false);
  });

  it("shows help successfully", async () => {
    const result = await runCli(["--help"]);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("constrained wrappers");
  });

  it("prints the package version", async () => {
    const packageJson = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8")) as {
      version: string;
    };
    const result = await runCli(["--version"]);
    expect(result.code).toBe(0);
    expect(result.stdout.trim()).toBe(packageJson.version);
  });
});

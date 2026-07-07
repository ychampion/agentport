import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { makeTempDir } from "../helpers.js";

const root = process.cwd();

interface CliResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

function runCli(args: string[], cwd = root): Promise<CliResult> {
  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      ["--import", "tsx", path.join(root, "src/cli.ts"), ...args],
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
    expect(result.stdout).toContain("Validated 8 tools");
  });

  it("runs a jq wrapped tool and emits structured JSON", async () => {
    const result = await runCli(["run", "jq", "--json", '{"filter":".tagline"}']);
    expect(result.code).toBe(0);
    const parsed = JSON.parse(result.stdout) as { stdout: string };
    expect(parsed.stdout).toContain("Make any CLI safe");
  });

  it("rejects path escapes through the CLI", async () => {
    const result = await runCli(["run", "jq", "--json", '{"filter":".","path":"../package.json"}']);
    expect(result.code).not.toBe(0);
    expect(result.stderr).toContain("PATH_ESCAPE");
  });

  it("prints JSON audit reports", async () => {
    const result = await runCli(["audit", "--json"]);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual([]);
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
    expect(result.stdout).toContain("8/8 fixture tests passed");
  });

  it("initializes a new AgentPort project", async () => {
    const dir = await makeTempDir("cli-init");
    const result = await runCli(["init"], dir);
    expect(result.code).toBe(0);
    expect(await fs.readFile(path.join(dir, ".agentport.yaml"), "utf8")).toContain("example_echo");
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

  it("fails cleanly for missing tools", async () => {
    const result = await runCli(["run", "does_not_exist", "--json", "{}"]);
    expect(result.code).not.toBe(0);
    expect(result.stderr).toContain("TOOL_NOT_FOUND");
  });

  it("shows help successfully", async () => {
    const result = await runCli(["--help"]);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("Make any CLI safe");
  });
});

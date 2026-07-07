import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { executeTool } from "../../src/executor.js";
import { makeTempDir, loadedWithTool, makeTool } from "../helpers.js";

describe("safe executor", () => {
  it("executes a valid argv-array command", async () => {
    const dir = await makeTempDir("exec-ok");
    const result = await executeTool(loadedWithTool(dir), makeTool(), {
      input: { message: "hello" }
    });
    expect(result.exitCode).toBe(0);
    expect(result.ok).toBe(true);
    expect(result.stdout).toContain("hello");
  });

  it("applies schema defaults before execution", async () => {
    const dir = await makeTempDir("schema-default");
    const result = await executeTool(loadedWithTool(dir), makeTool(), { input: {} });
    expect(result.stdout).toContain("hello");
  });

  it("rejects invalid input schema values", async () => {
    const dir = await makeTempDir("bad-input");
    await expect(
      executeTool(loadedWithTool(dir), makeTool(), { input: { message: 123 } })
    ).rejects.toThrow(/must be string/);
  });

  it("kills timed-out commands", async () => {
    const dir = await makeTempDir("timeout");
    const tool = makeTool({
      argv: ["-e", "setTimeout(() => {}, 1000)"],
      timeoutMs: 25
    });
    const result = await executeTool(loadedWithTool(dir, tool), tool);
    expect(result.timedOut).toBe(true);
    expect(result.ok).toBe(false);
  });

  it("caps excessive output", async () => {
    const dir = await makeTempDir("output-cap");
    const tool = makeTool({
      argv: ["-e", "process.stdout.write('x'.repeat(10000))"],
      maxOutputBytes: 128
    });
    const result = await executeTool(loadedWithTool(dir, tool), tool);
    expect(result.outputTruncated).toBe(true);
    expect(result.ok).toBe(false);
    expect(result.stdout.length).toBeLessThanOrEqual(128);
  });

  it("treats configured success exit codes as ok", async () => {
    const dir = await makeTempDir("success-exit-codes");
    const tool = makeTool({
      argv: ["-e", "process.exit(2)"],
      successExitCodes: [0, 2]
    });
    const result = await executeTool(loadedWithTool(dir, tool), tool);
    expect(result.exitCode).toBe(2);
    expect(result.ok).toBe(true);
  });

  it("renders stdin templates for CLIs that read standard input", async () => {
    const dir = await makeTempDir("stdin-template");
    const tool = makeTool({
      argv: ["-e", "process.stdin.pipe(process.stdout)"],
      stdin: "hello {{name}}",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["name"],
        properties: { name: { type: "string" } }
      }
    });
    const result = await executeTool(loadedWithTool(dir, tool), tool, { input: { name: "stdin" } });
    expect(result.ok).toBe(true);
    expect(result.stdout).toBe("hello stdin");
  });

  it("reports missing binaries clearly", async () => {
    const dir = await makeTempDir("missing-bin");
    const tool = makeTool({ command: "definitely-not-agentport-binary" });
    await expect(executeTool(loadedWithTool(dir, tool), tool)).rejects.toThrow(/spawn/);
  });

  it("uses the first executable command candidate when the primary command is missing", async () => {
    const dir = await makeTempDir("command-candidate");
    const tool = makeTool({
      command: "definitely-not-agentport-binary",
      commandCandidates: [process.execPath],
      argv: ["-e", "console.log('candidate-ok')"]
    });
    const result = await executeTool(loadedWithTool(dir, tool), tool);
    expect(result.ok).toBe(true);
    expect(result.command).toBe(process.execPath);
    expect(result.stdout).toContain("candidate-ok");
  });

  it("blocks non-allowlisted environment variables", async () => {
    const dir = await makeTempDir("env-block");
    const tool = makeTool({
      argv: ["-e", "console.log(process.env.SECRET_TOKEN ?? 'missing')"],
      envAllowlist: ["PATH"]
    });
    const result = await executeTool(loadedWithTool(dir, tool), tool, {
      extraEnv: { SECRET_TOKEN: "should-not-pass" }
    });
    expect(result.stdout).toContain("missing");
    expect(result.stdout).not.toContain("should-not-pass");
  });

  it("passes allowlisted environment variables", async () => {
    const dir = await makeTempDir("env-allow");
    const tool = makeTool({
      argv: ["-e", "console.log(process.env.AGENTPORT_VISIBLE)"],
      envAllowlist: ["PATH", "AGENTPORT_VISIBLE"]
    });
    const result = await executeTool(loadedWithTool(dir, tool), tool, {
      extraEnv: { AGENTPORT_VISIBLE: "visible" }
    });
    expect(result.stdout).toContain("visible");
  });

  it("redacts secrets from stdout and stderr", async () => {
    const dir = await makeTempDir("redact");
    const tool = makeTool({
      argv: [
        "-e",
        "console.log(process.env.SECRET_TOKEN); console.error('token=' + process.env.SECRET_TOKEN)"
      ],
      envAllowlist: ["PATH", "SECRET_TOKEN"],
      secretRedaction: { env: ["SECRET_TOKEN"] }
    });
    const result = await executeTool(loadedWithTool(dir, tool), tool, {
      extraEnv: { SECRET_TOKEN: "super-secret" }
    });
    expect(result.stdout + result.stderr).not.toContain("super-secret");
    expect(result.stdout + result.stderr).toContain("[REDACTED]");
  });

  it("does not run shell injection payloads in argv values", async () => {
    const dir = await makeTempDir("injection");
    const marker = path.join(dir, "pwned");
    const result = await executeTool(loadedWithTool(dir), makeTool(), {
      input: { message: `hello; touch ${marker}` }
    });
    expect(result.stdout).toContain(`hello; touch ${marker}`);
    await expect(fs.access(marker)).rejects.toThrow();
  });

  it("rejects shell metacharacters in command names unless shell mode is explicit", async () => {
    const dir = await makeTempDir("command-metachar");
    const tool = makeTool({ command: "echo;touch" });
    await expect(executeTool(loadedWithTool(dir, tool), tool)).rejects.toThrow(
      /shell mode is disabled/
    );
  });

  it("rejects path inputs that escape the manifest jail", async () => {
    const dir = await makeTempDir("path-escape");
    const tool = makeTool({
      argv: ["-e", "console.log(process.argv[1])", "{{path}}"],
      pathInputs: ["path"],
      inputSchema: {
        type: "object",
        properties: { path: { type: "string", "x-agentport-path": true } },
        required: ["path"]
      }
    });
    await expect(
      executeTool(loadedWithTool(dir, tool), tool, { input: { path: "../secret" } })
    ).rejects.toThrow(/escapes/);
  });

  it("requires explicit allow-risk for destructive tools", async () => {
    const dir = await makeTempDir("destructive-risk");
    const tool = makeTool({ risk: "destructive" });
    await expect(executeTool(loadedWithTool(dir, tool), tool, { input: {} })).rejects.toThrow(
      /Destructive tools require/
    );
    const result = await executeTool(loadedWithTool(dir, tool), tool, {
      input: {},
      allowRisks: ["destructive"]
    });
    expect(result.exitCode).toBe(0);
    expect(result.ok).toBe(true);
  });
});

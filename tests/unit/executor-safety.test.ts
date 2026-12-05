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

  it("force-kills commands that ignore graceful timeout termination", async () => {
    const dir = await makeTempDir("timeout-force");
    const tool = makeTool({
      argv: ["-e", "process.on('SIGTERM',()=>{}); setInterval(()=>{},1000)"],
      timeoutMs: 25
    });
    const result = await executeTool(loadedWithTool(dir, tool), tool);
    expect(result.timedOut).toBe(true);
    expect(result.ok).toBe(false);
    expect(result.durationMs).toBeLessThan(2000);
  });

  it.skipIf(process.platform === "win32")(
    "kills descendants in the timed-out process group",
    async () => {
      const dir = await makeTempDir("timeout-tree");
      const marker = path.join(dir, "descendant-marker");
      const childScript = `setTimeout(()=>require('node:fs').writeFileSync(${JSON.stringify(marker)},'alive'),350)`;
      const parentScript = `require('node:child_process').spawn(process.execPath,['-e',${JSON.stringify(
        childScript
      )}],{stdio:'ignore'}); setInterval(()=>{},1000)`;
      const tool = makeTool({ argv: ["-e", parentScript], timeoutMs: 50 });
      const result = await executeTool(loadedWithTool(dir, tool), tool);
      expect(result.timedOut).toBe(true);
      await new Promise((resolve) => setTimeout(resolve, 500));
      await expect(fs.access(marker)).rejects.toThrow();
    }
  );

  it("cancels an in-progress command through AbortSignal", async () => {
    const dir = await makeTempDir("cancel");
    const controller = new AbortController();
    const tool = makeTool({ argv: ["-e", "setInterval(()=>{},1000)"], timeoutMs: 5000 });
    const pending = executeTool(loadedWithTool(dir, tool), tool, { signal: controller.signal });
    setTimeout(() => controller.abort(), 25);
    const result = await pending;
    expect(result.cancelled).toBe(true);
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
    expect(Buffer.byteLength(result.stdout)).toBeLessThanOrEqual(128);
  });

  it("treats maxOutputBytes as a total byte cap and distinguishes exact from one-over", async () => {
    const dir = await makeTempDir("output-byte-cap");
    const exact = makeTool({
      argv: ["-e", "process.stdout.write('1234'); process.stderr.write('5678')"],
      maxOutputBytes: 8
    });
    const exactResult = await executeTool(loadedWithTool(dir, exact), exact);
    expect(exactResult.outputTruncated).toBe(false);
    expect(Buffer.byteLength(exactResult.stdout) + Buffer.byteLength(exactResult.stderr)).toBe(8);

    const over = makeTool({
      argv: ["-e", "process.stdout.write('1234'); process.stderr.write('56789')"],
      maxOutputBytes: 8
    });
    const overResult = await executeTool(loadedWithTool(dir, over), over);
    expect(overResult.outputTruncated).toBe(true);
    expect(
      Buffer.byteLength(overResult.stdout) + Buffer.byteLength(overResult.stderr)
    ).toBeLessThanOrEqual(8);
  });

  it("caps multibyte UTF-8 output in bytes", async () => {
    const dir = await makeTempDir("output-unicode-cap");
    const tool = makeTool({
      argv: ["-e", "process.stdout.write('😀'.repeat(100000))"],
      maxOutputBytes: 9
    });
    const result = await executeTool(loadedWithTool(dir, tool), tool);
    expect(result.outputTruncated).toBe(true);
    expect(Buffer.byteLength(result.stdout)).toBeLessThanOrEqual(11);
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
    await expect(executeTool(loadedWithTool(dir, tool), tool)).rejects.toThrow(
      /No executable command candidate/
    );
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
    expect(result.command).toBe(path.basename(process.execPath));
    expect(result.stdout).toContain("candidate-ok");
  });

  it("resolves named commands from the exact allowlisted child PATH", async () => {
    if (process.platform === "win32") {
      return;
    }
    const dir = await makeTempDir("path-resolution");
    const bin = path.join(dir, "bin");
    await fs.mkdir(bin, { recursive: true });
    const executable = path.join(bin, "agentport-path-tool");
    await fs.writeFile(executable, "#!/bin/sh\nprintf exact-child-path", "utf8");
    await fs.chmod(executable, 0o755);
    const tool = makeTool({
      command: "agentport-path-tool",
      argv: [],
      envAllowlist: ["PATH"]
    });
    const result = await executeTool(loadedWithTool(dir, tool), tool, {
      extraEnv: { PATH: bin }
    });
    expect(result.ok).toBe(true);
    expect(result.stdout).toBe("exact-child-path");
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

  it("does not reflect raw argv values or private absolute cwd paths", async () => {
    const dir = await makeTempDir("invocation-summary");
    const secret = "argv-secret-value";
    const result = await executeTool(loadedWithTool(dir), makeTool(), {
      input: { message: secret }
    });
    expect(
      JSON.stringify({ command: result.command, argv: result.argv, cwd: result.cwd })
    ).not.toContain(secret);
    expect(result.argv).toEqual(["[3 argv value(s) omitted]"]);
    expect(result.cwd).toBe(".");
    expect(result.command).not.toContain(dir);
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

  it("rejects shell metacharacters in command names", async () => {
    const dir = await makeTempDir("command-metachar");
    const tool = makeTool({ command: "echo;touch" });
    await expect(executeTool(loadedWithTool(dir, tool), tool)).rejects.toThrow(
      /disabled metacharacters/
    );
  });

  it("rejects shell mode even when a manifest attempts to opt in", async () => {
    const dir = await makeTempDir("shell-disabled");
    const tool = makeTool({ shell: true });
    await expect(executeTool(loadedWithTool(dir, tool), tool)).rejects.toThrow(
      /not supported in AgentPort v0.1/
    );
  });

  it("rejects CLI option injection through exact path placeholders", async () => {
    const dir = await makeTempDir("option-injection");
    const tool = makeTool({
      argv: ["-e", "console.log(process.argv.slice(1))", "{{path}}"],
      pathInputs: ["path"],
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["path"],
        properties: { path: { type: "string", "x-agentport-path": true } }
      }
    });
    await expect(
      executeTool(loadedWithTool(dir, tool), tool, { input: { path: "--help" } })
    ).rejects.toThrow(/begins with '-'/);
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

  it.skipIf(process.platform === "win32")(
    "checks path inputs from the child's working directory, not only the jail root",
    async () => {
      const dir = await makeTempDir("path-cwd-symlink");
      const outside = await makeTempDir("path-cwd-symlink-outside");
      await fs.writeFile(path.join(outside, "secret.txt"), "secret");
      await fs.mkdir(path.join(dir, "sub"));
      await fs.symlink(outside, path.join(dir, "sub", "link"), "dir");
      const tool = makeTool({
        argv: [
          "-e",
          "console.log(require('node:fs').readFileSync(process.argv[1], 'utf8'))",
          "{{path}}"
        ],
        cwdPolicy: { mode: "fixed", path: "sub", jail: true },
        pathInputs: ["path"],
        inputSchema: {
          type: "object",
          properties: { path: { type: "string", "x-agentport-path": true } },
          required: ["path"]
        }
      });
      await expect(
        executeTool(loadedWithTool(dir, tool), tool, { input: { path: "link/secret.txt" } })
      ).rejects.toThrow(/symbolic link/);
    }
  );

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

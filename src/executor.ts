import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { Ajv } from "ajv";
import { resolveFirstCommand } from "./command.js";
import { AgentPortError } from "./errors.js";
import { isInsidePath, resolveWithinJailSecure } from "./paths.js";
import { createRedactor } from "./redact.js";
import {
  getByPath,
  leadingHyphenAllowedFields,
  renderArgv,
  renderTemplateString
} from "./template.js";
import type { AgentPortTool, LoadedManifest, RunResult, SecretRedaction } from "./types.js";

export interface ExecuteOptions {
  input?: Record<string, unknown>;
  extraEnv?: Record<string, string>;
  allowRisks?: string[];
  signal?: AbortSignal;
}

type TerminationReason = "timeout" | "output" | "cancelled";

export async function executeTool(
  loaded: LoadedManifest,
  tool: AgentPortTool,
  options: ExecuteOptions = {}
): Promise<RunResult> {
  const started = performance.now();
  if (tool.shell === true) {
    throw new AgentPortError(
      "SHELL_DISABLED",
      "Shell execution is not supported in AgentPort v0.1"
    );
  }
  if (/[\r\n\0;&|`$<>]/.test(tool.command)) {
    throw new AgentPortError("COMMAND_UNSAFE", "Command contains disabled metacharacters");
  }
  if (tool.risk === "destructive" && !options.allowRisks?.includes("destructive")) {
    throw new AgentPortError(
      "RISK_NOT_ALLOWED",
      "Destructive tools require --allow-risk destructive before execution"
    );
  }
  if (options.signal?.aborted) {
    throw new AgentPortError("EXECUTION_CANCELLED", "Tool execution was cancelled before start");
  }

  const input = applyDefaults(tool, options.input ?? {});
  validateInput(tool, input);
  const env = buildEnv(tool.envAllowlist, options.extraEnv);
  const redact = createRedactor(mergeRedaction(tool.secretRedaction, options.extraEnv), {
    ...process.env,
    ...options.extraEnv
  });
  const cwd = await resolveCwd(loaded.dir, tool, input);
  await validatePathInputs(loaded.dir, tool, input, cwd);
  const command = await resolveFirstCommand([tool.command, ...(tool.commandCandidates ?? [])], {
    cwd: loaded.dir,
    pathValue: env.PATH ?? ""
  });
  if (!command) {
    throw new AgentPortError(
      "COMMAND_NOT_FOUND",
      `No executable command candidate was found for tool ${tool.name}`
    );
  }
  const argv = renderArgv(tool.argv, input, {
    allowLeadingHyphenFields: leadingHyphenAllowedFields(tool.inputSchema)
  });
  const stdin = tool.stdin === undefined ? undefined : renderTemplateString(tool.stdin, input);

  return await runChild({
    loaded,
    tool,
    command,
    argv,
    cwd,
    env,
    stdin,
    redact,
    signal: options.signal,
    started
  });
}

interface RunChildOptions {
  loaded: LoadedManifest;
  tool: AgentPortTool;
  command: string;
  argv: string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  stdin: string | undefined;
  redact: (value: string) => string;
  signal: AbortSignal | undefined;
  started: number;
}

async function runChild(options: RunChildOptions): Promise<RunResult> {
  const { loaded, tool, command, argv, cwd, env, stdin, redact, signal, started } = options;
  return await new Promise<RunResult>((resolve, reject) => {
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    let capturedBytes = 0;
    let outputTruncated = false;
    let timedOut = false;
    let cancelled = false;
    let settled = false;
    let terminationStarted = false;
    let forceTimer: NodeJS.Timeout | undefined;

    const child = spawn(command, argv, {
      cwd,
      env,
      shell: false,
      windowsHide: true,
      detached: process.platform !== "win32",
      stdio: ["pipe", "pipe", "pipe"]
    });

    const cleanup = (): void => {
      clearTimeout(timeout);
      if (forceTimer) {
        clearTimeout(forceTimer);
      }
      signal?.removeEventListener("abort", onAbort);
    };

    const requestTermination = (reason: TerminationReason): void => {
      if (reason === "timeout") {
        timedOut = true;
      } else if (reason === "output") {
        outputTruncated = true;
      } else {
        cancelled = true;
      }
      if (terminationStarted || settled) {
        return;
      }
      terminationStarted = true;
      terminateProcessTree(child, "SIGTERM");
      forceTimer = setTimeout(() => {
        if (!settled) {
          terminateProcessTree(child, "SIGKILL");
        }
      }, 500);
      forceTimer.unref();
    };

    const capture = (target: Buffer[], chunk: Buffer): void => {
      if (settled || outputTruncated) {
        return;
      }
      const remaining = tool.maxOutputBytes - capturedBytes;
      if (chunk.length <= remaining) {
        if (chunk.length > 0) {
          target.push(Buffer.from(chunk));
          capturedBytes += chunk.length;
        }
        return;
      }
      if (remaining > 0) {
        target.push(Buffer.from(chunk.subarray(0, remaining)));
        capturedBytes += remaining;
      }
      requestTermination("output");
    };

    const onAbort = (): void => requestTermination("cancelled");
    signal?.addEventListener("abort", onAbort, { once: true });

    const timeout = setTimeout(() => requestTermination("timeout"), tool.timeoutMs);
    timeout.unref();

    child.once("error", (error) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(new AgentPortError("SPAWN_FAILED", redact(error.message), { details: error }));
    });

    child.stdout.on("data", (chunk: Buffer) => capture(stdoutChunks, chunk));
    child.stderr.on("data", (chunk: Buffer) => capture(stderrChunks, chunk));
    child.stdin.on("error", (error: NodeJS.ErrnoException) => {
      if (settled || error.code === "EPIPE") {
        return;
      }
      requestTermination("cancelled");
    });

    if (stdin === undefined) {
      child.stdin.end();
    } else {
      child.stdin.end(stdin);
    }

    child.once("close", (exitCode, processSignal) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      const successExitCodes = tool.successExitCodes ?? [0];
      const ok =
        typeof exitCode === "number" &&
        successExitCodes.includes(exitCode) &&
        !timedOut &&
        !outputTruncated &&
        !cancelled;
      const stdout = Buffer.concat(stdoutChunks).toString("utf8");
      const stderr = Buffer.concat(stderrChunks).toString("utf8");
      resolve({
        tool: tool.name,
        command: path.basename(command),
        argv: argv.length === 0 ? [] : [`[${argv.length} argv value(s) omitted]`],
        cwd: publicCwd(loaded.dir, cwd),
        exitCode,
        signal: processSignal,
        ok,
        stdout: redact(stdout),
        stderr: redact(stderr),
        timedOut,
        outputTruncated,
        cancelled,
        durationMs: Math.round(performance.now() - started)
      });
    });
  });
}

export function applyDefaults(
  tool: AgentPortTool,
  input: Record<string, unknown>
): Record<string, unknown> {
  return {
    ...(tool.defaults ?? {}),
    ...schemaDefaults(tool.inputSchema),
    ...input
  };
}

function schemaDefaults(schema: {
  properties?: Record<string, { default?: unknown }>;
}): Record<string, unknown> {
  const defaults: Record<string, unknown> = {};
  for (const [key, property] of Object.entries(schema.properties ?? {})) {
    if ("default" in property) {
      defaults[key] = property.default;
    }
  }
  return defaults;
}

function validateInput(tool: AgentPortTool, input: Record<string, unknown>): void {
  let validate;
  try {
    const ajv = new Ajv({ allErrors: true, strict: false });
    validate = ajv.compile(tool.inputSchema);
  } catch {
    throw new AgentPortError(
      "INPUT_SCHEMA_INVALID",
      `Tool ${tool.name} has an invalid input schema`
    );
  }
  if (!validate(input)) {
    throw new AgentPortError(
      "INPUT_INVALID",
      `Tool input is invalid: ${new Ajv({ allErrors: true, strict: false }).errorsText(validate.errors, { separator: "; " })}`
    );
  }
}

async function validatePathInputs(
  manifestDir: string,
  tool: AgentPortTool,
  input: Record<string, unknown>,
  cwd: string
): Promise<void> {
  const root = jailRoot(manifestDir, tool);
  // The child resolves relative paths from its cwd, so when that cwd sits below the jail
  // root, also check the path the child will actually open, including its symlinks.
  const canonicalRoot = await fs.realpath(root).catch(() => path.resolve(root));
  const cwdFromRoot = isInsidePath(canonicalRoot, cwd) ? path.relative(canonicalRoot, cwd) : "";
  const explicit = new Set(tool.pathInputs ?? []);
  collectSchemaPathFields(tool.inputSchema, "", explicit);
  for (const field of explicit) {
    const value = getByPath(input, field);
    for (const candidate of Array.isArray(value) ? value : [value]) {
      if (candidate === undefined || candidate === null) {
        continue;
      }
      if (typeof candidate !== "string") {
        throw new AgentPortError(
          "PATH_INPUT_TYPE",
          `Path input ${field} must be a string or string array`
        );
      }
      await resolveWithinJailSecure(root, candidate, `input ${field}`);
      if (cwdFromRoot) {
        await resolveWithinJailSecure(root, path.join(cwdFromRoot, candidate), `input ${field}`);
      }
    }
  }
}

interface SchemaWithProperties {
  properties?: Record<string, unknown>;
  items?: unknown;
  "x-agentport-path"?: boolean;
}

function collectSchemaPathFields(schema: unknown, prefix: string, fields: Set<string>): void {
  if (schema === null || typeof schema !== "object") {
    return;
  }
  const schemaObject = schema as SchemaWithProperties;
  if (prefix && schemaObject["x-agentport-path"] === true) {
    fields.add(prefix);
  }
  for (const [key, value] of Object.entries(schemaObject.properties ?? {})) {
    const pathKey = prefix ? `${prefix}.${key}` : key;
    collectSchemaPathFields(value, pathKey, fields);
  }
  if (schemaObject.items !== undefined) {
    collectSchemaPathFields(schemaObject.items, prefix, fields);
  }
}

async function resolveCwd(
  manifestDir: string,
  tool: AgentPortTool,
  input: Record<string, unknown>
): Promise<string> {
  const policy = tool.cwdPolicy;
  const jail = policy.jail !== false;
  const root = jailRoot(manifestDir, tool);
  if (policy.mode === "workspace") {
    const workspace = path.resolve(process.cwd());
    if (!jail) {
      return workspace;
    }
    if (!isInsidePath(path.resolve(root), workspace)) {
      return await resolveWithinJailSecure(root, ".", "cwd");
    }
    return await resolveWithinJailSecure(root, path.relative(root, workspace) || ".", "cwd");
  }
  if (policy.mode === "fixed") {
    return jail
      ? await resolveWithinJailSecure(root, policy.path ?? ".", "cwd")
      : path.resolve(manifestDir, policy.path ?? ".");
  }
  if (policy.mode === "input") {
    const field = policy.field;
    if (!field) {
      throw new AgentPortError("CWD_POLICY_FIELD", "cwdPolicy mode input requires a field");
    }
    const value = getByPath(input, field);
    if (typeof value !== "string") {
      throw new AgentPortError("CWD_POLICY_VALUE", `cwd input ${field} must be a string`);
    }
    return jail
      ? await resolveWithinJailSecure(root, value, "cwd")
      : path.resolve(manifestDir, value);
  }
  return jail ? await resolveWithinJailSecure(root, ".", "cwd") : path.resolve(root);
}

function jailRoot(manifestDir: string, tool: AgentPortTool): string {
  const configured = tool.cwdPolicy.jailRoot;
  if (!configured) {
    return manifestDir;
  }
  return path.isAbsolute(configured)
    ? path.resolve(configured)
    : path.resolve(manifestDir, configured);
}

function buildEnv(allowlist: string[], extraEnv: Record<string, string> = {}): NodeJS.ProcessEnv {
  const source = { ...process.env, ...extraEnv };
  const env: NodeJS.ProcessEnv = {};
  for (const key of allowlist) {
    if (key === "*") {
      throw new AgentPortError("ENV_WILDCARD", "Wildcard env allowlist is not allowed at runtime");
    }
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      throw new AgentPortError(
        "ENV_NAME_INVALID",
        "Environment allowlist contains an invalid name"
      );
    }
    if (source[key] !== undefined) {
      env[key] = source[key];
    }
  }
  return env;
}

function mergeRedaction(
  policy: SecretRedaction | undefined,
  extraEnv: Record<string, string> = {}
): SecretRedaction | undefined {
  const envNames = Object.keys(extraEnv).filter((name) =>
    /(token|secret|password|passwd|key)/i.test(name)
  );
  if (!policy && envNames.length === 0) {
    return undefined;
  }
  return {
    ...policy,
    env: [...(policy?.env ?? []), ...envNames]
  };
}

function publicCwd(manifestDir: string, cwd: string): string {
  const root = path.resolve(manifestDir);
  const resolved = path.resolve(cwd);
  if (!isInsidePath(root, resolved)) {
    return "[outside-manifest]";
  }
  return path.relative(root, resolved) || ".";
}

function terminateProcessTree(
  child: ChildProcessWithoutNullStreams,
  signal: "SIGTERM" | "SIGKILL"
): void {
  const pid = child.pid;
  if (!pid) {
    return;
  }
  if (process.platform === "win32") {
    const args = ["/pid", String(pid), "/t"];
    if (signal === "SIGKILL") {
      args.push("/f");
    }
    const system32 = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32");
    const killer = spawn(path.join(system32, "taskkill.exe"), args, {
      cwd: system32,
      shell: false,
      windowsHide: true,
      stdio: "ignore"
    });
    killer.unref();
    return;
  }
  try {
    process.kill(-pid, signal);
  } catch {
    child.kill(signal);
  }
}

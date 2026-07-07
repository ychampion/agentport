import { spawn } from "node:child_process";
import path from "node:path";
import { Ajv } from "ajv";
import { resolveFirstCommand } from "./command.js";
import { AgentPortError } from "./errors.js";
import { resolveWithinJail } from "./paths.js";
import { createRedactor } from "./redact.js";
import { getByPath, renderArgv, renderTemplateString } from "./template.js";
import type { AgentPortTool, LoadedManifest, RunResult, SecretRedaction } from "./types.js";

export interface ExecuteOptions {
  input?: Record<string, unknown>;
  extraEnv?: Record<string, string>;
  allowRisks?: string[];
}

export async function executeTool(
  loaded: LoadedManifest,
  tool: AgentPortTool,
  options: ExecuteOptions = {}
): Promise<RunResult> {
  const started = performance.now();
  if (tool.shell !== true && /[;&|`$<>]/.test(tool.command)) {
    throw new AgentPortError(
      "COMMAND_UNSAFE",
      "Command contains shell metacharacters but shell mode is disabled"
    );
  }
  if (tool.risk === "destructive" && !options.allowRisks?.includes("destructive")) {
    throw new AgentPortError(
      "RISK_NOT_ALLOWED",
      "Destructive tools require --allow-risk destructive before execution"
    );
  }

  const input = applyDefaults(tool, options.input ?? {});
  validateInput(tool, input);
  validatePathInputs(loaded.dir, tool, input);
  const cwd = resolveCwd(loaded.dir, tool, input);
  const command =
    (await resolveFirstCommand([tool.command, ...(tool.commandCandidates ?? [])], {
      cwd: loaded.dir
    })) ?? tool.command;
  const argv = renderArgv(tool.argv, input);
  const stdin = tool.stdin === undefined ? undefined : renderTemplateString(tool.stdin, input);
  const env = buildEnv(tool.envAllowlist, options.extraEnv);
  const redact = createRedactor(mergeRedaction(tool.secretRedaction, options.extraEnv), {
    ...process.env,
    ...options.extraEnv
  });

  return await new Promise<RunResult>((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    let outputTruncated = false;
    let settled = false;
    let timedOut = false;

    const child = spawn(command, argv, {
      cwd,
      env,
      shell: tool.shell === true,
      windowsHide: true
    });

    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
      setTimeout(() => {
        if (!settled) {
          child.kill("SIGKILL");
        }
      }, 250).unref();
    }, tool.timeoutMs);

    child.on("error", (error) => {
      clearTimeout(timeout);
      reject(new AgentPortError("SPAWN_FAILED", redact(error.message), { details: error }));
    });

    child.stdout.on("data", (chunk: Buffer) => {
      stdout = appendWithCap(stdout, chunk, tool.maxOutputBytes);
      if (Buffer.byteLength(stdout) >= tool.maxOutputBytes) {
        outputTruncated = true;
        child.kill("SIGTERM");
      }
    });

    child.stderr.on("data", (chunk: Buffer) => {
      stderr = appendWithCap(stderr, chunk, tool.maxOutputBytes);
      if (Buffer.byteLength(stderr) >= tool.maxOutputBytes) {
        outputTruncated = true;
        child.kill("SIGTERM");
      }
    });

    if (stdin === undefined) {
      child.stdin.end();
    } else {
      child.stdin.end(stdin);
    }

    child.on("close", (exitCode, signal) => {
      clearTimeout(timeout);
      settled = true;
      const successExitCodes = tool.successExitCodes ?? [0];
      const ok =
        typeof exitCode === "number" &&
        successExitCodes.includes(exitCode) &&
        !timedOut &&
        !outputTruncated;
      resolve({
        tool: tool.name,
        command,
        argv,
        cwd,
        exitCode,
        signal,
        ok,
        stdout: redact(stdout),
        stderr: redact(stderr),
        timedOut,
        outputTruncated,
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
  const ajv = new Ajv({ allErrors: true, strict: false });
  const validate = ajv.compile(tool.inputSchema);
  if (!validate(input)) {
    throw new AgentPortError(
      "INPUT_INVALID",
      ajv.errorsText(validate.errors, { separator: "\n" }),
      {
        details: validate.errors
      }
    );
  }
}

function validatePathInputs(
  manifestDir: string,
  tool: AgentPortTool,
  input: Record<string, unknown>
): void {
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
      resolveWithinJail(jailRoot(manifestDir, tool), candidate, `input ${field}`);
    }
  }
}

interface SchemaWithProperties {
  properties?: Record<string, unknown>;
  "x-agentport-path"?: boolean;
}

function collectSchemaPathFields(schema: unknown, prefix: string, fields: Set<string>): void {
  if (schema === null || typeof schema !== "object") {
    return;
  }
  const schemaObject = schema as SchemaWithProperties;
  for (const [key, value] of Object.entries(schemaObject.properties ?? {})) {
    const pathKey = prefix ? `${prefix}.${key}` : key;
    if (
      value !== null &&
      typeof value === "object" &&
      (value as SchemaWithProperties)["x-agentport-path"] === true
    ) {
      fields.add(pathKey);
    }
    collectSchemaPathFields(value, pathKey, fields);
  }
}

function resolveCwd(
  manifestDir: string,
  tool: AgentPortTool,
  input: Record<string, unknown>
): string {
  const policy = tool.cwdPolicy;
  const jail = policy.jail !== false;
  const root = jailRoot(manifestDir, tool);
  if (policy.mode === "workspace") {
    const workspace = process.cwd();
    if (jail && !path.relative(root, workspace).startsWith("..")) {
      return workspace;
    }
    return jail ? root : workspace;
  }
  if (policy.mode === "fixed") {
    return jail
      ? resolveWithinJail(root, policy.path ?? ".", "cwd")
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
    return jail ? resolveWithinJail(root, value, "cwd") : path.resolve(manifestDir, value);
  }
  return root;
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

function appendWithCap(current: string, chunk: Buffer, cap: number): string {
  const next = current + chunk.toString("utf8");
  if (Buffer.byteLength(next) <= cap) {
    return next;
  }
  return next.slice(0, cap);
}

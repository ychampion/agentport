import fs from "node:fs/promises";
import path from "node:path";
import { Ajv } from "ajv";
import * as yaml from "js-yaml";
import { AgentPortError } from "./errors.js";
import { validateRedactionPolicy } from "./redact.js";
import { manifestSchema } from "./schema.js";
import type { AgentPortManifest, AgentPortTool, LoadedManifest } from "./types.js";

const manifestNames = [".agentport.yaml", ".agentport.yml"];
const maxManifestBytes = 1024 * 1024;
const maxManifestDepth = 64;
const maxManifestNodes = 10_000;

export async function findManifest(startDir?: string): Promise<string> {
  let current = path.resolve(startDir ?? projectDirectoryHint() ?? process.cwd());
  while (true) {
    for (const name of manifestNames) {
      const candidate = path.join(current, name);
      try {
        await fs.access(candidate);
        return candidate;
      } catch {
        // Keep walking upward.
      }
    }
    const parent = path.dirname(current);
    if (parent === current) {
      throw new AgentPortError("MANIFEST_NOT_FOUND", "Could not find .agentport.yaml");
    }
    current = parent;
  }
}

export async function loadManifest(manifestPath?: string): Promise<LoadedManifest> {
  const resolved = manifestPath
    ? path.resolve(projectDirectoryHint() ?? process.cwd(), manifestPath)
    : await findManifest();
  let raw: string;
  try {
    raw = await fs.readFile(resolved, "utf8");
  } catch (error) {
    throw new AgentPortError(
      "MANIFEST_READ",
      `Could not read manifest ${path.basename(resolved)}`,
      {
        details: error
      }
    );
  }
  if (Buffer.byteLength(raw) > maxManifestBytes) {
    throw new AgentPortError(
      "MANIFEST_TOO_LARGE",
      `Manifest exceeds the ${maxManifestBytes}-byte v0.1 limit`
    );
  }

  let parsed: unknown;
  try {
    parsed = yaml.load(raw, { schema: yaml.JSON_SCHEMA });
  } catch (error) {
    const mark = (error as { mark?: { line?: number; column?: number } }).mark;
    const location =
      typeof mark?.line === "number" && typeof mark.column === "number"
        ? ` at line ${mark.line + 1}, column ${mark.column + 1}`
        : "";
    throw new AgentPortError("MANIFEST_PARSE", `Manifest YAML is malformed${location}`);
  }
  assertBoundedPlainData(parsed);
  assertCoarseManifestShape(parsed);

  const manifest = normalizeManifest(parsed);
  validateManifestObject(manifest);
  ensureUniqueToolNames(manifest.tools);

  return { manifest, path: resolved, dir: path.dirname(resolved) };
}

export function validateManifestObject(manifest: AgentPortManifest): void {
  const ajv = new Ajv({ allErrors: true, strict: false });
  let validate;
  try {
    validate = ajv.compile(manifestSchema);
  } catch {
    throw new AgentPortError(
      "MANIFEST_SCHEMA",
      "AgentPort's manifest schema could not be compiled"
    );
  }
  if (!validate(manifest)) {
    throw new AgentPortError(
      "MANIFEST_INVALID",
      ajv.errorsText(validate.errors, { separator: "\n" }),
      {
        details: validate.errors
      }
    );
  }

  validateRedactionPolicy(manifest.defaults?.secretRedaction);
  for (const tool of manifest.tools) {
    try {
      const inputAjv = new Ajv({ allErrors: true, strict: false });
      inputAjv.compile(tool.inputSchema);
    } catch {
      throw new AgentPortError(
        "INPUT_SCHEMA_INVALID",
        `Tool ${tool.name} has an invalid input schema`
      );
    }
    validateRedactionPolicy(tool.secretRedaction);
    validateToolSemantics(tool);
  }
}

export async function writeManifest(
  manifestPath: string,
  manifest: AgentPortManifest
): Promise<void> {
  validateManifestObject(manifest);
  await fs.writeFile(
    manifestPath,
    `${yaml.dump(manifest, { lineWidth: 100, noRefs: true })}`,
    "utf8"
  );
}

function normalizeManifest(input: unknown): AgentPortManifest {
  if (input === null || typeof input !== "object") {
    throw new AgentPortError("MANIFEST_INVALID", "Manifest must be a YAML object");
  }

  const raw = input as Partial<AgentPortManifest>;
  const defaults = raw.defaults ?? {};
  const tools = (raw.tools ?? []).map((tool) => {
    const base: Partial<AgentPortTool> = {
      risk: defaults.risk ?? "read",
      cwdPolicy: defaults.cwdPolicy ?? { mode: "manifest", jail: true },
      envAllowlist: defaults.envAllowlist ?? ["PATH"],
      timeoutMs: defaults.timeoutMs ?? 10_000,
      maxOutputBytes: defaults.maxOutputBytes ?? 1_048_576,
      shell: false
    };
    if (defaults.secretRedaction) {
      base.secretRedaction = defaults.secretRedaction;
    }
    return { ...base, ...tool };
  });

  const normalized: AgentPortManifest = {
    version: raw.version ?? 1,
    name: raw.name ?? "agentport",
    tools
  };
  if (raw.description !== undefined) {
    normalized.description = raw.description;
  }
  if (raw.defaults !== undefined) {
    normalized.defaults = raw.defaults;
  }
  if (raw.testDefaults !== undefined) {
    normalized.testDefaults = raw.testDefaults;
  }
  return normalized;
}

function ensureUniqueToolNames(tools: AgentPortTool[]): void {
  const names = new Set<string>();
  for (const tool of tools) {
    if (names.has(tool.name)) {
      throw new AgentPortError("MANIFEST_DUPLICATE_TOOL", `Duplicate tool name: ${tool.name}`);
    }
    names.add(tool.name);
  }
}

function validateToolSemantics(tool: AgentPortTool): void {
  if (tool.shell === true) {
    throw new AgentPortError(
      "SHELL_DISABLED",
      `Tool ${tool.name} enables shell mode, which is not supported in v0.1`
    );
  }
  if (tool.envAllowlist.includes("*")) {
    throw new AgentPortError(
      "ENV_WILDCARD",
      `Tool ${tool.name} uses a wildcard environment allowlist`
    );
  }
  if (/\r|\n|\0/.test(tool.command)) {
    throw new AgentPortError("COMMAND_INVALID", `Tool ${tool.name} has an invalid command name`);
  }
  for (const candidate of tool.commandCandidates ?? []) {
    if (/\r|\n|\0/.test(candidate)) {
      throw new AgentPortError(
        "COMMAND_INVALID",
        `Tool ${tool.name} has an invalid command candidate`
      );
    }
  }

  const policy = tool.cwdPolicy;
  if (policy.mode === "fixed" && !policy.path) {
    throw new AgentPortError(
      "CWD_POLICY_PATH",
      `Tool ${tool.name} cwdPolicy mode fixed requires a non-empty path`
    );
  }
  if (policy.mode === "input" && !policy.field) {
    throw new AgentPortError(
      "CWD_POLICY_FIELD",
      `Tool ${tool.name} cwdPolicy mode input requires a field`
    );
  }

  const schemaFields = collectSchemaFields(tool.inputSchema);
  for (const field of tool.pathInputs ?? []) {
    if (!schemaFields.has(field.replace(/^input\./, ""))) {
      throw new AgentPortError(
        "PATH_INPUT_UNKNOWN",
        `Tool ${tool.name} pathInputs references unknown input field ${field}`
      );
    }
  }
}

function collectSchemaFields(
  schema: unknown,
  prefix = "",
  fields = new Set<string>()
): Set<string> {
  if (schema === null || typeof schema !== "object") {
    return fields;
  }
  const current = schema as { properties?: Record<string, unknown>; items?: unknown };
  for (const [key, value] of Object.entries(current.properties ?? {})) {
    const field = prefix ? `${prefix}.${key}` : key;
    fields.add(field);
    collectSchemaFields(value, field, fields);
  }
  if (current.items !== undefined) {
    collectSchemaFields(current.items, prefix, fields);
  }
  return fields;
}

function assertCoarseManifestShape(value: unknown): void {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new AgentPortError("MANIFEST_INVALID", "Manifest must be a YAML object");
  }
  const record = value as Record<string, unknown>;
  if (record.tools !== undefined && !Array.isArray(record.tools)) {
    throw new AgentPortError("MANIFEST_INVALID", "Manifest tools must be an array");
  }
  if (
    record.defaults !== undefined &&
    (record.defaults === null ||
      typeof record.defaults !== "object" ||
      Array.isArray(record.defaults))
  ) {
    throw new AgentPortError("MANIFEST_INVALID", "Manifest defaults must be an object");
  }
}

function assertBoundedPlainData(value: unknown): void {
  const seen = new WeakSet<object>();
  let nodes = 0;
  const visit = (current: unknown, depth: number): void => {
    nodes += 1;
    if (depth > maxManifestDepth || nodes > maxManifestNodes) {
      throw new AgentPortError(
        "MANIFEST_COMPLEXITY",
        "Manifest exceeds the v0.1 depth or structure limit"
      );
    }
    if (current === null || typeof current !== "object") {
      return;
    }
    if (seen.has(current)) {
      throw new AgentPortError(
        "MANIFEST_ALIAS",
        "YAML aliases and cyclic/shared object graphs are not supported in v0.1"
      );
    }
    seen.add(current);
    if (Array.isArray(current)) {
      for (const item of current) {
        visit(item, depth + 1);
      }
      return;
    }
    const prototype = Object.getPrototypeOf(current);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new AgentPortError("MANIFEST_VALUE", "Manifest contains a non-JSON value");
    }
    for (const item of Object.values(current as Record<string, unknown>)) {
      visit(item, depth + 1);
    }
  };
  visit(value, 0);
}

function projectDirectoryHint(): string | undefined {
  return process.env.AGENTPORT_PROJECT_DIR || process.env.CLAUDE_PROJECT_DIR;
}

export function getTool(manifest: AgentPortManifest, name: string): AgentPortTool {
  const tool = manifest.tools.find((candidate) => candidate.name === name);
  if (!tool) {
    throw new AgentPortError("TOOL_NOT_FOUND", `No tool named ${name}`);
  }
  return tool;
}

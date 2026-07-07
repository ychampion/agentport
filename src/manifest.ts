import fs from "node:fs/promises";
import path from "node:path";
import { Ajv } from "ajv";
import * as yaml from "js-yaml";
import { AgentPortError } from "./errors.js";
import { manifestSchema } from "./schema.js";
import type { AgentPortManifest, AgentPortTool, LoadedManifest } from "./types.js";

const manifestNames = [".agentport.yaml", ".agentport.yml"];

export async function findManifest(startDir = process.cwd()): Promise<string> {
  let current = path.resolve(startDir);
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
  const resolved = manifestPath ? path.resolve(manifestPath) : await findManifest();
  let raw: string;
  try {
    raw = await fs.readFile(resolved, "utf8");
  } catch (error) {
    throw new AgentPortError("MANIFEST_READ", `Could not read manifest at ${resolved}`, {
      details: error
    });
  }

  let parsed: unknown;
  try {
    parsed = yaml.load(raw);
  } catch (error) {
    throw new AgentPortError(
      "MANIFEST_PARSE",
      `Manifest YAML is malformed: ${(error as Error).message}`
    );
  }

  const manifest = normalizeManifest(parsed);
  validateManifestObject(manifest);
  ensureUniqueToolNames(manifest.tools);

  return { manifest, path: resolved, dir: path.dirname(resolved) };
}

export function validateManifestObject(manifest: AgentPortManifest): void {
  const ajv = new Ajv({ allErrors: true, strict: false });
  const validate = ajv.compile(manifestSchema);
  if (!validate(manifest)) {
    throw new AgentPortError(
      "MANIFEST_INVALID",
      ajv.errorsText(validate.errors, { separator: "\n" }),
      {
        details: validate.errors
      }
    );
  }

  for (const tool of manifest.tools) {
    const inputAjv = new Ajv({ allErrors: true, strict: false });
    inputAjv.compile(tool.inputSchema);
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

export function getTool(manifest: AgentPortManifest, name: string): AgentPortTool {
  const tool = manifest.tools.find((candidate) => candidate.name === name);
  if (!tool) {
    throw new AgentPortError("TOOL_NOT_FOUND", `No tool named ${name}`);
  }
  return tool;
}

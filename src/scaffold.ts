import fs from "node:fs/promises";
import path from "node:path";
import type { AgentPortManifest, RiskLabel } from "./types.js";
import { writeManifest } from "./manifest.js";

export async function initProject(targetDir: string, force = false): Promise<string[]> {
  const created: string[] = [];
  await fs.mkdir(targetDir, { recursive: true });
  const manifestPath = path.join(targetDir, ".agentport.yaml");
  const manifest: AgentPortManifest = {
    version: 1,
    name: path.basename(targetDir),
    description: "AgentPort manifest for reviewed, constrained CLI wrappers.",
    defaults: {
      risk: "read",
      cwdPolicy: { mode: "manifest", jail: true },
      envAllowlist: ["PATH"],
      timeoutMs: 10_000,
      maxOutputBytes: 1_048_576
    },
    tools: [
      {
        name: "example_echo",
        description: "Echo a message without shell interpolation.",
        command: "node",
        argv: ["-e", "console.log(process.argv[1])", "--", "{{message}}"],
        successExitCodes: [0],
        inputSchema: {
          type: "object",
          additionalProperties: false,
          required: ["message"],
          properties: {
            message: { type: "string", description: "Message to print." }
          }
        },
        risk: "read",
        cwdPolicy: { mode: "manifest", jail: true },
        envAllowlist: ["PATH"],
        timeoutMs: 5_000,
        maxOutputBytes: 65_536,
        tests: [
          {
            name: "prints a fixture message",
            input: { message: "hello-agentport" },
            expect: { exitCode: 0, stdoutContains: ["hello-agentport"] }
          }
        ]
      }
    ]
  };
  if (force || !(await exists(manifestPath))) {
    await writeManifest(manifestPath, manifest);
    created.push(manifestPath);
  }
  const docsDir = path.join(targetDir, "docs");
  if (force || !(await exists(docsDir))) {
    await fs.mkdir(docsDir, { recursive: true });
    created.push(docsDir);
  }
  const testDir = path.join(targetDir, "tests", "agentport");
  if (force || !(await exists(testDir))) {
    await fs.mkdir(testDir, { recursive: true });
    await fs.writeFile(
      path.join(testDir, "README.md"),
      "Fixture tests live in .agentport.yaml under each tool.\n"
    );
    created.push(testDir);
  }
  return created;
}

export function buildToolDefinition(options: {
  name: string;
  command: string;
  description?: string;
  argv?: string[];
  risk?: RiskLabel;
}): AgentPortManifest["tools"][number] {
  const fields = collectTemplateFields(options.argv ?? []);
  const pathInputs = fields.filter(isPathLikeField);
  return {
    name: options.name,
    description: options.description ?? `Run ${options.command} through AgentPort.`,
    command: options.command,
    argv: options.argv ?? [],
    successExitCodes: [0],
    inputSchema: {
      type: "object",
      additionalProperties: false,
      ...(fields.length > 0 ? { required: fields } : {}),
      properties: Object.fromEntries(
        fields.map((field) => [
          field,
          {
            type: "string",
            ...(isPathLikeField(field) ? { "x-agentport-path": true } : {})
          }
        ])
      )
    },
    risk: options.risk ?? "read",
    cwdPolicy: { mode: "manifest", jail: true },
    envAllowlist: ["PATH"],
    timeoutMs: 10_000,
    maxOutputBytes: 1_048_576,
    ...(pathInputs.length > 0 ? { pathInputs } : {}),
    tests: []
  };
}

function collectTemplateFields(argv: string[]): string[] {
  const fields = new Set<string>();
  const pattern = /{{\s*([a-zA-Z0-9_-]+)\s*}}/g;
  for (const segment of argv) {
    for (const match of segment.matchAll(pattern)) {
      const field = match[1];
      if (field !== undefined) {
        fields.add(field);
      }
    }
  }
  return [...fields].sort();
}

function isPathLikeField(field: string): boolean {
  return /(^|_|-)(cwd|dir|directory|file|path|paths|manifestPath)$/i.test(field);
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

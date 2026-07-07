import path from "node:path";
import fs from "node:fs/promises";
import type { AgentPortTool, LoadedManifest } from "../src/types.js";

export function fixtureRoot(): string {
  return path.resolve(process.cwd(), "tests", "tmp");
}

export async function makeTempDir(name: string): Promise<string> {
  const root = path.join(
    fixtureRoot(),
    `${name}-${Date.now()}-${Math.random().toString(16).slice(2)}`
  );
  await fs.mkdir(root, { recursive: true });
  return root;
}

export function loadedWithTool(dir: string, tool: Partial<AgentPortTool> = {}): LoadedManifest {
  const fullTool = makeTool(tool);
  return {
    path: path.join(dir, ".agentport.yaml"),
    dir,
    manifest: {
      version: 1,
      name: "test",
      tools: [fullTool]
    }
  };
}

export function makeTool(tool: Partial<AgentPortTool> = {}): AgentPortTool {
  return {
    name: "node_echo",
    description: "Test node command.",
    command: process.execPath,
    argv: ["-e", "console.log(process.argv[1] ?? '')", "{{message}}"],
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        message: { type: "string", default: "hello" }
      }
    },
    risk: "read",
    cwdPolicy: { mode: "manifest", jail: true },
    envAllowlist: ["PATH"],
    timeoutMs: 5000,
    maxOutputBytes: 65536,
    tests: [],
    ...tool
  };
}

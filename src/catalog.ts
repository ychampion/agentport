import fs from "node:fs/promises";
import path from "node:path";
import type { LoadedManifest } from "./types.js";
import { MCP_PROTOCOL_VERSION } from "./mcp.js";
import { agentPortVersion } from "./version.js";

export interface AgentPortCatalog {
  schemaVersion: 1;
  name: string;
  description?: string;
  manifestPath: string;
  mcp: {
    serverName: "agentport";
    protocolVersion: string;
    serverVersion: string;
    command: string;
    args: string[];
    capabilities: {
      tools: true;
      resources: true;
      prompts: true;
    };
  };
  safety: {
    defaultShell: false;
    riskLabels: ["read", "write", "network", "destructive"];
    executionControls: string[];
  };
  tools: Array<{
    name: string;
    title: string;
    description: string;
    inputSchema: unknown;
    risk: string;
    command: string;
    commandCandidates: string[];
    argv: string[];
    hasStdin: boolean;
    successExitCodes: number[];
    cwdPolicy: unknown;
    envAllowlist: string[];
    timeoutMs: number;
    maxOutputBytes: number;
    pathInputs: string[];
    tests: number;
  }>;
}

export function buildCatalog(loaded: LoadedManifest): AgentPortCatalog {
  const manifestRelative = path.relative(loaded.dir, loaded.path) || ".agentport.yaml";
  const catalog: AgentPortCatalog = {
    schemaVersion: 1,
    name: loaded.manifest.name,
    manifestPath: manifestRelative,
    mcp: {
      serverName: "agentport",
      protocolVersion: MCP_PROTOCOL_VERSION,
      serverVersion: agentPortVersion,
      command: "agentport",
      args: ["--manifest", manifestRelative, "serve", "--stdio"],
      capabilities: {
        tools: true,
        resources: true,
        prompts: true
      }
    },
    safety: {
      defaultShell: false,
      riskLabels: ["read", "write", "network", "destructive"],
      executionControls: [
        "argv-array execution by default",
        "shell execution disabled",
        "input schema validation",
        "leading-hyphen placeholder guard",
        "symlink-aware cwd and path jail checks",
        "environment allowlist",
        "process-tree timeout and cancellation",
        "total captured-output byte cap",
        "secret redaction",
        "explicit destructive-risk opt-in for CLI execution"
      ]
    },
    tools: loaded.manifest.tools
      .map((tool) => ({
        name: tool.name,
        title: tool.title ?? tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
        risk: tool.risk,
        command: tool.command,
        commandCandidates: tool.commandCandidates ?? [],
        argv: tool.argv,
        hasStdin: tool.stdin !== undefined,
        successExitCodes: tool.successExitCodes ?? [0],
        cwdPolicy: tool.cwdPolicy,
        envAllowlist: tool.envAllowlist,
        timeoutMs: tool.timeoutMs,
        maxOutputBytes: tool.maxOutputBytes,
        pathInputs: tool.pathInputs ?? [],
        tests: tool.tests.length
      }))
      .sort((a, b) => a.name.localeCompare(b.name))
  };
  if (loaded.manifest.description !== undefined) {
    catalog.description = loaded.manifest.description;
  }
  return catalog;
}

export async function writeCatalog(loaded: LoadedManifest, output: string): Promise<string> {
  const destination = path.resolve(loaded.dir, output);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.writeFile(destination, `${JSON.stringify(buildCatalog(loaded), null, 2)}\n`, "utf8");
  return destination;
}

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { LoadedManifest } from "./types.js";

const modulePath = fileURLToPath(import.meta.url);
const cliEntrypoint =
  path.basename(path.dirname(modulePath)) === "src"
    ? path.resolve(path.dirname(modulePath), "..", "dist", "cli.js")
    : path.resolve(path.dirname(modulePath), "cli.js");

export type InstallTarget = "claude-code" | "claude" | "codex" | "all";

export interface InstallOptions {
  serverName: string;
  command: string;
  args: string[];
  manifestRef: string;
  dryRun: boolean;
}

export interface InstallResult {
  target: "claude-code" | "codex";
  path: string;
  content: string;
  wrote: boolean;
}

export async function installAgentConfigs(
  loaded: LoadedManifest,
  target: InstallTarget,
  options: InstallOptions
): Promise<InstallResult[]> {
  validateInstallOptions(options);
  const targets =
    target === "all"
      ? (["claude-code", "codex"] as const)
      : target === "claude"
        ? (["claude-code"] as const)
        : ([target] as const);

  const results: InstallResult[] = [];
  for (const current of targets) {
    if (current === "claude-code") {
      results.push(await installClaudeCode(loaded, options));
    } else {
      results.push(await installCodex(loaded, options));
    }
  }
  return results;
}

export function serverArgs(options: Pick<InstallOptions, "args" | "manifestRef">): string[] {
  return [...options.args, "--manifest", options.manifestRef, "serve", "--stdio"];
}

async function installClaudeCode(
  loaded: LoadedManifest,
  options: InstallOptions
): Promise<InstallResult> {
  const launch = resolveLaunch(loaded, "claude-code", options);
  const destination = path.join(loaded.dir, ".mcp.json");
  const existing = await readJsonObject(destination);
  const next = {
    ...existing,
    mcpServers: {
      ...(isRecord(existing.mcpServers) ? existing.mcpServers : {}),
      [options.serverName]: {
        type: "stdio",
        command: launch.command,
        args: serverArgs({ args: launch.args, manifestRef: options.manifestRef }),
        env: {
          AGENTPORT_PROJECT_DIR: "${CLAUDE_PROJECT_DIR}"
        }
      }
    }
  };
  const content = `${JSON.stringify(next, null, 2)}\n`;
  if (!options.dryRun) {
    await fs.writeFile(destination, content, "utf8");
  }
  return { target: "claude-code", path: destination, content, wrote: !options.dryRun };
}

async function installCodex(
  loaded: LoadedManifest,
  options: InstallOptions
): Promise<InstallResult> {
  const launch = resolveLaunch(loaded, "codex", options);
  const destination = path.join(loaded.dir, ".codex", "config.toml");
  const existing = await readText(destination);
  const content = upsertGeneratedBlock(existing, options, loaded, launch);
  if (!options.dryRun) {
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.writeFile(destination, content, "utf8");
  }
  return { target: "codex", path: destination, content, wrote: !options.dryRun };
}

function upsertGeneratedBlock(
  existing: string,
  options: InstallOptions,
  loaded: LoadedManifest,
  launch: { command: string; args: string[] }
): string {
  const start = `# BEGIN AgentPort MCP (${options.serverName})`;
  const end = `# END AgentPort MCP (${options.serverName})`;
  const block = `${start}
[mcp_servers.${tomlKey(options.serverName)}]
command = ${tomlString(launch.command)}
args = ${tomlArray(serverArgs({ args: launch.args, manifestRef: options.manifestRef }))}
cwd = ${tomlString(".")}
startup_timeout_sec = 10
tool_timeout_sec = ${Math.max(60, Math.ceil(maxToolTimeoutMs(loaded) / 1000) + 5)}
enabled = true
required = true
enabled_tools = ${tomlArray(loaded.manifest.tools.map((tool) => tool.name).sort())}
${end}
`;
  const pattern = new RegExp(`${escapeRegex(start)}[\\s\\S]*?${escapeRegex(end)}\\n?`, "m");
  if (pattern.test(existing)) {
    return existing.replace(pattern, block);
  }
  const prefix = existing.trimEnd();
  return `${prefix ? `${prefix}\n\n` : ""}${block}`;
}

function resolveLaunch(
  loaded: LoadedManifest,
  target: "claude-code" | "codex",
  options: InstallOptions
): { command: string; args: string[] } {
  if (options.command !== "agentport" || options.args.length > 0) {
    return { command: options.command, args: options.args };
  }

  const relativeEntrypoint = path.relative(loaded.dir, cliEntrypoint);
  if (
    !relativeEntrypoint ||
    relativeEntrypoint.startsWith("..") ||
    path.isAbsolute(relativeEntrypoint)
  ) {
    return { command: options.command, args: options.args };
  }

  const portableEntrypoint = relativeEntrypoint.split(path.sep).join("/");
  return {
    command: "node",
    args: [
      target === "claude-code" ? `\${CLAUDE_PROJECT_DIR}/${portableEntrypoint}` : portableEntrypoint
    ]
  };
}

function maxToolTimeoutMs(loaded: LoadedManifest): number {
  return Math.max(...loaded.manifest.tools.map((tool) => tool.timeoutMs), 0);
}

async function readJsonObject(filePath: string): Promise<Record<string, unknown>> {
  const text = await readText(filePath);
  if (!text.trim()) {
    return {};
  }
  const parsed = JSON.parse(text) as unknown;
  return isRecord(parsed) ? parsed : {};
}

async function readText(filePath: string): Promise<string> {
  try {
    return await fs.readFile(filePath, "utf8");
  } catch {
    return "";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function tomlKey(value: string): string {
  return JSON.stringify(value);
}

function tomlString(value: string): string {
  return JSON.stringify(value);
}

function tomlArray(values: string[]): string {
  return `[${values.map((value) => tomlString(value)).join(", ")}]`;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function validateInstallOptions(options: InstallOptions): void {
  if (!/^[A-Za-z0-9_.-]+$/.test(options.serverName)) {
    throw new Error(
      "MCP server name may contain only letters, numbers, dot, underscore, and hyphen"
    );
  }
  for (const value of [options.command, options.manifestRef, ...options.args]) {
    if (value.length === 0 || /[\r\n\0]/.test(value)) {
      throw new Error(
        "MCP command, arguments, and manifest reference must be non-empty single lines"
      );
    }
  }
}

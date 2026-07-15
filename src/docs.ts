import fs from "node:fs/promises";
import path from "node:path";
import type { LoadedManifest } from "./types.js";

export function renderDocs(loaded: LoadedManifest): string {
  const { manifest } = loaded;
  const lines: string[] = [];
  lines.push(`# ${manifest.name} AgentPort Tools`);
  lines.push("");
  lines.push(manifest.description ?? "Generated AgentPort manifest documentation.");
  lines.push("");
  lines.push("## Safety Model");
  lines.push("");
  lines.push("- Commands run as argv arrays; shell execution is disabled in v0.1.");
  lines.push("- Inputs are validated against each tool input schema before execution.");
  lines.push(
    "- Input-derived argv values beginning with `-` are rejected before a fixed `--` delimiter unless the reviewed schema explicitly opts in."
  );
  lines.push(
    "- Jailed cwd and path inputs reject lexical escapes and existing symlink/junction components."
  );
  lines.push("- Environment variables are passed only when allowlisted.");
  lines.push(
    "- Total captured output is byte-capped, timeouts terminate process trees, and configured secrets are redacted."
  );
  lines.push(
    "- AgentPort is a policy constraint, not an OS sandbox; wrapped binaries keep the current user's permissions."
  );
  lines.push("");
  lines.push("## Tools");
  lines.push("");
  for (const tool of [...manifest.tools].sort((a, b) => a.name.localeCompare(b.name))) {
    lines.push(`### ${tool.name}`);
    lines.push("");
    lines.push(tool.description);
    lines.push("");
    lines.push(`- Command: \`${tool.command} ${tool.argv.join(" ")}\``);
    if ((tool.commandCandidates ?? []).length > 0) {
      lines.push(`- Command fallbacks: \`${tool.commandCandidates?.join("`, `")}\``);
    }
    lines.push(`- Risk: \`${tool.risk}\``);
    lines.push(`- Success exit codes: \`${(tool.successExitCodes ?? [0]).join(", ")}\``);
    lines.push(`- Timeout: \`${tool.timeoutMs}ms\``);
    lines.push(`- Total output cap: \`${tool.maxOutputBytes} bytes\``);
    lines.push(
      `- cwd policy: \`${tool.cwdPolicy.mode}\`${tool.cwdPolicy.jail === false ? " (jail disabled)" : ""}`
    );
    if (tool.stdin !== undefined) {
      lines.push("- stdin: configured");
    }
    lines.push("");
    lines.push("Input schema:");
    lines.push("");
    lines.push("```json");
    lines.push(JSON.stringify(tool.inputSchema, null, 2));
    lines.push("```");
    lines.push("");
    if (tool.tests.length > 0) {
      lines.push("Fixture tests:");
      lines.push("");
      for (const test of tool.tests) {
        lines.push(`- ${test.name}`);
      }
      lines.push("");
    }
  }
  return `${lines.join("\n").trim()}\n`;
}

export async function writeDocs(loaded: LoadedManifest, output = "AGENTPORT.md"): Promise<string> {
  const destination = path.resolve(loaded.dir, output);
  await fs.writeFile(destination, renderDocs(loaded), "utf8");
  return destination;
}

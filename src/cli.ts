#!/usr/bin/env node
import { Command } from "commander";
import { auditManifest, formatAudit } from "./audit.js";
import { writeDocs } from "./docs.js";
import { isAgentPortError } from "./errors.js";
import { executeTool } from "./executor.js";
import { getTool, loadManifest, writeManifest } from "./manifest.js";
import { buildToolDefinition, initProject } from "./scaffold.js";
import { serveMcpStdio } from "./mcp.js";
import { formatTestResults, runToolTests } from "./tester.js";
import type { RiskLabel } from "./types.js";

const program = new Command();

interface InitOptions {
  force?: boolean;
}

interface AddOptions {
  command: string;
  description?: string;
  arg: string[];
  risk: RiskLabel;
}

interface RunOptions {
  json: string;
  allowRisk: string[];
}

interface AuditOptions {
  json?: boolean;
  strict?: boolean;
}

interface DocsOptions {
  output: string;
}

interface ServeOptions {
  stdio?: boolean;
}

program
  .name("agentport")
  .description("Make any CLI safe for AI agents.")
  .version("0.1.0")
  .option("-m, --manifest <path>", "Path to .agentport.yaml");

program
  .command("init")
  .description("Create .agentport.yaml, example tests, and docs scaffold.")
  .option("--force", "Overwrite scaffold files where supported.")
  .action(async (options: InitOptions) => {
    const created = await initProject(process.cwd(), Boolean(options.force));
    process.stdout.write(
      created.length > 0
        ? `Created:\n${created.map((item) => `- ${item}`).join("\n")}\n`
        : "AgentPort scaffold already exists.\n"
    );
  });

program
  .command("add")
  .argument("<name>", "Tool name")
  .description("Add a wrapped CLI tool definition.")
  .requiredOption("--command <command>", "Command to execute")
  .option("--description <description>", "Tool description")
  .option("--arg <arg>", "Append one argv template segment", collect, [])
  .option("--risk <risk>", "Risk label", "read")
  .action(async (name: string, options: AddOptions) => {
    const loaded = await loadManifest(globalManifestPath());
    const definition = {
      name,
      command: options.command,
      argv: options.arg,
      risk: options.risk
    };
    const tool = buildToolDefinition(
      options.description === undefined
        ? definition
        : { ...definition, description: options.description }
    );
    loaded.manifest.tools.push(tool);
    await writeManifest(loaded.path, loaded.manifest);
    process.stdout.write(`Added tool ${name} to ${loaded.path}\n`);
  });

program
  .command("validate")
  .description("Validate manifest schema and all tool definitions.")
  .action(async () => {
    const loaded = await loadManifest(globalManifestPath());
    process.stdout.write(`Validated ${loaded.manifest.tools.length} tools in ${loaded.path}\n`);
  });

program
  .command("run")
  .argument("<tool>", "Tool name")
  .description("Execute one wrapped tool safely.")
  .requiredOption("--json <input>", "JSON input object")
  .option("--allow-risk <risk>", "Allow a risk label for this run", collect, [])
  .action(async (toolName: string, options: RunOptions) => {
    const loaded = await loadManifest(globalManifestPath());
    const tool = getTool(loaded.manifest, toolName);
    const input = JSON.parse(options.json) as Record<string, unknown>;
    const result = await executeTool(loaded, tool, { input, allowRisks: options.allowRisk });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    if (result.timedOut || result.outputTruncated) {
      process.exitCode = 1;
    } else if (typeof result.exitCode === "number") {
      process.exitCode = result.exitCode;
    }
  });

program
  .command("test")
  .description("Run fixture/golden tests for wrapped tools.")
  .action(async () => {
    const loaded = await loadManifest(globalManifestPath());
    const results = await runToolTests(loaded);
    process.stdout.write(formatTestResults(results));
    if (results.some((result) => !result.passed)) {
      process.exitCode = 1;
    }
  });

program
  .command("audit")
  .description("Report policy/safety issues in a manifest.")
  .option("--json", "Emit JSON")
  .option("--strict", "Exit non-zero on warnings as well as errors")
  .action(async (options: AuditOptions) => {
    const loaded = await loadManifest(globalManifestPath());
    const issues = auditManifest(loaded.manifest);
    process.stdout.write(
      options.json ? `${JSON.stringify(issues, null, 2)}\n` : formatAudit(issues)
    );
    const hasError = issues.some((issue) => issue.severity === "error");
    const hasWarning = issues.some((issue) => issue.severity === "warning");
    if (hasError || (options.strict && hasWarning)) {
      process.exitCode = 1;
    }
  });

program
  .command("docs")
  .description("Generate AGENTPORT.md from the manifest.")
  .option("-o, --output <path>", "Output path relative to manifest directory", "AGENTPORT.md")
  .action(async (options: DocsOptions) => {
    const loaded = await loadManifest(globalManifestPath());
    const output = await writeDocs(loaded, options.output);
    process.stdout.write(`Generated ${output}\n`);
  });

program
  .command("serve")
  .description("Expose manifest tools as an MCP stdio server.")
  .option("--stdio", "Serve over stdio")
  .action(async (options: ServeOptions) => {
    if (!options.stdio) {
      throw new Error("Only --stdio transport is supported in v0.1.");
    }
    const loaded = await loadManifest(globalManifestPath());
    await serveMcpStdio(loaded);
  });

program.exitOverride();

try {
  await program.parseAsync(process.argv);
} catch (error) {
  if (isAgentPortError(error)) {
    process.stderr.write(`${error.code}: ${error.message}\n`);
    process.exit(error.exitCode);
  }
  if ((error as { code?: string }).code === "commander.helpDisplayed") {
    process.exit(0);
  }
  if ((error as { exitCode?: number; message?: string }).message) {
    process.stderr.write(`${(error as Error).message}\n`);
  }
  process.exit((error as { exitCode?: number }).exitCode ?? 1);
}

function globalManifestPath(): string | undefined {
  return program.opts<{ manifest?: string }>().manifest;
}

function collect(value: string, previous: string[]): string[] {
  previous.push(value);
  return previous;
}

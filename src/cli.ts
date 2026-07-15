#!/usr/bin/env node
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { Command } from "commander";
import { auditManifest, formatAudit } from "./audit.js";
import { buildCatalog, writeCatalog } from "./catalog.js";
import { writeDocs } from "./docs.js";
import { formatDoctorReport, runDoctor } from "./doctor.js";
import { isAgentPortError } from "./errors.js";
import { executeTool } from "./executor.js";
import { installAgentConfigs, type InstallTarget } from "./installers.js";
import { getTool, loadManifest, writeManifest } from "./manifest.js";
import { buildToolDefinition, initProject } from "./scaffold.js";
import { manifestSchema } from "./schema.js";
import { serveMcpStdio } from "./mcp.js";
import { formatTestResults, runToolTests } from "./tester.js";
import type { RiskLabel } from "./types.js";

const program = new Command();
const require = createRequire(import.meta.url);
const packageJson = require("../package.json") as { version: string };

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
  json?: string;
  inputFile?: string;
  allowRisk: string[];
}

interface ValidateOptions {
  json?: boolean;
}

interface TestOptions {
  json?: boolean;
}

interface AuditOptions {
  json?: boolean;
  strict?: boolean;
}

interface DocsOptions {
  output: string;
}

interface SchemaOptions {
  output?: string;
}

interface CatalogOptions {
  output?: string;
}

interface DoctorOptions {
  json?: boolean;
}

interface InstallCliOptions {
  serverName: string;
  command: string;
  arg: string[];
  manifestRef: string;
  dryRun?: boolean;
}

interface ServeOptions {
  stdio?: boolean;
}

program
  .name("agentport")
  .description("Expose reviewed CLI commands to AI agents through constrained wrappers.")
  .version(packageJson.version)
  .option("-m, --manifest <path>", "Path to .agentport.yaml");

program
  .command("init")
  .description("Create .agentport.yaml, example tests, and docs scaffold.")
  .option("--force", "Overwrite scaffold files where supported.")
  .action(async (options: InitOptions) => {
    const created = await initProject(process.cwd(), Boolean(options.force));
    process.stdout.write(
      created.length > 0
        ? `Created:\n${created.map((item) => `- ${displayPath(item)}`).join("\n")}\n`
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
    const inferredFields = Object.keys(tool.inputSchema.properties ?? {});
    process.stdout.write(`Added tool ${name} to ${displayPath(loaded.path)}\n`);
    if (inferredFields.length > 0) {
      process.stdout.write(`Inferred input fields: ${inferredFields.join(", ")}\n`);
    }
    process.stdout.write(
      "Next: review the manifest entry, add at least one fixture test, then run `agentport validate`, `agentport test`, and `agentport doctor`.\n"
    );
  });

program
  .command("validate")
  .description("Validate manifest schema and all tool definitions.")
  .option("--json", "Emit JSON")
  .action(async (options: ValidateOptions) => {
    const loaded = await loadManifest(globalManifestPath());
    if (options.json) {
      process.stdout.write(
        `${JSON.stringify(
          {
            ok: true,
            path: displayPath(loaded.path),
            name: loaded.manifest.name,
            tools: loaded.manifest.tools.map((tool) => tool.name).sort()
          },
          null,
          2
        )}\n`
      );
    } else {
      process.stdout.write(
        `Validated ${loaded.manifest.tools.length} tools in ${displayPath(loaded.path)}\n`
      );
    }
  });

program
  .command("run")
  .argument("<tool>", "Tool name")
  .description("Execute one wrapped tool safely.")
  .option("--json <input>", "JSON input object")
  .option("--input-file <path>", "Read JSON input object from a file")
  .option("--allow-risk <risk>", "Allow a risk label for this run", collect, [])
  .action(async (toolName: string, options: RunOptions) => {
    const loaded = await loadManifest(globalManifestPath());
    const tool = getTool(loaded.manifest, toolName);
    const input = await readJsonInput(options);
    const result = await executeTool(loaded, tool, { input, allowRisks: options.allowRisk });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    process.exitCode = result.ok
      ? 0
      : typeof result.exitCode === "number" && result.exitCode !== 0
        ? result.exitCode
        : 1;
  });

program
  .command("test")
  .description("Run fixture/golden tests for wrapped tools.")
  .option("--json", "Emit JSON")
  .action(async (options: TestOptions) => {
    const loaded = await loadManifest(globalManifestPath());
    const results = await runToolTests(loaded);
    process.stdout.write(
      options.json
        ? `${JSON.stringify({ ok: results.every((result) => result.passed), results }, null, 2)}\n`
        : formatTestResults(results)
    );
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
    process.stdout.write(`Generated ${displayPath(output)}\n`);
  });

program
  .command("schema")
  .description("Print or write the AgentPort manifest JSON Schema.")
  .option("-o, --output <path>", "Output path")
  .action(async (options: SchemaOptions) => {
    const content = `${JSON.stringify(manifestSchema, null, 2)}\n`;
    if (options.output) {
      const destination = path.resolve(process.cwd(), options.output);
      await fs.mkdir(path.dirname(destination), { recursive: true });
      await fs.writeFile(destination, content, "utf8");
      process.stdout.write(`Generated ${displayPath(destination)}\n`);
    } else {
      process.stdout.write(content);
    }
  });

program
  .command("catalog")
  .description("Print or write a machine-readable AgentPort tool catalog.")
  .option("-o, --output <path>", "Output path relative to the manifest directory")
  .action(async (options: CatalogOptions) => {
    const loaded = await loadManifest(globalManifestPath());
    if (options.output) {
      const output = await writeCatalog(loaded, options.output);
      process.stdout.write(`Generated ${displayPath(output)}\n`);
    } else {
      process.stdout.write(`${JSON.stringify(buildCatalog(loaded), null, 2)}\n`);
    }
  });

program
  .command("doctor")
  .description("Check manifest, audit status, and local command availability.")
  .option("--json", "Emit JSON")
  .action(async (options: DoctorOptions) => {
    const loaded = await loadManifest(globalManifestPath());
    const report = await runDoctor(loaded);
    process.stdout.write(
      options.json ? `${JSON.stringify(report, null, 2)}\n` : formatDoctorReport(report)
    );
    if (!report.ok) {
      process.exitCode = 1;
    }
  });

program
  .command("install")
  .argument("<target>", "Agent client target: claude-code, claude, codex, or all")
  .description("Generate agent MCP client configuration for Claude Code or Codex.")
  .option("--server-name <name>", "MCP server name", "agentport")
  .option("--command <command>", "Command the agent should run", "agentport")
  .option("--arg <arg>", "Command argument placed before AgentPort serve args", collect, [])
  .option(
    "--manifest-ref <path>",
    "Manifest path written into generated client config",
    ".agentport.yaml"
  )
  .option("--dry-run", "Print generated config instead of writing files")
  .action(async (target: InstallTarget, options: InstallCliOptions) => {
    if (!["claude-code", "claude", "codex", "all"].includes(target)) {
      throw new Error("install target must be claude-code, claude, codex, or all");
    }
    const loaded = await loadManifest(globalManifestPath());
    const results = await installAgentConfigs(loaded, target, {
      serverName: options.serverName,
      command: options.command,
      args: options.arg,
      manifestRef: options.manifestRef,
      dryRun: Boolean(options.dryRun)
    });
    for (const result of results) {
      if (options.dryRun) {
        process.stdout.write(`# ${result.target}: ${displayPath(result.path)}\n${result.content}`);
      } else {
        process.stdout.write(`Generated ${displayPath(result.path)}\n`);
      }
    }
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
  if (
    ["commander.helpDisplayed", "commander.version"].includes(
      (error as { code?: string }).code ?? ""
    )
  ) {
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

async function readJsonInput(options: RunOptions): Promise<Record<string, unknown>> {
  if (options.json && options.inputFile) {
    throw new Error("Use either --json or --input-file, not both");
  }
  if (options.inputFile) {
    const content = await fs.readFile(path.resolve(process.cwd(), options.inputFile), "utf8");
    if (Buffer.byteLength(content) > 1024 * 1024) {
      throw new Error("Input JSON file exceeds the 1 MiB v0.1 limit");
    }
    return requireJsonObject(parseJsonInput(content));
  }
  if (options.json) {
    return requireJsonObject(parseJsonInput(options.json));
  }
  return {};
}

function parseJsonInput(value: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    throw new Error("Tool input JSON is malformed");
  }
}

function requireJsonObject(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Tool input must be a JSON object");
  }
  return value as Record<string, unknown>;
}

function displayPath(filePath: string): string {
  const relative = path.relative(process.cwd(), filePath);
  if (relative === "") {
    return ".";
  }
  if (!relative.startsWith("..") && !path.isAbsolute(relative)) {
    return relative;
  }
  return path.basename(filePath);
}

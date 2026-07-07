import path from "node:path";
import { AgentPortError } from "./errors.js";
import { executeTool } from "./executor.js";
import type { AgentPortTool, LoadedManifest, ToolExpectation } from "./types.js";

export interface TestResult {
  tool: string;
  name: string;
  passed: boolean;
  message?: string;
  durationMs: number;
}

export async function runToolTests(loaded: LoadedManifest): Promise<TestResult[]> {
  const results: TestResult[] = [];
  for (const tool of loaded.manifest.tools) {
    for (const test of tool.tests) {
      const started = performance.now();
      try {
        const env = buildTestEnv(loaded, test.env);
        const result = await executeTool(loaded, tool, { input: test.input ?? {}, extraEnv: env });
        assertExpectation(tool, test.expect ?? { exitCode: 0 }, result);
        results.push({
          tool: tool.name,
          name: test.name,
          passed: true,
          durationMs: Math.round(performance.now() - started)
        });
      } catch (error) {
        results.push({
          tool: tool.name,
          name: test.name,
          passed: false,
          message: error instanceof Error ? error.message : String(error),
          durationMs: Math.round(performance.now() - started)
        });
      }
    }
  }
  return results;
}

export function formatTestResults(results: TestResult[]): string {
  const lines = results.map((result) => {
    const status = result.passed ? "PASS" : "FAIL";
    return `${status} ${result.tool} :: ${result.name} (${result.durationMs}ms)${
      result.message ? `\n  ${result.message}` : ""
    }`;
  });
  const passed = results.filter((result) => result.passed).length;
  lines.push(`\n${passed}/${results.length} fixture tests passed.`);
  return `${lines.join("\n")}\n`;
}

function buildTestEnv(
  loaded: LoadedManifest,
  env: Record<string, string> = {}
): Record<string, string> {
  const output = { ...env };
  const prependPath = loaded.manifest.testDefaults?.prependPath;
  if (prependPath) {
    output.PATH = `${path.resolve(loaded.dir, prependPath)}${path.delimiter}${process.env.PATH ?? ""}`;
  }
  return output;
}

function assertExpectation(
  tool: AgentPortTool,
  expectation: ToolExpectation,
  result: Awaited<ReturnType<typeof executeTool>>
): void {
  if (expectation.exitCode !== undefined && result.exitCode !== expectation.exitCode) {
    throw new AgentPortError(
      "TEST_EXIT_CODE",
      `${tool.name} expected exit code ${expectation.exitCode}, got ${result.exitCode}\n${result.stderr}`
    );
  }
  for (const text of expectation.stdoutContains ?? []) {
    if (!result.stdout.includes(text)) {
      throw new AgentPortError(
        "TEST_STDOUT",
        `${tool.name} stdout did not contain ${JSON.stringify(text)}`
      );
    }
  }
  for (const text of expectation.stderrContains ?? []) {
    if (!result.stderr.includes(text)) {
      throw new AgentPortError(
        "TEST_STDERR",
        `${tool.name} stderr did not contain ${JSON.stringify(text)}`
      );
    }
  }
  for (const text of expectation.stdoutNotContains ?? []) {
    if (result.stdout.includes(text)) {
      throw new AgentPortError(
        "TEST_STDOUT_NEGATED",
        `${tool.name} stdout contained ${JSON.stringify(text)}`
      );
    }
  }
  for (const text of expectation.stderrNotContains ?? []) {
    if (result.stderr.includes(text)) {
      throw new AgentPortError(
        "TEST_STDERR_NEGATED",
        `${tool.name} stderr contained ${JSON.stringify(text)}`
      );
    }
  }
}

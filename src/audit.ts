import type { AgentPortManifest } from "./types.js";

export type AuditSeverity = "info" | "warning" | "error";

export interface AuditIssue {
  severity: AuditSeverity;
  tool?: string;
  code: string;
  message: string;
}

export function auditManifest(manifest: AgentPortManifest): AuditIssue[] {
  const issues: AuditIssue[] = [];
  for (const tool of manifest.tools) {
    if (tool.risk === "destructive") {
      issues.push({
        severity: "warning",
        tool: tool.name,
        code: "DESTRUCTIVE_RISK",
        message: "Tool is labeled destructive and should require explicit operator approval."
      });
    }
    if (tool.shell === true) {
      issues.push({
        severity: "error",
        tool: tool.name,
        code: "SHELL_ENABLED",
        message: "Shell execution is disabled for AgentPort v0.1."
      });
    }
    if (tool.envAllowlist.includes("*")) {
      issues.push({
        severity: "error",
        tool: tool.name,
        code: "ENV_WILDCARD",
        message: "Wildcard env allowlists can leak secrets."
      });
    }
    for (const name of tool.envAllowlist) {
      if (/(token|secret|password|passwd|apikey|api_key|credential)/i.test(name)) {
        issues.push({
          severity: "warning",
          tool: tool.name,
          code: "SECRET_ENV_ALLOWED",
          message: `Allowed environment variable ${name} looks secret-bearing.`
        });
      }
    }
    if (tool.timeoutMs > 60_000) {
      issues.push({
        severity: "warning",
        tool: tool.name,
        code: "LONG_TIMEOUT",
        message: "Timeout exceeds 60 seconds."
      });
    }
    if (tool.maxOutputBytes > 10 * 1024 * 1024) {
      issues.push({
        severity: "warning",
        tool: tool.name,
        code: "LARGE_OUTPUT_CAP",
        message: "Output cap exceeds 10 MiB."
      });
    }
    if (tool.cwdPolicy.jail === false) {
      issues.push({
        severity: tool.risk === "destructive" ? "error" : "warning",
        tool: tool.name,
        code: tool.risk === "destructive" ? "UNJAILED_DESTRUCTIVE" : "CWD_JAIL_DISABLED",
        message:
          tool.risk === "destructive"
            ? "A destructive tool must not disable the cwd jail."
            : "cwd jail is disabled; the wrapped binary may operate outside the manifest tree."
      });
    }
    if (tool.tests.length === 0) {
      issues.push({
        severity: "warning",
        tool: tool.name,
        code: "NO_TESTS",
        message: "Tool has no fixture tests."
      });
    }
    if (
      tool.tests.length === 0 &&
      tool.envAllowlist.some((name) =>
        /(token|secret|password|passwd|apikey|api_key|credential)/i.test(name)
      )
    ) {
      issues.push({
        severity: "error",
        tool: tool.name,
        code: "UNTESTED_SECRET_ENV",
        message: "A secret-bearing environment allowlist requires at least one fixture test."
      });
    }
    for (const candidate of tool.commandCandidates ?? []) {
      if (!candidate.startsWith("/") && (candidate.includes("/") || candidate.includes("\\"))) {
        issues.push({
          severity: "info",
          tool: tool.name,
          code: "REPOSITORY_COMMAND_CANDIDATE",
          message:
            "A repository-local command candidate executes code from the checkout and must be reviewed."
        });
      }
    }
    for (const field of collectLeadingHyphenOptIns(tool.inputSchema)) {
      issues.push({
        severity: "warning",
        tool: tool.name,
        code: "LEADING_HYPHEN_ALLOWED",
        message: `Input ${field} may be interpreted as a CLI option; verify the command's parser and tests.`
      });
    }
  }
  return issues;
}

export function formatAudit(issues: AuditIssue[]): string {
  if (issues.length === 0) {
    return "AgentPort audit passed: no policy issues found.\n";
  }
  return (
    issues
      .map(
        (issue) =>
          `${issue.severity.toUpperCase()} ${issue.code}${issue.tool ? ` [${issue.tool}]` : ""}: ${issue.message}`
      )
      .join("\n") + "\n"
  );
}

function collectLeadingHyphenOptIns(schema: unknown, prefix = "", output: string[] = []): string[] {
  if (schema === null || typeof schema !== "object") {
    return output;
  }
  const current = schema as {
    properties?: Record<string, unknown>;
    items?: unknown;
    "x-agentport-allow-leading-hyphen"?: boolean;
  };
  if (prefix && current["x-agentport-allow-leading-hyphen"] === true) {
    output.push(prefix);
  }
  for (const [key, value] of Object.entries(current.properties ?? {})) {
    collectLeadingHyphenOptIns(value, prefix ? `${prefix}.${key}` : key, output);
  }
  if (current.items !== undefined) {
    collectLeadingHyphenOptIns(current.items, prefix, output);
  }
  return output;
}

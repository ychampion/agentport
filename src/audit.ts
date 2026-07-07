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
        severity: "warning",
        tool: tool.name,
        code: "SHELL_ENABLED",
        message: "Shell execution is enabled; prefer argv-array execution."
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
        severity: "warning",
        tool: tool.name,
        code: "CWD_JAIL_DISABLED",
        message: "cwd jail is disabled."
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

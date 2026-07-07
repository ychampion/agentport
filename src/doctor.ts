import { auditManifest, type AuditIssue } from "./audit.js";
import { resolveFirstCommand } from "./command.js";
import type { LoadedManifest } from "./types.js";

export interface DoctorCheck {
  name: string;
  ok: boolean;
  message: string;
}

export interface DoctorReport {
  ok: boolean;
  manifest: string;
  tools: number;
  checks: DoctorCheck[];
  auditIssues: AuditIssue[];
}

export async function runDoctor(loaded: LoadedManifest): Promise<DoctorReport> {
  const auditIssues = auditManifest(loaded.manifest);
  const checks: DoctorCheck[] = [
    {
      name: "manifest",
      ok: true,
      message: `Loaded ${loaded.manifest.tools.length} tools from ${loaded.path}`
    },
    {
      name: "audit",
      ok: !auditIssues.some((issue) => issue.severity === "error"),
      message:
        auditIssues.length === 0
          ? "No audit issues found"
          : `${auditIssues.length} audit issue(s), ${auditIssues.filter((issue) => issue.severity === "error").length} error(s)`
    }
  ];

  for (const tool of loaded.manifest.tools) {
    const resolved = await resolveFirstCommand([tool.command, ...(tool.commandCandidates ?? [])], {
      cwd: loaded.dir
    });
    checks.push({
      name: `binary:${tool.name}`,
      ok: resolved !== undefined,
      message:
        resolved === undefined
          ? `No command candidate found: ${[tool.command, ...(tool.commandCandidates ?? [])].join(", ")}`
          : `${tool.command} resolves to ${resolved}`
    });
  }

  return {
    ok: checks.every((check) => check.ok),
    manifest: loaded.path,
    tools: loaded.manifest.tools.length,
    checks,
    auditIssues
  };
}

export function formatDoctorReport(report: DoctorReport): string {
  const lines = report.checks.map(
    (check) => `${check.ok ? "PASS" : "FAIL"} ${check.name}: ${check.message}`
  );
  lines.push(`\nAgentPort doctor ${report.ok ? "passed" : "failed"}.`);
  return `${lines.join("\n")}\n`;
}

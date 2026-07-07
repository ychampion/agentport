import path from "node:path";
import { describe, expect, it } from "vitest";
import { formatDoctorReport, runDoctor } from "../../src/doctor.js";
import { makeTempDir, makeTool } from "../helpers.js";

describe("doctor report", () => {
  it("passes when the manifest is valid and commands resolve", async () => {
    const dir = await makeTempDir("doctor-ok");
    const report = await runDoctor({
      path: path.join(dir, ".agentport.yaml"),
      dir,
      manifest: {
        version: 1,
        name: "doctor",
        tools: [makeTool()]
      }
    });
    expect(report.ok).toBe(true);
    expect(formatDoctorReport(report)).toContain("AgentPort doctor passed");
  });

  it("uses command candidates when checking local binary availability", async () => {
    const dir = await makeTempDir("doctor-candidate");
    const report = await runDoctor({
      path: path.join(dir, ".agentport.yaml"),
      dir,
      manifest: {
        version: 1,
        name: "doctor",
        tools: [
          makeTool({
            command: "definitely-not-agentport-binary",
            commandCandidates: [process.execPath]
          })
        ]
      }
    });
    expect(report.ok).toBe(true);
    expect(report.checks.some((check) => check.name === "binary:node_echo" && check.ok)).toBe(true);
  });

  it("fails when a command cannot be resolved", async () => {
    const dir = await makeTempDir("doctor-missing");
    const report = await runDoctor({
      path: path.join(dir, ".agentport.yaml"),
      dir,
      manifest: {
        version: 1,
        name: "doctor",
        tools: [makeTool({ command: "definitely-not-agentport-binary" })]
      }
    });
    expect(report.ok).toBe(false);
    expect(report.checks.some((check) => check.name === "binary:node_echo" && !check.ok)).toBe(
      true
    );
  });
});

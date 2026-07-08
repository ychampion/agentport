import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { auditManifest } from "../../src/audit.js";
import { renderDocs, writeDocs } from "../../src/docs.js";
import { loadManifest, validateManifestObject } from "../../src/manifest.js";
import { makeTempDir, makeTool } from "../helpers.js";

describe("manifest loading and validation", () => {
  it("loads the repository example manifest", async () => {
    const loaded = await loadManifest(path.resolve(".agentport.yaml"));
    expect(loaded.manifest.tools.map((tool) => tool.name)).toContain("rg");
    expect(loaded.manifest.tools).toHaveLength(16);
  });

  it("rejects missing required tool fields", () => {
    expect(() =>
      validateManifestObject({
        version: 1,
        name: "bad",
        tools: [{ name: "missing" } as never]
      })
    ).toThrow(/must have required property/);
  });

  it("rejects malformed YAML", async () => {
    const dir = await makeTempDir("malformed-yaml");
    const file = path.join(dir, ".agentport.yaml");
    await fs.writeFile(file, "tools:\n  - name: [", "utf8");
    await expect(loadManifest(file)).rejects.toThrow(/malformed/);
  });

  it("rejects duplicate tool names", async () => {
    const dir = await makeTempDir("duplicate-tools");
    const file = path.join(dir, ".agentport.yaml");
    const tool = makeTool({ name: "same" });
    await fs.writeFile(
      file,
      JSON.stringify({ version: 1, name: "dupes", tools: [tool, tool] }),
      "utf8"
    );
    await expect(loadManifest(file)).rejects.toThrow(/Duplicate tool name/);
  });

  it("rejects invalid nested input schemas", () => {
    expect(() =>
      validateManifestObject({
        version: 1,
        name: "bad-schema",
        tools: [makeTool({ inputSchema: { type: "definitely-not-json-schema" } })]
      })
    ).toThrow();
  });
});

describe("audit reporting", () => {
  it("warns on destructive risk labels", () => {
    const issues = auditManifest({
      version: 1,
      name: "x",
      tools: [makeTool({ risk: "destructive" })]
    });
    expect(issues.some((issue) => issue.code === "DESTRUCTIVE_RISK")).toBe(true);
  });

  it("errors on wildcard env allowlists", () => {
    const issues = auditManifest({
      version: 1,
      name: "x",
      tools: [makeTool({ envAllowlist: ["*"] })]
    });
    expect(
      issues.some((issue) => issue.code === "ENV_WILDCARD" && issue.severity === "error")
    ).toBe(true);
  });

  it("warns when shell execution is enabled", () => {
    const issues = auditManifest({ version: 1, name: "x", tools: [makeTool({ shell: true })] });
    expect(issues.some((issue) => issue.code === "SHELL_ENABLED")).toBe(true);
  });

  it("warns on secret-looking allowed env vars", () => {
    const issues = auditManifest({
      version: 1,
      name: "x",
      tools: [makeTool({ envAllowlist: ["PATH", "SECRET_TOKEN"] })]
    });
    expect(issues.some((issue) => issue.code === "SECRET_ENV_ALLOWED")).toBe(true);
  });
});

describe("docs generation", () => {
  it("renders generated docs with safety model and tool schema", () => {
    const doc = renderDocs({
      path: "/tmp/.agentport.yaml",
      dir: "/tmp",
      manifest: {
        version: 1,
        name: "docs",
        tools: [makeTool({ name: "z_tool" }), makeTool({ name: "a_tool" })]
      }
    });
    expect(doc).toContain("## Safety Model");
    expect(doc.indexOf("### a_tool")).toBeLessThan(doc.indexOf("### z_tool"));
    expect(doc).toContain("Input schema:");
  });

  it("writes AGENTPORT.md to the manifest directory", async () => {
    const dir = await makeTempDir("write-docs");
    const out = await writeDocs({
      path: path.join(dir, ".agentport.yaml"),
      dir,
      manifest: { version: 1, name: "docs", tools: [makeTool()] }
    });
    expect(await fs.readFile(out, "utf8")).toContain("# docs AgentPort Tools");
  });
});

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

  it("resolves relative manifests from the client-provided project directory", async () => {
    const dir = await makeTempDir("client-project-dir");
    const file = path.join(dir, ".agentport.yaml");
    await fs.writeFile(
      file,
      JSON.stringify({ version: 1, name: "client-root", tools: [makeTool()] }),
      "utf8"
    );
    const previous = process.env.CLAUDE_PROJECT_DIR;
    process.env.CLAUDE_PROJECT_DIR = dir;
    try {
      await expect(loadManifest(".agentport.yaml")).resolves.toMatchObject({ path: file });
    } finally {
      if (previous === undefined) {
        delete process.env.CLAUDE_PROJECT_DIR;
      } else {
        process.env.CLAUDE_PROJECT_DIR = previous;
      }
    }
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

  it("rejects malformed top-level tools without leaking a raw TypeError", async () => {
    const dir = await makeTempDir("tools-not-array");
    const file = path.join(dir, ".agentport.yaml");
    await fs.writeFile(file, "version: 1\nname: bad\ntools: nope\n", "utf8");
    await expect(loadManifest(file)).rejects.toThrow(/tools must be an array/);
  });

  it("rejects YAML aliases and excessively deep manifests", async () => {
    const dir = await makeTempDir("manifest-alias");
    const aliasFile = path.join(dir, "alias.yaml");
    await fs.writeFile(
      aliasFile,
      "version: 1\nname: alias\ndefaults: &defaults { timeoutMs: 10 }\ntestDefaults: *defaults\ntools: []\n",
      "utf8"
    );
    await expect(loadManifest(aliasFile)).rejects.toThrow(/aliases/);

    const deepFile = path.join(dir, "deep.yaml");
    await fs.writeFile(
      deepFile,
      `version: 1\nname: deep\ntools: []\nextra: ${"[".repeat(70)}0${"]".repeat(70)}\n`,
      "utf8"
    );
    await expect(loadManifest(deepFile)).rejects.toThrow(/depth or structure/);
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

  it("rejects shell mode, unsafe redaction regexes, and unknown pathInputs", () => {
    expect(() =>
      validateManifestObject({
        version: 1,
        name: "shell",
        tools: [makeTool({ shell: true })]
      })
    ).toThrow(/must be equal to constant|shell mode/i);
    expect(() =>
      validateManifestObject({
        version: 1,
        name: "regex",
        tools: [makeTool({ secretRedaction: { patterns: ["(a+)+$"] } })]
      })
    ).toThrow(/disabled/);
    expect(() =>
      validateManifestObject({
        version: 1,
        name: "path-field",
        tools: [makeTool({ pathInputs: ["typo"] })]
      })
    ).toThrow(/unknown input field/);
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

  it("errors when shell execution is enabled", () => {
    const issues = auditManifest({ version: 1, name: "x", tools: [makeTool({ shell: true })] });
    expect(
      issues.some((issue) => issue.code === "SHELL_ENABLED" && issue.severity === "error")
    ).toBe(true);
  });

  it("warns on secret-looking allowed env vars", () => {
    const issues = auditManifest({
      version: 1,
      name: "x",
      tools: [makeTool({ envAllowlist: ["PATH", "SECRET_TOKEN"] })]
    });
    expect(issues.some((issue) => issue.code === "SECRET_ENV_ALLOWED")).toBe(true);
  });

  it("errors on destructive unjailed tools and untested secret environments", () => {
    const issues = auditManifest({
      version: 1,
      name: "x",
      tools: [
        makeTool({ risk: "destructive", cwdPolicy: { mode: "manifest", jail: false } }),
        makeTool({ envAllowlist: ["PATH", "SECRET_TOKEN"], tests: [] })
      ]
    });
    expect(
      issues.some((issue) => issue.code === "UNJAILED_DESTRUCTIVE" && issue.severity === "error")
    ).toBe(true);
    expect(
      issues.some((issue) => issue.code === "UNTESTED_SECRET_ENV" && issue.severity === "error")
    ).toBe(true);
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

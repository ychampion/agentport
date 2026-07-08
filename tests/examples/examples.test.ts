import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadManifest } from "../../src/manifest.js";
import { runToolTests } from "../../src/tester.js";

describe("example manifest", () => {
  it("contains all required example wrappers", async () => {
    const loaded = await loadManifest(path.resolve(".agentport.yaml"));
    expect(loaded.manifest.tools.map((tool) => tool.name).sort()).toEqual([
      "bun_test",
      "cargo_test",
      "fd",
      "git_diff",
      "git_status",
      "glob_files",
      "grep_text",
      "jq",
      "list_files",
      "node_check",
      "npm_test",
      "prettier_check",
      "pytest",
      "read_file_head",
      "rg",
      "tsc_no_emit"
    ]);
  });

  it("gives every example at least one fixture test", async () => {
    const loaded = await loadManifest(path.resolve(".agentport.yaml"));
    expect(loaded.manifest.tools.every((tool) => tool.tests.length >= 1)).toBe(true);
  });

  it("passes all example fixture tests", async () => {
    const loaded = await loadManifest(path.resolve(".agentport.yaml"));
    const results = await runToolTests(loaded);
    expect(results).toHaveLength(16);
    expect(results.every((result) => result.passed)).toBe(true);
  });
});

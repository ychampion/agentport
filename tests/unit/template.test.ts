import { describe, expect, it } from "vitest";
import { renderArgv, getByPath, renderTemplateString } from "../../src/template.js";

describe("argv template rendering", () => {
  it("renders scalar placeholders as one argv element", () => {
    expect(renderArgv(["--query", "{{query}}"], { query: "hello world" })).toEqual([
      "--query",
      "hello world"
    ]);
  });

  it("expands array placeholders without shell splitting", () => {
    expect(renderArgv(["{{files}}"], { files: ["a b.txt", "c.txt"] })).toEqual([
      "a b.txt",
      "c.txt"
    ]);
  });

  it("omits undefined exact placeholders", () => {
    expect(renderArgv(["before", "{{missing}}", "after"], {})).toEqual(["before", "after"]);
  });

  it("omits false exact placeholders", () => {
    expect(renderArgv(["--flag", "{{enabled}}"], { enabled: false })).toEqual(["--flag"]);
  });

  it("renders embedded scalar placeholders", () => {
    expect(renderArgv(["--format={{format}}"], { format: "json" })).toEqual(["--format=json"]);
  });

  it("reads nested input paths", () => {
    expect(getByPath({ input: { path: "x" }, nested: { value: 42 } }, "nested.value")).toBe(42);
  });

  it("supports input-prefixed placeholders", () => {
    expect(renderArgv(["{{input.name}}"], { name: "agentport" })).toEqual(["agentport"]);
  });

  it("rejects embedded object placeholders", () => {
    expect(() => renderArgv(["--x={{value}}"], { value: { nested: true } })).toThrow(
      /Cannot embed non-scalar/
    );
  });

  it("renders template strings for stdin", () => {
    expect(renderTemplateString("hello {{name}}", { name: "agentport" })).toBe("hello agentport");
  });
});

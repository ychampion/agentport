import { describe, expect, it } from "vitest";
import {
  renderArgv,
  getByPath,
  leadingHyphenAllowedFields,
  renderTemplateString
} from "../../src/template.js";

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

  it("renders zero and empty-string exact values without dropping them", () => {
    expect(renderArgv(["{{zero}}", "{{empty}}"], { zero: 0, empty: "" })).toEqual(["0", ""]);
  });

  it("rejects leading-hyphen exact values before a fixed end-of-options delimiter", () => {
    expect(() => renderArgv(["{{path}}"], { path: "--help" })).toThrow(
      /before a fixed -- delimiter/
    );
    expect(() => renderArgv(["{{paths}}"], { paths: ["ok", "--config=/tmp/x"] })).toThrow(
      /before a fixed -- delimiter/
    );
  });

  it("allows leading-hyphen values after a fixed end-of-options delimiter", () => {
    expect(renderArgv(["--", "{{path}}"], { path: "--help" })).toEqual(["--", "--help"]);
  });

  it("rejects an embedded placeholder that creates a leading option", () => {
    expect(() => renderArgv(["{{prefix}}-suffix"], { prefix: "--config=" })).toThrow(
      /input-derived argv segment/
    );
    expect(renderArgv(["--format={{format}}"], { format: "json" })).toEqual(["--format=json"]);
  });

  it("allows a reviewed schema field to opt into leading-hyphen values", () => {
    const schema = {
      type: "object",
      properties: {
        value: { type: "string", "x-agentport-allow-leading-hyphen": true }
      }
    };
    expect(
      renderArgv(
        ["{{value}}"],
        { value: "-1" },
        {
          allowLeadingHyphenFields: leadingHyphenAllowedFields(schema)
        }
      )
    ).toEqual(["-1"]);
    expect(
      renderArgv(
        ["{{value}}-suffix"],
        { value: "--mode=" },
        {
          allowLeadingHyphenFields: leadingHyphenAllowedFields(schema)
        }
      )
    ).toEqual(["--mode=-suffix"]);
  });
});

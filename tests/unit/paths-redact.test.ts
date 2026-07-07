import { describe, expect, it } from "vitest";
import { relativePathIsSafe, resolveWithinJail, isInsidePath } from "../../src/paths.js";
import { createRedactor } from "../../src/redact.js";

describe("path jail helpers", () => {
  it("resolves paths inside the jail", () => {
    expect(resolveWithinJail("/tmp/root", "a/b.txt")).toBe("/tmp/root/a/b.txt");
  });

  it("allows the jail root itself", () => {
    expect(isInsidePath("/tmp/root", "/tmp/root")).toBe(true);
  });

  it("rejects parent traversal", () => {
    expect(() => resolveWithinJail("/tmp/root", "../secret")).toThrow(/escapes/);
  });

  it("rejects absolute input paths", () => {
    expect(() => resolveWithinJail("/tmp/root", "/etc/passwd")).toThrow(/relative/);
  });

  it("rejects NUL bytes", () => {
    expect(() => resolveWithinJail("/tmp/root", "a\0b")).toThrow(/NUL/);
  });

  it("reports safe relative paths", () => {
    expect(relativePathIsSafe("src/index.ts")).toBe(true);
  });

  it("reports unsafe relative escapes", () => {
    expect(relativePathIsSafe("../index.ts")).toBe(false);
  });
});

describe("secret redaction", () => {
  it("redacts configured secret environment values", () => {
    const redact = createRedactor({ env: ["TOKEN"] }, { TOKEN: "super-secret-value" });
    expect(redact("token=super-secret-value")).toBe("token=[REDACTED]");
  });

  it("redacts secret-looking environment values by name", () => {
    const redact = createRedactor(undefined, { PASSWORD: "hunter2" });
    expect(redact("password hunter2")).toBe("password [REDACTED]");
  });

  it("redacts configured regex patterns", () => {
    const redact = createRedactor({ patterns: ["gho_[A-Za-z0-9_]+"] });
    expect(redact("token gho_abc123")).toBe("token [REDACTED]");
  });
});

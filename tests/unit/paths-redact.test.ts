import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  relativePathIsSafe,
  resolveWithinJail,
  resolveWithinJailSecure,
  isInsidePath
} from "../../src/paths.js";
import { createRedactor, validateRedactionPolicy } from "../../src/redact.js";
import { makeTempDir } from "../helpers.js";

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

  it("rejects Windows drive, UNC, mixed-separator traversal, and empty paths portably", () => {
    expect(() => resolveWithinJail("/tmp/root", "C:\\Windows\\system.ini")).toThrow(/relative/);
    expect(() => resolveWithinJail("/tmp/root", "\\\\server\\share\\file")).toThrow(/relative/);
    expect(() => resolveWithinJail("/tmp/root", "..\\secret")).toThrow(/escapes/);
    expect(() => resolveWithinJail("/tmp/root", "a/../b")).toThrow(/escapes/);
    expect(() => resolveWithinJail("/tmp/root", "link/../../secret")).toThrow(/escapes/);
    expect(() => resolveWithinJail("/tmp/root", "C:secret")).toThrow(/relative/);
    expect(() => resolveWithinJail("/tmp/root", "")).toThrow(/empty/);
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

  it.skipIf(process.platform === "win32")(
    "rejects existing symlinks and not-yet-existing outputs below symlinked directories",
    async () => {
      const jail = await makeTempDir("path-symlink-jail");
      const outside = await makeTempDir("path-symlink-outside");
      await fs.writeFile(path.join(outside, "secret.txt"), "secret", "utf8");
      await fs.symlink(outside, path.join(jail, "escape"), "dir");
      await expect(resolveWithinJailSecure(jail, "escape/secret.txt")).rejects.toThrow(
        /symbolic link or junction/
      );
      await expect(resolveWithinJailSecure(jail, "escape/new.txt")).rejects.toThrow(
        /symbolic link or junction/
      );
    }
  );

  it.skipIf(process.platform === "win32")(
    "rejects a jail root reached through a symlink",
    async () => {
      const target = await makeTempDir("path-root-target");
      const parent = await makeTempDir("path-root-parent");
      const linkedRoot = path.join(parent, "linked-root");
      await fs.symlink(target, linkedRoot, "dir");
      await expect(resolveWithinJailSecure(linkedRoot, ".")).rejects.toThrow(/jail root/);
    }
  );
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

  it("redacts overlapping literals longest-first and supports Unicode and multiline values", () => {
    const redact = createRedactor(
      { env: ["TOKEN", "SHORT"] },
      { TOKEN: "秘密\nvalue-long", SHORT: "value-long" }
    );
    expect(redact("秘密\nvalue-long / value-long")).toBe("[REDACTED] / [REDACTED]");
  });

  it("treats replacement tokens as literal text", () => {
    const redact = createRedactor({ env: ["TOKEN"], replacement: "$&-$1" }, { TOKEN: "secret" });
    expect(redact("secret")).toBe("$&-$1");
  });

  it("rejects malformed and pathological redaction patterns", () => {
    expect(() => validateRedactionPolicy({ patterns: ["["] })).toThrow(/not a valid/);
    expect(() => validateRedactionPolicy({ patterns: ["(a+)+$"] })).toThrow(/disabled/);
    expect(() => validateRedactionPolicy({ patterns: [""] })).toThrow(/1-256/);
  });
});

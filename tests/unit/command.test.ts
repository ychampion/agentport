import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveCommand } from "../../src/command.js";
import { makeTempDir } from "../helpers.js";

describe("command resolution", () => {
  it("resolves relative executable candidates with configured extensions", async () => {
    const dir = await makeTempDir("command-extension");
    const binDir = path.join(dir, "bin");
    await fs.mkdir(binDir, { recursive: true });
    const executable = path.join(binDir, "tool.cmd");
    await fs.writeFile(executable, "echo ok\n", "utf8");
    await fs.chmod(executable, 0o755);

    await expect(
      resolveCommand("bin/tool", { cwd: dir, executableExtensions: [".cmd"] })
    ).resolves.toBe(executable);
  });

  it("does not resolve directories or non-executable files", async () => {
    const dir = await makeTempDir("command-invalid");
    const binDir = path.join(dir, "bin");
    await fs.mkdir(path.join(binDir, "directory-tool"), { recursive: true });
    const file = path.join(binDir, "plain-tool");
    await fs.writeFile(file, "not executable", "utf8");
    await fs.chmod(file, 0o644);
    await expect(resolveCommand("directory-tool", { cwd: dir, pathValue: binDir })).resolves.toBe(
      undefined
    );
    if (process.platform !== "win32") {
      await expect(resolveCommand("plain-tool", { cwd: dir, pathValue: binDir })).resolves.toBe(
        undefined
      );
    }
  });

  it("resolves relative PATH entries against the configured cwd", async () => {
    if (process.platform === "win32") {
      return;
    }
    const dir = await makeTempDir("command-relative-path");
    const binDir = path.join(dir, "bin");
    await fs.mkdir(binDir, { recursive: true });
    const executable = path.join(binDir, "tool");
    await fs.writeFile(executable, "#!/bin/sh\nexit 0\n", "utf8");
    await fs.chmod(executable, 0o755);
    await expect(resolveCommand("tool", { cwd: dir, pathValue: "bin" })).resolves.toBe(executable);
  });
});

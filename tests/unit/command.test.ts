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
});

import { constants } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";

export async function resolveCommand(
  command: string,
  options: { cwd?: string; pathValue?: string } = {}
): Promise<string | undefined> {
  if (hasPathSeparator(command)) {
    const candidate = path.isAbsolute(command)
      ? command
      : path.resolve(options.cwd ?? process.cwd(), command);
    return (await isExecutable(candidate)) ? candidate : undefined;
  }

  const pathValue = options.pathValue ?? process.env.PATH ?? "";
  const extensions =
    process.platform === "win32" ? (process.env.PATHEXT ?? ".EXE;.CMD;.BAT;.COM").split(";") : [""];
  for (const dir of pathValue.split(path.delimiter)) {
    if (!dir) {
      continue;
    }
    for (const extension of extensions) {
      const candidate = path.join(dir, `${command}${extension}`);
      if (await isExecutable(candidate)) {
        return candidate;
      }
    }
  }
  return undefined;
}

export async function resolveFirstCommand(
  commands: string[],
  options: { cwd?: string; pathValue?: string } = {}
): Promise<string | undefined> {
  for (const command of commands) {
    const resolved = await resolveCommand(command, options);
    if (resolved) {
      return resolved;
    }
  }
  return undefined;
}

function hasPathSeparator(command: string): boolean {
  return command.includes("/") || command.includes("\\");
}

async function isExecutable(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

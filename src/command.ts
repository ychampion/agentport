import { constants } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";

interface ResolveCommandOptions {
  cwd?: string;
  pathValue?: string;
  executableExtensions?: string[];
}

export async function resolveCommand(
  command: string,
  options: ResolveCommandOptions = {}
): Promise<string | undefined> {
  const extensions = executableExtensions(options);
  if (hasPathSeparator(command)) {
    const baseCandidate = path.isAbsolute(command)
      ? command
      : path.resolve(options.cwd ?? process.cwd(), command);
    for (const extension of extensions) {
      const candidate = `${baseCandidate}${extension}`;
      if (await isExecutable(candidate)) {
        return candidate;
      }
    }
    return undefined;
  }

  const pathValue = options.pathValue ?? process.env.PATH ?? "";
  for (const dir of pathValue.split(path.delimiter)) {
    if (!dir) {
      continue;
    }
    const searchDir = path.isAbsolute(dir) ? dir : path.resolve(options.cwd ?? process.cwd(), dir);
    for (const extension of extensions) {
      const candidate = path.join(searchDir, `${command}${extension}`);
      if (await isExecutable(candidate)) {
        return candidate;
      }
    }
  }
  return undefined;
}

export async function resolveFirstCommand(
  commands: string[],
  options: ResolveCommandOptions = {}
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

function executableExtensions(options: ResolveCommandOptions): string[] {
  const configured =
    options.executableExtensions ??
    (process.platform === "win32" ? (process.env.PATHEXT ?? ".EXE;.CMD;.BAT;.COM").split(";") : []);
  return ["", ...configured.filter(Boolean)];
}

async function isExecutable(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath, constants.X_OK);
    const stats = await fs.stat(filePath);
    return stats.isFile();
  } catch {
    return false;
  }
}

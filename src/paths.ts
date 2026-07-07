import path from "node:path";
import { AgentPortError } from "./errors.js";

export function isInsidePath(parent: string, child: string): boolean {
  const relative = path.relative(parent, child);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

export function resolveWithinJail(jailRoot: string, candidate: string, label = "path"): string {
  if (candidate.includes("\0")) {
    throw new AgentPortError("PATH_NUL", `${label} contains a NUL byte`);
  }

  if (path.isAbsolute(candidate)) {
    throw new AgentPortError("PATH_ABSOLUTE", `${label} must be relative to the jail root`);
  }

  const root = path.resolve(jailRoot);
  const resolved = path.resolve(root, candidate);
  if (!isInsidePath(root, resolved)) {
    throw new AgentPortError("PATH_ESCAPE", `${label} escapes the configured jail`);
  }
  return resolved;
}

export function relativePathIsSafe(candidate: string): boolean {
  if (candidate.includes("\0") || path.isAbsolute(candidate)) {
    return false;
  }
  const normalized = path.normalize(candidate);
  return normalized !== ".." && !normalized.startsWith(`..${path.sep}`);
}

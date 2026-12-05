import fs from "node:fs/promises";
import path from "node:path";
import { AgentPortError } from "./errors.js";

export function isInsidePath(parent: string, child: string): boolean {
  const relative = path.relative(parent, child);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

export function resolveWithinJail(jailRoot: string, candidate: string, label = "path"): string {
  const normalizedCandidate = normalizeRelativeCandidate(candidate, label);

  const root = path.resolve(jailRoot);
  const resolved = path.resolve(root, normalizedCandidate);
  if (!isInsidePath(root, resolved)) {
    throw new AgentPortError("PATH_ESCAPE", `${label} escapes the configured jail`);
  }
  return resolved;
}

/**
 * Resolve a jailed path while rejecting symlink or junction traversal through every
 * existing component. For a not-yet-existing output, the nearest existing ancestor
 * is checked. This narrows symlink escapes but cannot eliminate a malicious TOCTOU
 * swap performed after validation; callers needing that guarantee need OS isolation.
 */
export async function resolveWithinJailSecure(
  jailRoot: string,
  candidate: string,
  label = "path"
): Promise<string> {
  const normalizedCandidate = normalizeRelativeCandidate(candidate, label);
  const configuredRoot = path.resolve(jailRoot);
  const root = await canonicalJailRoot(configuredRoot, label);
  const resolved = path.resolve(root, normalizedCandidate);
  if (!isInsidePath(root, resolved)) {
    throw new AgentPortError("PATH_ESCAPE", `${label} escapes the configured jail`);
  }

  const relative = path.relative(root, resolved);
  let current = root;
  for (const component of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, component);
    let stats;
    try {
      stats = await fs.lstat(current);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        break;
      }
      throw new AgentPortError("PATH_INSPECT", `Could not inspect ${label}`, { details: error });
    }
    if (stats.isSymbolicLink()) {
      throw new AgentPortError(
        "PATH_SYMLINK",
        `${label} traverses a symbolic link or junction while jailed`
      );
    }
  }

  const existingAncestor = await nearestExistingAncestor(resolved, root, label);
  const canonicalAncestor = await fs.realpath(existingAncestor);
  if (!isInsidePath(root, canonicalAncestor)) {
    throw new AgentPortError("PATH_ESCAPE", `${label} resolves outside the configured jail`);
  }
  return resolved;
}

export function relativePathIsSafe(candidate: string): boolean {
  try {
    normalizeRelativeCandidate(candidate, "path");
    return true;
  } catch {
    return false;
  }
}

async function canonicalJailRoot(configuredRoot: string, label: string): Promise<string> {
  let stats;
  try {
    stats = await fs.lstat(configuredRoot);
  } catch (error) {
    throw new AgentPortError("PATH_JAIL_ROOT", `Configured jail root for ${label} does not exist`, {
      details: error
    });
  }
  if (stats.isSymbolicLink()) {
    throw new AgentPortError(
      "PATH_JAIL_SYMLINK",
      `Configured jail root for ${label} must not be a symbolic link or junction`
    );
  }
  if (!stats.isDirectory()) {
    throw new AgentPortError(
      "PATH_JAIL_ROOT",
      `Configured jail root for ${label} is not a directory`
    );
  }
  const canonical = await fs.realpath(configuredRoot);
  if (path.relative(configuredRoot, canonical) !== "") {
    throw new AgentPortError(
      "PATH_JAIL_SYMLINK",
      `Configured jail root for ${label} traverses a symbolic link or junction`
    );
  }
  return canonical;
}

async function nearestExistingAncestor(
  candidate: string,
  root: string,
  label: string
): Promise<string> {
  let current = candidate;
  while (isInsidePath(root, current)) {
    try {
      await fs.lstat(current);
      return current;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw new AgentPortError("PATH_INSPECT", `Could not inspect ${label}`, { details: error });
      }
    }
    if (current === root) {
      break;
    }
    current = path.dirname(current);
  }
  return root;
}

function normalizeRelativeCandidate(candidate: string, label: string): string {
  if (candidate.includes("\0")) {
    throw new AgentPortError("PATH_NUL", `${label} contains a NUL byte`);
  }
  if (candidate.length === 0) {
    throw new AgentPortError("PATH_EMPTY", `${label} must not be empty`);
  }
  if (
    path.isAbsolute(candidate) ||
    /^[a-zA-Z]:[\\/]/.test(candidate) ||
    candidate.startsWith("\\\\") ||
    candidate.startsWith("//")
  ) {
    throw new AgentPortError("PATH_ABSOLUTE", `${label} must be relative to the jail root`);
  }
  // A drive-relative path such as C:secret resolves against that drive's current directory.
  if (/^[a-zA-Z]:/.test(candidate)) {
    throw new AgentPortError("PATH_ABSOLUTE", `${label} must be relative to the jail root`);
  }

  // Treat both separator styles as separators on every platform so a manifest has
  // one portable containment policy rather than host-dependent traversal behavior.
  const portable = candidate.replaceAll("\\", path.sep).replaceAll("/", path.sep);
  // Reject every ".." segment before normalizing: the OS applies ".." after following a
  // symlink, so link/../x can leave the jail even though it normalizes to x.
  if (portable.split(path.sep).includes("..")) {
    throw new AgentPortError("PATH_ESCAPE", `${label} escapes the configured jail`);
  }
  const normalized = path.normalize(portable);
  if (normalized === ".." || normalized.startsWith(`..${path.sep}`)) {
    throw new AgentPortError("PATH_ESCAPE", `${label} escapes the configured jail`);
  }
  return normalized;
}

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packageEntries = ["dist", "schemas", "README.md", "LICENSE", "package.json"];
const cliPath = path.join(root, "dist", "cli.js");

await fs.access(cliPath);

for (const entry of packageEntries) {
  await normalize(path.join(root, entry));
}

async function normalize(target) {
  const stat = await fs.lstat(target);
  if (stat.isSymbolicLink()) {
    throw new Error(`Refusing to package symbolic link: ${path.relative(root, target)}`);
  }
  if (stat.isDirectory()) {
    await fs.chmod(target, 0o755);
    const entries = await fs.readdir(target);
    for (const entry of entries.sort()) {
      await normalize(path.join(target, entry));
    }
    return;
  }
  if (!stat.isFile()) {
    throw new Error(`Unsupported package entry type: ${path.relative(root, target)}`);
  }
  await fs.chmod(target, target === cliPath ? 0o755 : 0o644);
}

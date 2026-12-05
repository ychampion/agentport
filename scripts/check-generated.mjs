import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const generatedFiles = [
  "AGENTPORT.md",
  "schemas/agentport-manifest.schema.json",
  ".agentport/catalog.json"
];

const before = await readGeneratedFiles();

await runNode(["dist/cli.js", "docs"]);
await runNode(["dist/cli.js", "schema", "-o", "schemas/agentport-manifest.schema.json"]);
await runNode(["dist/cli.js", "catalog", "-o", ".agentport/catalog.json"]);

const after = await readGeneratedFiles();
const changed = generatedFiles.filter((file) => before.get(file) !== after.get(file));

if (changed.length > 0) {
  console.error(`Generated files were stale: ${changed.join(", ")}`);
  process.exitCode = 1;
} else {
  console.log("Generated files are current");
}

async function readGeneratedFiles() {
  return new Map(
    await Promise.all(
      generatedFiles.map(async (file) => [file, await fs.readFile(path.join(root, file), "utf8")])
    )
  );
}

function runNode(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: root,
      env: process.env,
      shell: false,
      stdio: "inherit"
    });
    child.on("error", reject);
    child.on("close", (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(
        new Error(
          `node ${args.join(" ")} failed${signal ? ` with signal ${signal}` : ` with exit ${code}`}`
        )
      );
    });
  });
}

import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const destination = safeDestination(process.argv[2] ?? "release");

await fs.rm(destination, { recursive: true, force: true });
await fs.mkdir(destination, { recursive: true });

const packed = await run(npmCommand(), ["pack", "--json", "--pack-destination", destination]);
const metadata = parsePackOutput(packed.stdout);
if (metadata.length !== 1 || typeof metadata[0]?.filename !== "string") {
  throw new Error(`Expected one packed artifact, received ${metadata.length}`);
}

const packageJson = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8"));
const entry = metadata[0];
if (entry.name !== packageJson.name || entry.version !== packageJson.version) {
  throw new Error(
    `Packed identity ${entry.name}@${entry.version} does not match ${packageJson.name}@${packageJson.version}`
  );
}

const tarball = path.join(destination, entry.filename);
const digest = crypto
  .createHash("sha256")
  .update(await fs.readFile(tarball))
  .digest("hex");
await fs.writeFile(
  path.join(destination, "npm-pack.json"),
  `${JSON.stringify(metadata, null, 2)}\n`,
  "utf8"
);
await fs.writeFile(
  path.join(destination, "SHASUMS256.txt"),
  `${digest}  ${entry.filename}\n`,
  "utf8"
);

console.log(`Packed ${entry.filename}`);
console.log(`SHA-256 ${digest}`);

function safeDestination(input) {
  const resolved = path.resolve(root, input);
  const relative = path.relative(root, resolved);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Release destination must be a child of the repository root");
  }
  return resolved;
}

function parsePackOutput(output) {
  const start = output.indexOf("[");
  const end = output.lastIndexOf("]");
  if (start === -1 || end < start) {
    throw new Error(`Could not parse npm pack JSON output:\n${output}`);
  }
  return JSON.parse(output.slice(start, end + 1));
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, env: process.env, shell: false });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        reject(new Error(`${command} ${args.join(" ")} failed with ${code}\n${stderr}`));
      }
    });
  });
}

function npmCommand() {
  return process.platform === "win32" ? "npm.cmd" : "npm";
}

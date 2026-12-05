import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const engine = process.env.CONTAINER_ENGINE || "docker";
const args = ["run", "--rm"];

if (process.platform !== "win32" && process.getuid && process.getgid) {
  args.push("--user", `${process.getuid()}:${process.getgid()}`);
}

args.push(
  "-e",
  "HOME=/tmp/agentport-home",
  "-v",
  `${root}:/work`,
  "-w",
  "/work",
  "node:22-bookworm",
  "node",
  "scripts/public-beta-ci.mjs"
);

const result = spawnSync(engine, args, { cwd: root, env: process.env, stdio: "inherit" });
if (result.error?.code === "ENOENT") {
  throw new Error(
    `Container engine not found: ${engine}. Install Docker or set CONTAINER_ENGINE to a compatible command.`
  );
}
if (result.error) {
  throw result.error;
}
process.exit(result.status ?? 1);

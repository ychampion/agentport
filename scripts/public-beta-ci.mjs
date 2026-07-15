import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nodeMajor = Number(process.versions.node.split(".")[0]);

if (nodeMajor !== 22) {
  throw new Error(`Public beta gate requires Node 22; found ${process.version}.`);
}

run(npmCommand(), ["ci"]);
run(npmCommand(), ["run", "release:check"]);
run("git", ["-c", `safe.directory=${root}`, "diff", "--check"]);

console.log("AgentPort public beta gate passed.");

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    env: process.env,
    stdio: "inherit",
    shell: false
  });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function npmCommand() {
  return process.platform === "win32" ? "npm.cmd" : "npm";
}

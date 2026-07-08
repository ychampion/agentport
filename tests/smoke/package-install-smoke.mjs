import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const root = process.cwd();
const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "agentport-package-smoke-"));

try {
  const packDir = path.join(workDir, "pack");
  const projectDir = path.join(workDir, "project");
  await fs.mkdir(packDir, { recursive: true });
  await fs.mkdir(projectDir, { recursive: true });

  const pack = await run("npm", ["pack", "--json", "--pack-destination", packDir], root);
  const [{ filename }] = parsePackOutput(pack.stdout);
  const tarball = path.join(packDir, filename);

  await fs.writeFile(
    path.join(projectDir, "package.json"),
    `${JSON.stringify({ name: "agentport-package-smoke", private: true }, null, 2)}\n`,
    "utf8"
  );
  await run("npm", ["install", tarball, "--no-audit", "--no-fund"], projectDir);

  const agentport = path.join(projectDir, "node_modules", ".bin", "agentport");
  await run(agentport, ["init"], projectDir);
  await run(agentport, ["validate"], projectDir);
  await run(agentport, ["doctor"], projectDir);
  const runResult = await run(
    agentport,
    ["run", "example_echo", "--json", '{"message":"package-smoke"}'],
    projectDir
  );
  if (!runResult.stdout.includes("package-smoke")) {
    throw new Error("Installed package run smoke did not echo expected output");
  }
  await run(agentport, ["install", "claude-code"], projectDir);
  await run(agentport, ["install", "codex"], projectDir);
  await fs.access(path.join(projectDir, ".mcp.json"));
  await fs.access(path.join(projectDir, ".codex", "config.toml"));
  await smokeInstalledMcp(agentport, projectDir);

  console.log("Package install smoke passed");
} finally {
  if (process.env.AGENTPORT_KEEP_SMOKE_TMP !== "1") {
    await fs.rm(workDir, { recursive: true, force: true });
  } else {
    console.log(`Kept package smoke temp dir: ${workDir}`);
  }
}

async function smokeInstalledMcp(agentport, cwd) {
  const child = spawn(agentport, ["serve", "--stdio"], {
    cwd,
    env: process.env
  });
  const responses = [];
  let stderr = "";
  child.stdout.on("data", (chunk) => {
    responses.push(...String(chunk).trim().split("\n").filter(Boolean));
  });
  child.stderr.on("data", (chunk) => {
    stderr += String(chunk);
  });
  child.stdin.write(
    `${JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "package-smoke", version: "0" }
      }
    })}\n`
  );
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" })}\n`);
  child.stdin.write(
    `${JSON.stringify({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "example_echo", arguments: { message: "mcp-package-smoke" } }
    })}\n`
  );
  child.stdin.end();

  const code = await new Promise((resolve) => child.on("close", resolve));
  if (code !== 0) {
    throw new Error(`Installed package MCP server exited with ${code}: ${stderr}`);
  }
  const parsed = responses.map((line) => JSON.parse(line));
  if (
    !parsed
      .find((message) => message.id === 2)
      ?.result?.tools?.some((tool) => tool.name === "example_echo")
  ) {
    throw new Error("Installed package MCP tools/list did not include example_echo");
  }
  if (
    !parsed
      .find((message) => message.id === 3)
      ?.result?.content?.[0]?.text?.includes("mcp-package-smoke")
  ) {
    throw new Error("Installed package MCP tools/call failed");
  }
}

function parsePackOutput(output) {
  const start = output.indexOf("[");
  const end = output.lastIndexOf("]");
  if (start === -1 || end === -1 || end < start) {
    throw new Error(`Could not parse npm pack JSON output:\n${output}`);
  }
  return JSON.parse(output.slice(start, end + 1));
}

function run(command, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: process.env,
      shell: false
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        reject(
          new Error(
            `${command} ${args.join(" ")} failed with ${code}\nstdout:\n${stdout}\nstderr:\n${stderr}`
          )
        );
      }
    });
  });
}

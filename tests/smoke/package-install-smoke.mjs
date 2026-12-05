import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { gunzip } from "node:zlib";
import { promisify } from "node:util";

const gunzipAsync = promisify(gunzip);
const root = process.cwd();
const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "agentport package smoke "));

try {
  const packDir = path.join(workDir, "packed artifact");
  const projectDir = path.join(workDir, "installed project with spaces");
  await fs.mkdir(packDir, { recursive: true });
  await fs.mkdir(projectDir, { recursive: true });

  const tarball = await resolveTarball(packDir);
  const packageDetails = await inspectTarball(tarball);

  await fs.writeFile(
    path.join(projectDir, "package.json"),
    `${JSON.stringify({ name: "agentport-package-smoke", private: true }, null, 2)}\n`,
    "utf8"
  );
  await run(
    npmCommand(),
    ["install", tarball, "--ignore-scripts", "--no-audit", "--no-fund", "--no-package-lock"],
    projectDir
  );

  const installedPackage = path.join(projectDir, "node_modules", "@ychampion", "agentport");
  const agentport = path.join(
    projectDir,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "agentport.cmd" : "agentport"
  );
  await fs.access(agentport);

  const installedCli = path.join(installedPackage, "dist", "cli.js");
  const installedCliContent = await fs.readFile(installedCli, "utf8");
  assert.match(installedCliContent, /^#!\/usr\/bin\/env node\r?\n/, "installed CLI shebang");
  if (process.platform !== "win32") {
    const mode = (await fs.stat(installedCli)).mode & 0o777;
    assert.notEqual(mode & 0o100, 0, "installed dist/cli.js is owner-executable");
    assert.equal(mode & 0o022, 0, "installed dist/cli.js is not group/world writable");
  }

  const cli = (args, options = {}) =>
    run(agentport, args, projectDir, {
      shell: process.platform === "win32",
      ...options
    });

  assert.equal((await cli(["--version"])).stdout.trim(), packageDetails.version);
  assert.match((await cli(["--help"])).stdout, /Usage: agentport/);
  for (const command of [
    "init",
    "add",
    "validate",
    "run",
    "test",
    "audit",
    "doctor",
    "docs",
    "schema",
    "catalog",
    "install",
    "serve"
  ]) {
    assert.match((await cli([command, "--help"])).stdout, /Usage: agentport/);
  }

  await cli(["init"]);
  const manifestPath = path.join(projectDir, ".agentport.yaml");
  const initialManifest = await fs.readFile(manifestPath, "utf8");
  assert.match((await cli(["init"])).stdout, /already exists/i);
  assert.equal(await fs.readFile(manifestPath, "utf8"), initialManifest);

  await cli([
    "add",
    "added_echo",
    "--command",
    "node",
    "--description",
    "Added package smoke tool",
    "--arg=-e",
    "--arg=console.log(process.argv[1])",
    "--arg={{message}}"
  ]);
  assert.match(await fs.readFile(manifestPath, "utf8"), /name: added_echo/);
  assert.match((await cli(["validate"])).stdout, /Validated 2 tools/);

  await cli(["init", "--force"]);
  assert.equal(await fs.readFile(manifestPath, "utf8"), initialManifest);
  assert.match((await cli(["validate"])).stdout, /Validated 1 tools/);
  const validateJson = parseJson((await cli(["validate", "--json"])).stdout, "validate");
  assert.equal(validateJson.ok, true);
  assert.deepEqual(validateJson.tools, ["example_echo"]);

  const runJson = parseJson(
    (await cli(["run", "example_echo", "--json", '{"message":"package-smoke"}'])).stdout,
    "run --json"
  );
  assert.equal(runJson.ok, true);
  assert.match(runJson.stdout, /package-smoke/);

  const inputFile = path.join(projectDir, "input data.json");
  await fs.writeFile(inputFile, '{"message":"input-file-smoke"}\n', "utf8");
  const inputFileRun = parseJson(
    (await cli(["run", "example_echo", "--input-file", inputFile])).stdout,
    "run --input-file"
  );
  assert.equal(inputFileRun.ok, true);
  assert.match(inputFileRun.stdout, /input-file-smoke/);

  assert.match((await cli(["test"])).stdout, /passed/i);
  const testJson = parseJson((await cli(["test", "--json"])).stdout, "test");
  assert.equal(testJson.ok, true);

  assert.match((await cli(["audit"])).stdout, /audit passed/i);
  assert.match((await cli(["audit", "--strict"])).stdout, /audit passed/i);
  const auditJson = parseJson((await cli(["audit", "--json"])).stdout, "audit");
  assert.ok(Array.isArray(auditJson));

  assert.match((await cli(["doctor"])).stdout, /doctor passed/i);
  const doctorJson = parseJson((await cli(["doctor", "--json"])).stdout, "doctor");
  assert.equal(doctorJson.ok, true);

  await cli(["docs"]);
  const docsPath = path.join(projectDir, "AGENTPORT.md");
  const firstDocs = await fs.readFile(docsPath, "utf8");
  await cli(["docs"]);
  assert.equal(await fs.readFile(docsPath, "utf8"), firstDocs, "generated docs stability");
  assert.match(firstDocs, /example_echo/);

  const schema = parseJson((await cli(["schema"])).stdout, "schema");
  const repeatedSchema = parseJson((await cli(["schema"])).stdout, "schema repeat");
  assert.deepEqual(repeatedSchema, schema, "generated schema stability");
  assert.deepEqual(schema, packageDetails.schema, "packaged schema matches CLI schema");

  const catalog = parseJson((await cli(["catalog"])).stdout, "catalog");
  const repeatedCatalog = parseJson((await cli(["catalog"])).stdout, "catalog repeat");
  assert.deepEqual(repeatedCatalog, catalog, "generated catalog stability");
  assert.equal(catalog.name, path.basename(projectDir));
  assert.ok(catalog.tools.some((tool) => tool.name === "example_echo"));

  const claudeDryRun = await cli(["install", "claude-code", "--dry-run"]);
  assert.match(claudeDryRun.stdout, /^# claude-code:/);
  const claudeConfig = parseJson(
    claudeDryRun.stdout.slice(claudeDryRun.stdout.indexOf("{")),
    "Claude Code dry-run config"
  );
  assert.equal(claudeConfig.mcpServers.agentport.type, "stdio");

  const codexDryRun = await cli(["install", "codex", "--dry-run"]);
  assert.match(codexDryRun.stdout, /^# codex:/);
  assert.match(codexDryRun.stdout, /\[mcp_servers\."agentport"\]/);

  const allDryRun = await cli(["install", "all", "--dry-run"]);
  assert.match(allDryRun.stdout, /^# claude-code:/);
  assert.match(allDryRun.stdout, /^# codex:/m);
  await assertMissing(path.join(projectDir, ".mcp.json"));
  await assertMissing(path.join(projectDir, ".codex", "config.toml"));

  await cli(["install", "all"]);
  const installedClaudeConfig = JSON.parse(
    await fs.readFile(path.join(projectDir, ".mcp.json"), "utf8")
  ).mcpServers.agentport;
  assert.equal(installedClaudeConfig.command, "node");
  assert.match(installedClaudeConfig.args[0], /^\$\{CLAUDE_PROJECT_DIR\}\//);
  await smokeMcpLaunch(
    {
      command: installedClaudeConfig.command,
      args: installedClaudeConfig.args.map((value) =>
        value.replaceAll("${CLAUDE_PROJECT_DIR}", projectDir)
      ),
      cwd: projectDir,
      env: {
        ...process.env,
        AGENTPORT_PROJECT_DIR: projectDir,
        CLAUDE_PROJECT_DIR: projectDir
      }
    },
    packageDetails.version
  );

  const installedCodexConfig = await fs.readFile(
    path.join(projectDir, ".codex", "config.toml"),
    "utf8"
  );
  const codexCommand = tomlStringValue(installedCodexConfig, "command");
  const codexArgs = tomlArrayValue(installedCodexConfig, "args");
  const codexCwd = tomlStringValue(installedCodexConfig, "cwd");
  assert.equal(codexCommand, "node");
  assert.equal(codexCwd, ".");
  assert.match(installedCodexConfig, /^required\s*=\s*true$/m);
  assert.doesNotMatch(installedCodexConfig, /default_tools_approval_mode/);
  assert.match(codexArgs[0], /^node_modules\/@ychampion\/agentport\/dist\/cli\.js$/);
  await smokeMcpLaunch(
    {
      command: codexCommand,
      args: codexArgs,
      cwd: path.resolve(projectDir, codexCwd),
      env: process.env
    },
    packageDetails.version
  );

  const missingTool = await cli(["run", "does_not_exist", "--json", "{}"], {
    expectedCode: 1
  });
  assert.match(missingTool.stderr, /does_not_exist/);
  assert.doesNotMatch(missingTool.stderr, /\n\s+at /, "user error should not expose a stack trace");

  await smokeMcpLaunch(
    {
      command: agentport,
      args: ["serve", "--stdio"],
      cwd: projectDir,
      env: process.env,
      shell: process.platform === "win32"
    },
    packageDetails.version
  );

  console.log(`Package install smoke passed: ${path.basename(tarball)}`);
} finally {
  if (process.env.AGENTPORT_KEEP_SMOKE_TMP !== "1") {
    await fs.rm(workDir, { recursive: true, force: true });
  } else {
    console.log(`Kept package smoke temp dir: ${workDir}`);
  }
}

async function resolveTarball(packDir) {
  if (process.env.AGENTPORT_PACKAGE_TARBALL) {
    const supplied = path.resolve(process.env.AGENTPORT_PACKAGE_TARBALL);
    const stat = await fs.stat(supplied);
    if (!stat.isFile() || !supplied.endsWith(".tgz")) {
      throw new Error("AGENTPORT_PACKAGE_TARBALL must point to an existing .tgz file");
    }
    return supplied;
  }

  const pack = await run(npmCommand(), ["pack", "--json", "--pack-destination", packDir], root);
  const metadata = parsePackOutput(pack.stdout);
  if (metadata.length !== 1 || typeof metadata[0]?.filename !== "string") {
    throw new Error(`Expected npm pack to produce one tarball, received ${metadata.length}`);
  }
  return path.join(packDir, metadata[0].filename);
}

async function inspectTarball(tarball) {
  const entries = await readTarEntries(tarball);
  const byName = new Map(entries.map((entry) => [entry.name, entry]));
  assert.equal(byName.size, entries.length, "tarball contains no duplicate paths");

  for (const entry of entries) {
    assert.ok(isAllowedTarEntry(entry), `unexpected tarball entry: ${entry.name}`);
    assert.ok(!entry.name.includes(".."), `tar traversal entry: ${entry.name}`);
    if (entry.type === "file") {
      const mode = entry.mode & 0o777;
      if (process.platform === "win32") {
        assert.ok([0o644, 0o666, 0o755].includes(mode), `${entry.name} has a regular file mode`);
      } else {
        assert.equal(mode & 0o022, 0, `${entry.name} is group/world writable`);
        assert.equal(
          mode,
          entry.name === "package/dist/cli.js" ? 0o755 : 0o644,
          `${entry.name} package mode`
        );
      }
      const text = entry.content.toString("utf8");
      assert.ok(!text.includes(root), `${entry.name} contains the checkout path`);
    }
  }

  const packageEntry = requiredEntry(byName, "package/package.json");
  assert.ok(requiredEntry(byName, "package/LICENSE").content.length > 0, "packaged license");
  assert.ok(requiredEntry(byName, "package/README.md").content.length > 0, "packaged README");
  const packageJson = JSON.parse(packageEntry.content.toString("utf8"));
  assert.equal(packageJson.name, "@ychampion/agentport");
  assert.equal(packageJson.private, false);
  assert.equal(packageJson.publishConfig?.access, "public");
  assert.equal(packageJson.bin?.agentport, "./dist/cli.js");
  for (const lifecycle of ["preinstall", "install", "postinstall"]) {
    assert.equal(packageJson.scripts?.[lifecycle], undefined, `no consumer ${lifecycle} script`);
  }

  const cliEntry = requiredEntry(byName, "package/dist/cli.js");
  assert.match(cliEntry.content.toString("utf8"), /^#!\/usr\/bin\/env node\r?\n/);
  const schemaEntry = requiredEntry(byName, "package/schemas/agentport-manifest.schema.json");

  return {
    version: packageJson.version,
    schema: JSON.parse(schemaEntry.content.toString("utf8"))
  };
}

function isAllowedTarEntry(entry) {
  if (entry.type === "directory") {
    return ["package/", "package/dist/", "package/schemas/"].includes(entry.name);
  }
  if (entry.type !== "file") {
    return false;
  }
  if (["package/LICENSE", "package/README.md", "package/package.json"].includes(entry.name)) {
    return true;
  }
  if (entry.name === "package/schemas/agentport-manifest.schema.json") {
    return true;
  }
  return /^package\/dist\/[A-Za-z0-9._/-]+(?:\.js|\.js\.map|\.d\.ts)$/.test(entry.name);
}

async function readTarEntries(tarball) {
  const archive = await gunzipAsync(await fs.readFile(tarball));
  const entries = [];
  let offset = 0;

  while (offset + 512 <= archive.length) {
    const header = archive.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) {
      break;
    }
    verifyTarChecksum(header);
    const name = tarString(header, 0, 100);
    const prefix = tarString(header, 345, 155);
    const fullName = prefix ? `${prefix}/${name}` : name;
    const size = tarOctal(header, 124, 12);
    const mode = tarOctal(header, 100, 8);
    const typeFlag = String.fromCharCode(header[156] ?? 0);
    const contentStart = offset + 512;
    const contentEnd = contentStart + size;
    if (contentEnd > archive.length) {
      throw new Error(`Truncated tar entry: ${fullName}`);
    }
    entries.push({
      name: fullName,
      mode,
      type:
        typeFlag === "5" ? "directory" : typeFlag === "0" || typeFlag === "\0" ? "file" : typeFlag,
      content: archive.subarray(contentStart, contentEnd)
    });
    offset = contentStart + Math.ceil(size / 512) * 512;
  }

  return entries;
}

function verifyTarChecksum(header) {
  const expected = tarOctal(header, 148, 8);
  let actual = 0;
  for (let index = 0; index < header.length; index += 1) {
    actual += index >= 148 && index < 156 ? 0x20 : header[index];
  }
  if (actual !== expected) {
    throw new Error(`Invalid tar header checksum: expected ${expected}, received ${actual}`);
  }
}

function tarString(buffer, start, length) {
  const field = buffer.subarray(start, start + length);
  const nul = field.indexOf(0);
  return field.subarray(0, nul === -1 ? field.length : nul).toString("utf8");
}

function tarOctal(buffer, start, length) {
  const value = tarString(buffer, start, length).trim().replace(/^0+/, "") || "0";
  const parsed = Number.parseInt(value, 8);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Invalid tar octal field: ${value}`);
  }
  return parsed;
}

function requiredEntry(entries, name) {
  const entry = entries.get(name);
  if (!entry || entry.type !== "file") {
    throw new Error(`Required package entry is missing: ${name}`);
  }
  return entry;
}

async function smokeMcpLaunch(launch, packageVersion) {
  const child = spawn(launch.command, launch.args, {
    cwd: launch.cwd,
    env: launch.env,
    shell: launch.shell ?? false
  });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => {
    stdout += chunk;
  });
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });

  writeMessage({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-11-25",
      capabilities: {},
      clientInfo: { name: "package-smoke", version: "0" }
    }
  });
  writeMessage({ jsonrpc: "2.0", method: "notifications/initialized" });
  writeMessage({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  writeMessage({
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: { name: "example_echo", arguments: { message: "mcp-package-smoke" } }
  });
  writeMessage({ jsonrpc: "2.0", id: 4, method: "resources/list" });
  writeMessage({
    jsonrpc: "2.0",
    id: 5,
    method: "resources/read",
    params: { uri: "agentport://catalog" }
  });
  writeMessage({ jsonrpc: "2.0", id: 6, method: "prompts/list" });
  writeMessage({
    jsonrpc: "2.0",
    id: 7,
    method: "prompts/get",
    params: { name: "use_agentport_tools" }
  });
  child.stdin.end();

  const code = await waitForExit(child, 15_000);
  assert.equal(code, 0, `installed package MCP exited with ${code}: ${stderr}`);
  const lines = stdout.split(/\r?\n/).filter(Boolean);
  const responses = lines.map((line) => parseJson(line, "MCP stdout line"));
  assert.equal(responses.length, 7, "MCP stdout contains only one response per request");
  for (const response of responses) {
    assert.equal(response.jsonrpc, "2.0");
    assert.ok(response.id !== undefined, "MCP stdout does not contain notifications or logs");
  }

  const initialize = responseById(responses, 1);
  assert.equal(initialize.result?.protocolVersion, "2025-11-25");
  assert.equal(initialize.result?.serverInfo?.version, packageVersion);
  assert.ok(responseById(responses, 2).result?.tools?.some((tool) => tool.name === "example_echo"));
  assert.match(responseById(responses, 3).result?.content?.[0]?.text ?? "", /mcp-package-smoke/);
  assert.ok(
    responseById(responses, 4).result?.resources?.some(
      (resource) => resource.uri === "agentport://catalog"
    )
  );
  assert.match(responseById(responses, 5).result?.contents?.[0]?.text ?? "", /example_echo/);
  assert.ok(
    responseById(responses, 6).result?.prompts?.some(
      (prompt) => prompt.name === "use_agentport_tools"
    )
  );
  assert.ok(responseById(responses, 7).result?.messages?.length > 0);

  function writeMessage(message) {
    child.stdin.write(`${JSON.stringify(message)}\n`);
  }
}

function tomlStringValue(content, key) {
  const match = content.match(new RegExp(`^${key}\\s*=\\s*("[^"\\n]*")`, "m"));
  if (!match) {
    throw new Error(`Missing Codex config string: ${key}`);
  }
  return JSON.parse(match[1]);
}

function tomlArrayValue(content, key) {
  const match = content.match(new RegExp(`^${key}\\s*=\\s*(\\[[^\\n]+\\])`, "m"));
  if (!match) {
    throw new Error(`Missing Codex config array: ${key}`);
  }
  return JSON.parse(match[1]);
}

function responseById(responses, id) {
  const response = responses.find((message) => message.id === id);
  if (!response) {
    throw new Error(`Missing MCP response ${id}`);
  }
  if (response.error) {
    throw new Error(`MCP response ${id} failed: ${JSON.stringify(response.error)}`);
  }
  return response;
}

function waitForExit(child, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Process did not exit within ${timeoutMs}ms`));
    }, timeoutMs);
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve(code);
    });
  });
}

function parsePackOutput(output) {
  const start = output.indexOf("[");
  const end = output.lastIndexOf("]");
  if (start === -1 || end < start) {
    throw new Error(`Could not parse npm pack JSON output:\n${output}`);
  }
  return JSON.parse(output.slice(start, end + 1));
}

function parseJson(output, label) {
  try {
    return JSON.parse(output.trim());
  } catch (error) {
    throw new Error(`${label} did not emit parseable JSON:\n${output}`, { cause: error });
  }
}

async function assertMissing(target) {
  try {
    await fs.access(target);
    assert.fail(`Dry-run unexpectedly wrote ${target}`);
  } catch (error) {
    if (error?.code !== "ENOENT") {
      throw error;
    }
  }
}

function run(command, args, cwd, options = {}) {
  const expectedCode = options.expectedCode ?? 0;
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: process.env,
      shell: options.shell ?? false
    });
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
      if (code === expectedCode) {
        resolve({ stdout, stderr, code });
      } else {
        reject(
          new Error(
            `${command} ${args.join(" ")} exited ${code}, expected ${expectedCode}\nstdout:\n${stdout}\nstderr:\n${stderr}`
          )
        );
      }
    });
  });
}

function npmCommand() {
  return process.platform === "win32" ? "npm.cmd" : "npm";
}

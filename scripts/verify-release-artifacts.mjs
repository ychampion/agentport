import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const releaseDir = path.resolve(root, process.argv[2] ?? "release");
const metadata = JSON.parse(await fs.readFile(path.join(releaseDir, "npm-pack.json"), "utf8"));
const packageJson = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8"));

if (!Array.isArray(metadata) || metadata.length !== 1 || !metadata[0]?.filename) {
  throw new Error("npm-pack.json must describe exactly one tarball");
}
const entry = metadata[0];
if (entry.name !== packageJson.name || entry.version !== packageJson.version) {
  throw new Error(
    `Packed identity ${entry.name}@${entry.version} does not match ${packageJson.name}@${packageJson.version}`
  );
}
if (!/^[A-Za-z0-9._-]+\.tgz$/.test(entry.filename)) {
  throw new Error(`Unsafe tarball filename: ${entry.filename}`);
}

const expectedFiles = [entry.filename, "SHASUMS256.txt", "npm-pack.json"].sort();
const actualFiles = (await fs.readdir(releaseDir)).sort();
if (JSON.stringify(actualFiles) !== JSON.stringify(expectedFiles)) {
  throw new Error(
    `Unexpected release files: expected ${expectedFiles.join(", ")}; received ${actualFiles.join(", ")}`
  );
}

const checksum = await fs.readFile(path.join(releaseDir, "SHASUMS256.txt"), "utf8");
const match = checksum.match(/^([a-f0-9]{64})  ([^\r\n]+)\r?\n$/);
if (!match || match[2] !== entry.filename) {
  throw new Error("SHASUMS256.txt must contain exactly the packed tarball checksum");
}

const tarball = await fs.readFile(path.join(releaseDir, entry.filename));
const actualDigest = crypto.createHash("sha256").update(tarball).digest("hex");
if (actualDigest !== match[1]) {
  throw new Error(`Checksum mismatch for ${entry.filename}`);
}
if (tarball.length !== entry.size) {
  throw new Error(`Size mismatch for ${entry.filename}`);
}
const shasum = crypto.createHash("sha1").update(tarball).digest("hex");
if (shasum !== entry.shasum) {
  throw new Error(`npm shasum mismatch for ${entry.filename}`);
}
const integrity = `sha512-${crypto.createHash("sha512").update(tarball).digest("base64")}`;
if (integrity !== entry.integrity) {
  throw new Error(`npm integrity mismatch for ${entry.filename}`);
}

console.log(`Verified ${entry.filename} (${actualDigest})`);

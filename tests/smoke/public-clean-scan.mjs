import { spawnSync } from "node:child_process";
import fs from "node:fs";

const files = spawnSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
  encoding: "utf8"
})
  .stdout.split("\n")
  .filter(Boolean)
  .filter((file) => !file.startsWith("tests/"));

const patterns = [
  { name: "OpenAI-style key", regex: /sk-[A-Za-z0-9]{20,}/ },
  { name: "GitHub token", regex: /gh[pousr]_[A-Za-z0-9_]{20,}/ },
  { name: "Slack token", regex: /xox[baprs]-[A-Za-z0-9-]{10,}/ },
  { name: "AWS access key", regex: /AKIA[0-9A-Z]{16}/ },
  { name: "private key", regex: /BEGIN (RSA|OPENSSH|EC|DSA) PRIVATE KEY/ },
  {
    name: "named secret assignment",
    regex: /\b(password|secret|token|api[_-]?key)\s*=\s*["']?[^"'\s]+/i
  },
  {
    name: "common secret env assignment",
    regex: /\b(OPENAI_API_KEY|ANTHROPIC_API_KEY|GITHUB_TOKEN)\b\s*=/
  },
  { name: "local root path", regex: /\/root\// },
  { name: "local home path", regex: /\/home\// },
  { name: "Windows user path", regex: /C:\\Users\\/ }
];

const failures = [];
for (const file of files) {
  let content;
  try {
    content = fs.readFileSync(file, "utf8");
  } catch {
    continue;
  }
  for (const pattern of patterns) {
    if (pattern.regex.test(content)) {
      failures.push(`${file}: matched ${pattern.name}`);
    }
  }
}

if (failures.length > 0) {
  console.error("Public-clean scan failed:");
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log("Public-clean scan passed");

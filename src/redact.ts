import type { SecretRedaction } from "./types.js";
import { AgentPortError } from "./errors.js";

const defaultSecretNamePattern = /(token|secret|password|passwd|apikey|api_key|credential)/i;

export function createRedactor(
  policy: SecretRedaction | undefined,
  env: NodeJS.ProcessEnv = process.env
): (value: string) => string {
  const replacement = policy?.replacement ?? "[REDACTED]";
  validateRedactionPolicy(policy);
  const literals: string[] = [];
  for (const [key, value] of Object.entries(env)) {
    if (!value || value.length < 3) {
      continue;
    }
    if (policy?.env?.includes(key) || defaultSecretNamePattern.test(key)) {
      literals.push(value);
    }
  }
  literals.sort((a, b) => Buffer.byteLength(b) - Buffer.byteLength(a));

  const regexes = (policy?.patterns ?? []).map((pattern) => new RegExp(pattern, "g"));

  return (input: string): string => {
    let output = input;
    for (const literal of literals) {
      output = output.split(literal).join(replacement);
    }
    for (const regex of regexes) {
      output = output.replace(regex, () => replacement);
    }
    return output;
  };
}

export function validateRedactionPolicy(policy: SecretRedaction | undefined): void {
  if (!policy) {
    return;
  }
  if ((policy.replacement ?? "").length > 128) {
    throw new AgentPortError(
      "REDACTION_REPLACEMENT_INVALID",
      "Secret redaction replacement must be at most 128 characters"
    );
  }
  for (const [index, pattern] of (policy.patterns ?? []).entries()) {
    if (pattern.length === 0 || pattern.length > 256) {
      throw new AgentPortError(
        "REDACTION_PATTERN_INVALID",
        `Secret redaction pattern ${index + 1} must contain 1-256 characters`
      );
    }
    if (hasUnsafeRegexConstruct(pattern)) {
      throw new AgentPortError(
        "REDACTION_PATTERN_UNSAFE",
        `Secret redaction pattern ${index + 1} uses a construct disabled for predictable runtime`
      );
    }
    try {
      new RegExp(pattern, "g");
    } catch {
      throw new AgentPortError(
        "REDACTION_PATTERN_INVALID",
        `Secret redaction pattern ${index + 1} is not a valid regular expression`
      );
    }
  }
}

function hasUnsafeRegexConstruct(pattern: string): boolean {
  // Backreferences, lookarounds, and nested quantified groups are unnecessary for
  // token redaction and are common sources of input-dependent catastrophic work.
  if (/\\[1-9]/.test(pattern) || /\(\?(?:[=!]|<[=!])/.test(pattern)) {
    return true;
  }
  return /\((?:[^()\\]|\\.)*[+*}](?:[^()\\]|\\.)*\)\s*(?:[+*]|\{)/.test(pattern);
}

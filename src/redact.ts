import type { SecretRedaction } from "./types.js";

const defaultSecretNamePattern = /(token|secret|password|passwd|apikey|api_key|credential)/i;

export function createRedactor(
  policy: SecretRedaction | undefined,
  env: NodeJS.ProcessEnv = process.env
): (value: string) => string {
  const replacement = policy?.replacement ?? "[REDACTED]";
  const literals: string[] = [];
  for (const [key, value] of Object.entries(env)) {
    if (!value || value.length < 3) {
      continue;
    }
    if (policy?.env?.includes(key) || defaultSecretNamePattern.test(key)) {
      literals.push(value);
    }
  }

  const regexes = (policy?.patterns ?? []).map((pattern) => new RegExp(pattern, "g"));

  return (input: string): string => {
    let output = input;
    for (const literal of literals) {
      output = output.split(literal).join(replacement);
    }
    for (const regex of regexes) {
      output = output.replace(regex, replacement);
    }
    return output;
  };
}

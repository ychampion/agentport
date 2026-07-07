import { AgentPortError } from "./errors.js";

const placeholderPattern = /^\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}$/;
const embeddedPattern = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

export function getByPath(input: Record<string, unknown>, keyPath: string): unknown {
  const parts = keyPath.replace(/^input\./, "").split(".");
  let current: unknown = input;
  for (const part of parts) {
    if (current === null || typeof current !== "object" || !(part in current)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

export function renderArgv(argvTemplate: string[], input: Record<string, unknown>): string[] {
  const rendered: string[] = [];
  for (const segment of argvTemplate) {
    const exact = placeholderPattern.exec(segment);
    if (exact) {
      const value = getByPath(input, exact[1] ?? "");
      if (value === undefined || value === null || value === false) {
        continue;
      }
      if (Array.isArray(value)) {
        for (const item of value) {
          rendered.push(valueToArg(item, segment));
        }
      } else if (value === true) {
        rendered.push("true");
      } else {
        rendered.push(valueToArg(value, segment));
      }
      continue;
    }

    const replaced = segment.replaceAll(embeddedPattern, (_match, key: string) => {
      const value = getByPath(input, key);
      if (value === undefined || value === null) {
        return "";
      }
      if (typeof value === "object") {
        throw new AgentPortError(
          "TEMPLATE_OBJECT",
          `Cannot embed non-scalar template value ${key} inside an argv segment`
        );
      }
      return valueToArg(value, segment);
    });
    rendered.push(replaced);
  }
  return rendered;
}

export function renderTemplateString(template: string, input: Record<string, unknown>): string {
  return template.replaceAll(embeddedPattern, (_match, key: string) => {
    const value = getByPath(input, key);
    if (value === undefined || value === null) {
      return "";
    }
    return valueToArg(value, template);
  });
}

function valueToArg(value: unknown, source: string): string {
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    return String(value);
  }
  throw new AgentPortError(
    "TEMPLATE_VALUE",
    `Template segment ${source} resolved to a non-scalar value`
  );
}

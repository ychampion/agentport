import { AgentPortError } from "./errors.js";

const placeholderPattern = /^\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}$/;
const embeddedPattern = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

export interface RenderArgvOptions {
  allowLeadingHyphenFields?: ReadonlySet<string>;
}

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

export function renderArgv(
  argvTemplate: string[],
  input: Record<string, unknown>,
  options: RenderArgvOptions = {}
): string[] {
  const rendered: string[] = [];
  let afterEndOfOptions = false;
  for (const segment of argvTemplate) {
    if (segment === "--") {
      rendered.push(segment);
      afterEndOfOptions = true;
      continue;
    }
    const exact = placeholderPattern.exec(segment);
    if (exact) {
      const field = normalizeInputPath(exact[1] ?? "");
      const value = getByPath(input, field);
      if (value === undefined || value === null || value === false) {
        continue;
      }
      if (Array.isArray(value)) {
        for (const item of value) {
          rendered.push(
            exactValueToArg(
              item,
              segment,
              field,
              afterEndOfOptions,
              options.allowLeadingHyphenFields
            )
          );
        }
      } else if (value === true) {
        rendered.push("true");
      } else {
        rendered.push(
          exactValueToArg(
            value,
            segment,
            field,
            afterEndOfOptions,
            options.allowLeadingHyphenFields
          )
        );
      }
      continue;
    }

    const embeddedFields = [...segment.matchAll(embeddedPattern)].map((match) =>
      normalizeInputPath(match[1] ?? "")
    );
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
    if (
      replaced.startsWith("-") &&
      !segment.startsWith("-") &&
      !afterEndOfOptions &&
      embeddedFields.some((field) => !options.allowLeadingHyphenFields?.has(field))
    ) {
      throw new AgentPortError(
        "TEMPLATE_OPTION_INJECTION",
        `An input-derived argv segment begins with '-' before a fixed -- delimiter; review the wrapper or explicitly authorize every contributing field`
      );
    }
    rendered.push(replaced);
  }
  return rendered;
}

export function leadingHyphenAllowedFields(schema: unknown): Set<string> {
  const fields = new Set<string>();
  collectAllowedFields(schema, "", fields);
  return fields;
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

function exactValueToArg(
  value: unknown,
  source: string,
  field: string,
  afterEndOfOptions: boolean,
  allowedFields: ReadonlySet<string> | undefined
): string {
  const rendered = valueToArg(value, source);
  if (rendered.startsWith("-") && !afterEndOfOptions && !allowedFields?.has(field)) {
    throw new AgentPortError(
      "TEMPLATE_OPTION_INJECTION",
      `Input ${field} begins with '-' before a fixed -- delimiter; review the wrapper or explicitly authorize this field`
    );
  }
  return rendered;
}

function normalizeInputPath(value: string): string {
  return value.replace(/^input\./, "");
}

function collectAllowedFields(schema: unknown, prefix: string, fields: Set<string>): void {
  if (schema === null || typeof schema !== "object") {
    return;
  }
  const current = schema as {
    properties?: Record<string, unknown>;
    items?: unknown;
    "x-agentport-allow-leading-hyphen"?: boolean;
  };
  if (prefix && current["x-agentport-allow-leading-hyphen"] === true) {
    fields.add(prefix);
  }
  for (const [key, value] of Object.entries(current.properties ?? {})) {
    collectAllowedFields(value, prefix ? `${prefix}.${key}` : key, fields);
  }
  if (current.items !== undefined) {
    collectAllowedFields(current.items, prefix, fields);
  }
}

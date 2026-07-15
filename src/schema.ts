export const manifestSchema = {
  type: "object",
  additionalProperties: false,
  required: ["version", "name", "tools"],
  properties: {
    version: { type: "number", const: 1 },
    name: { type: "string", minLength: 1 },
    description: { type: "string", nullable: true },
    defaults: {
      type: "object",
      nullable: true,
      additionalProperties: false,
      required: [],
      properties: {
        risk: { type: "string", enum: ["read", "write", "network", "destructive"], nullable: true },
        cwdPolicy: {
          type: "object",
          nullable: true,
          additionalProperties: false,
          required: ["mode"],
          properties: {
            mode: { type: "string", enum: ["manifest", "workspace", "fixed", "input"] },
            path: { type: "string", nullable: true },
            field: { type: "string", nullable: true },
            jail: { type: "boolean", nullable: true },
            jailRoot: { type: "string", nullable: true }
          }
        },
        envAllowlist: { type: "array", items: { type: "string" }, nullable: true },
        timeoutMs: { type: "number", minimum: 1, nullable: true },
        maxOutputBytes: { type: "number", minimum: 1, nullable: true },
        secretRedaction: {
          type: "object",
          nullable: true,
          additionalProperties: false,
          required: [],
          properties: {
            env: { type: "array", items: { type: "string" }, nullable: true },
            patterns: { type: "array", items: { type: "string" }, nullable: true },
            replacement: { type: "string", nullable: true }
          }
        }
      }
    },
    testDefaults: {
      type: "object",
      nullable: true,
      additionalProperties: false,
      required: [],
      properties: {
        prependPath: { type: "string", nullable: true }
      }
    },
    tools: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "name",
          "description",
          "command",
          "argv",
          "inputSchema",
          "risk",
          "cwdPolicy",
          "envAllowlist",
          "timeoutMs",
          "maxOutputBytes",
          "tests"
        ],
        properties: {
          name: { type: "string", pattern: "^[a-zA-Z0-9_-]+$" },
          title: { type: "string", nullable: true },
          description: { type: "string", minLength: 1 },
          command: { type: "string", minLength: 1 },
          commandCandidates: { type: "array", items: { type: "string" }, nullable: true },
          argv: { type: "array", items: { type: "string" } },
          stdin: { type: "string", nullable: true },
          inputSchema: { type: "object", additionalProperties: true },
          defaults: { type: "object", additionalProperties: true, nullable: true },
          risk: { type: "string", enum: ["read", "write", "network", "destructive"] },
          cwdPolicy: {
            type: "object",
            additionalProperties: false,
            required: ["mode"],
            properties: {
              mode: { type: "string", enum: ["manifest", "workspace", "fixed", "input"] },
              path: { type: "string", nullable: true },
              field: { type: "string", nullable: true },
              jail: { type: "boolean", nullable: true },
              jailRoot: { type: "string", nullable: true }
            }
          },
          envAllowlist: { type: "array", items: { type: "string" } },
          timeoutMs: { type: "number", minimum: 1 },
          maxOutputBytes: { type: "number", minimum: 1 },
          successExitCodes: {
            type: "array",
            minItems: 1,
            uniqueItems: true,
            items: { type: "number", minimum: 0, maximum: 255 },
            nullable: true
          },
          secretRedaction: {
            type: "object",
            nullable: true,
            additionalProperties: false,
            required: [],
            properties: {
              env: { type: "array", items: { type: "string" }, nullable: true },
              patterns: { type: "array", items: { type: "string" }, nullable: true },
              replacement: { type: "string", nullable: true }
            }
          },
          pathInputs: { type: "array", items: { type: "string" }, nullable: true },
          shell: { type: "boolean", const: false, nullable: true },
          tests: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["name"],
              properties: {
                name: { type: "string", minLength: 1 },
                input: { type: "object", additionalProperties: true, nullable: true },
                env: { type: "object", additionalProperties: { type: "string" }, nullable: true },
                expect: {
                  type: "object",
                  additionalProperties: false,
                  nullable: true,
                  required: [],
                  properties: {
                    exitCode: { type: "number", nullable: true },
                    stdoutContains: { type: "array", items: { type: "string" }, nullable: true },
                    stderrContains: { type: "array", items: { type: "string" }, nullable: true },
                    stdoutNotContains: { type: "array", items: { type: "string" }, nullable: true },
                    stderrNotContains: { type: "array", items: { type: "string" }, nullable: true }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
} as const;

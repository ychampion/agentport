import readline from "node:readline";
import { buildCatalog } from "./catalog.js";
import { renderDocs } from "./docs.js";
import { executeTool } from "./executor.js";
import { getTool } from "./manifest.js";
import type { LoadedManifest } from "./types.js";

const protocolVersion = "2025-06-18";

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number;
  method: string;
  params?: Record<string, unknown>;
}

export async function serveMcpStdio(loaded: LoadedManifest): Promise<void> {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line.trim()) {
      continue;
    }
    let message: JsonRpcRequest;
    try {
      message = JSON.parse(line) as JsonRpcRequest;
    } catch {
      writeError(undefined, -32700, "Parse error");
      continue;
    }

    if (message.id === undefined) {
      continue;
    }

    try {
      if (message.method === "initialize") {
        writeResult(message.id, {
          protocolVersion,
          capabilities: { tools: {}, resources: {}, prompts: {} },
          serverInfo: {
            name: "agentport",
            title: "AgentPort",
            version: "0.1.0"
          },
          instructions:
            "Use tools/list to discover manifest-backed CLI wrappers, tools/call to execute them, resources/read for manifest/catalog/docs, and prompts/get for safe wrapper guidance. Tool results include ok, exitCode, stdout, stderr, timeout, truncation, and duration."
        });
      } else if (message.method === "tools/list") {
        writeResult(message.id, {
          tools: loaded.manifest.tools
            .map((tool) => ({
              name: tool.name,
              title: tool.title ?? tool.name,
              description: tool.description,
              inputSchema: tool.inputSchema
            }))
            .sort((a, b) => a.name.localeCompare(b.name))
        });
      } else if (message.method === "tools/call") {
        const params = message.params ?? {};
        const name = params.name;
        const args = params.arguments;
        if (typeof name !== "string") {
          writeError(message.id, -32602, "tools/call requires params.name");
          continue;
        }
        const tool = getTool(loaded.manifest, name);
        const result = await executeTool(loaded, tool, {
          input: args && typeof args === "object" ? (args as Record<string, unknown>) : {}
        });
        writeResult(message.id, {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2)
            }
          ],
          isError: !result.ok
        });
      } else if (message.method === "resources/list") {
        writeResult(message.id, {
          resources: [
            {
              uri: "agentport://manifest",
              name: "manifest",
              title: "AgentPort manifest",
              description: "The loaded .agentport.yaml manifest as JSON.",
              mimeType: "application/json"
            },
            {
              uri: "agentport://catalog",
              name: "catalog",
              title: "AgentPort tool catalog",
              description: "Machine-readable tool, safety, and MCP metadata.",
              mimeType: "application/json"
            },
            {
              uri: "agentport://docs",
              name: "docs",
              title: "AgentPort generated docs",
              description: "Generated markdown documentation for the loaded manifest.",
              mimeType: "text/markdown"
            }
          ]
        });
      } else if (message.method === "resources/read") {
        const uri = message.params?.uri;
        if (typeof uri !== "string") {
          writeError(message.id, -32602, "resources/read requires params.uri");
          continue;
        }
        const resource = readResource(loaded, uri);
        if (!resource) {
          writeError(message.id, -32602, `Unknown resource URI: ${uri}`);
          continue;
        }
        writeResult(message.id, { contents: [resource] });
      } else if (message.method === "prompts/list") {
        writeResult(message.id, {
          prompts: [
            {
              name: "use_agentport_tools",
              title: "Use AgentPort Tools",
              description: "Guidance for choosing and calling AgentPort-wrapped CLI tools safely."
            },
            {
              name: "review_agentport_manifest",
              title: "Review AgentPort Manifest",
              description: "Checklist for reviewing a manifest before exposing tools to agents."
            }
          ]
        });
      } else if (message.method === "prompts/get") {
        const name = message.params?.name;
        if (typeof name !== "string") {
          writeError(message.id, -32602, "prompts/get requires params.name");
          continue;
        }
        const prompt = getPrompt(name);
        if (!prompt) {
          writeError(message.id, -32602, `Unknown prompt: ${name}`);
          continue;
        }
        writeResult(message.id, prompt);
      } else {
        writeError(message.id, -32601, `Method not found: ${message.method}`);
      }
    } catch (error) {
      writeError(message.id, -32000, error instanceof Error ? error.message : String(error));
    }
  }
}

function readResource(
  loaded: LoadedManifest,
  uri: string
): { uri: string; mimeType: string; text: string } | undefined {
  if (uri === "agentport://manifest") {
    return {
      uri,
      mimeType: "application/json",
      text: JSON.stringify(loaded.manifest, null, 2)
    };
  }
  if (uri === "agentport://catalog") {
    return {
      uri,
      mimeType: "application/json",
      text: JSON.stringify(buildCatalog(loaded), null, 2)
    };
  }
  if (uri === "agentport://docs") {
    return {
      uri,
      mimeType: "text/markdown",
      text: renderDocs(loaded)
    };
  }
  return undefined;
}

function getPrompt(name: string):
  | {
      description: string;
      messages: Array<{ role: "user"; content: { type: "text"; text: string } }>;
    }
  | undefined {
  if (name === "use_agentport_tools") {
    return {
      description: "Guidance for safe AgentPort tool use.",
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: "Use AgentPort tools when they match the requested CLI workflow. Prefer read-risk tools first, pass only schema-valid arguments, inspect ok/exitCode/stdout/stderr in the result, and do not request destructive-risk tools unless the user explicitly approved that operation."
          }
        }
      ]
    };
  }
  if (name === "review_agentport_manifest") {
    return {
      description: "Manifest review checklist.",
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: "Review the AgentPort manifest for shell mode, cwd jail settings, pathInputs coverage, env allowlists, timeouts, output caps, successExitCodes, destructive/network risk labels, and fixture tests before exposing it to agents."
          }
        }
      ]
    };
  }
  return undefined;
}

function writeResult(id: string | number, result: unknown): void {
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, result })}\n`);
}

function writeError(id: string | number | undefined, code: number, message: string): void {
  process.stdout.write(
    `${JSON.stringify({ jsonrpc: "2.0", id: id ?? null, error: { code, message } })}\n`
  );
}

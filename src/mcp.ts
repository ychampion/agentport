import readline from "node:readline";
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
          capabilities: { tools: {} },
          serverInfo: {
            name: "agentport",
            title: "AgentPort",
            version: "0.1.0"
          },
          instructions:
            "Use tools/list to discover manifest-backed CLI wrappers, then tools/call to execute them."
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
          isError: result.exitCode !== 0 || result.timedOut || result.outputTruncated
        });
      } else {
        writeError(message.id, -32601, `Method not found: ${message.method}`);
      }
    } catch (error) {
      writeError(message.id, -32000, error instanceof Error ? error.message : String(error));
    }
  }
}

function writeResult(id: string | number, result: unknown): void {
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, result })}\n`);
}

function writeError(id: string | number | undefined, code: number, message: string): void {
  process.stdout.write(
    `${JSON.stringify({ jsonrpc: "2.0", id: id ?? null, error: { code, message } })}\n`
  );
}

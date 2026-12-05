import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const tsxLoader = path.join(root, "node_modules", "tsx", "dist", "loader.mjs");

describe("official MCP TypeScript SDK compatibility", () => {
  it("initializes and exercises tools, resources, and prompts over stdio", async () => {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [
        "--import",
        tsxLoader,
        path.join(root, "src", "cli.ts"),
        "--manifest",
        path.join(root, ".agentport.yaml"),
        "serve",
        "--stdio"
      ],
      cwd: root,
      env: Object.fromEntries(
        Object.entries(process.env).filter(
          (entry): entry is [string, string] => entry[1] !== undefined
        )
      ),
      stderr: "pipe"
    });
    const client = new Client({ name: "agentport-sdk-test", version: "0.1.0" });

    try {
      await client.connect(transport);
      const tools = await client.listTools();
      expect(tools.tools.some((tool) => tool.name === "jq")).toBe(true);
      expect(tools.tools.find((tool) => tool.name === "jq")?.annotations?.readOnlyHint).toBe(true);

      const resources = await client.listResources();
      expect(resources.resources.some((resource) => resource.uri === "agentport://catalog")).toBe(
        true
      );
      const catalog = await client.readResource({ uri: "agentport://catalog" });
      const catalogText = catalog.contents.find(
        (content): content is typeof content & { text: string } => "text" in content
      )?.text;
      expect(catalogText).toBeDefined();
      expect(
        (JSON.parse(catalogText ?? "{}") as { mcp?: { protocolVersion?: string } }).mcp
      ).toMatchObject({ protocolVersion: "2025-11-25" });

      const prompts = await client.listPrompts();
      expect(prompts.prompts.some((prompt) => prompt.name === "use_agentport_tools")).toBe(true);
      const prompt = await client.getPrompt({ name: "use_agentport_tools" });
      expect(JSON.stringify(prompt.messages)).toContain("reviewed");

      const result = await client.callTool({
        name: "jq",
        arguments: { filter: ".name" }
      });
      expect(result.isError).toBe(false);
      expect(JSON.stringify(result.content)).toContain("agentport");
    } finally {
      await client.close();
    }
  }, 20_000);
});

# AgentPort Examples

The root `.agentport.yaml` includes working examples for common developer tools:

- `rg`
- `fd`
- `grep_text`
- `glob_files`
- `list_files`
- `read_file_head`
- `jq`
- `node --check`
- `npm test`
- `tsc --noEmit`
- `prettier --check`
- `git status`
- `git diff`
- `pytest`
- `cargo test`
- `bun test`

Run all example fixture tests:

```bash
npm run build
node dist/cli.js test
```

Use the examples through MCP after building:

```bash
node dist/cli.js serve --stdio
```

The repository also includes `.mcp.json` and `.codex/config.toml` so Claude Code and Codex can launch the built server from this checkout.

`tests/fixtures/bin` contains small fallback shims used only for deterministic local fixture tests when optional tools are not installed. Real manifests can point at the normal binaries.

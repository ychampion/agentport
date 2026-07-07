# AgentPort Examples

The root `.agentport.yaml` includes working examples for common developer tools:

- `rg`
- `fd`
- `jq`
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

`tests/fixtures/bin` contains small `fd` and `pytest` shims used only for deterministic local fixture tests when those tools are not installed. Real manifests can point at the normal `fd` and `pytest` binaries.

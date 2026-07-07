# Contributing

AgentPort is being prepared for public open-source launch. Contributions are welcome once the repository is opened, but the project should stay conservative: small changes, tests first for behavior changes, and no new dependencies without a clear reason.

## Development Setup

```bash
npm install
npm run build
npm test
```

## Quality Checks

Run the local CI sequence before proposing changes:

```bash
npm run ci:local
```

For focused work:

```bash
npm run format:check
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:examples
npm run smoke:mcp
```

## Code Guidelines

- Keep command execution argv-array based unless a test proves shell mode is required.
- Add or update safety-failure tests for executor changes.
- Keep manifests explicit and reviewable.
- Avoid broad refactors in feature PRs.
- Do not commit tokens, private URLs, customer data, machine-local absolute paths in docs, or generated dependency folders.

## Commit Messages

Use concise decision-record style commit messages with useful trailers, for example:

```text
Constrain CLI execution so agents cannot interpolate shell strings

Constraint: AgentPort must wrap existing CLIs without hosted services
Rejected: Shell command templates | unsafe for agent-provided input
Confidence: high
Scope-risk: narrow
Tested: npm run ci:local
```

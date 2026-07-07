# Safety Model

AgentPort constrains command execution so agents call reviewed command shapes rather than arbitrary shell strings.

## Controls

- **No shell by default:** commands run through `spawn(command, argv)`.
- **Input validation:** each call must satisfy the tool input schema.
- **Path jail:** cwd and path-marked inputs must stay inside the configured jail.
- **Environment allowlist:** only named environment variables are passed.
- **Timeouts:** long-running processes are killed.
- **Output caps:** stdout and stderr are capped independently.
- **Secret redaction:** configured env values and regex matches are redacted.
- **Risk labels:** every tool is labeled `read`, `write`, `network`, or `destructive`.
- **Destructive confirmation:** destructive tools require `--allow-risk destructive`.
- **Audit:** `agentport audit` reports risky manifest choices.

## Non-Goals

AgentPort is not a kernel sandbox, network firewall, package vulnerability scanner, or full policy engine. A wrapped binary can still do whatever the operating system and its own permissions allow. Pair AgentPort with OS-level sandboxing for high-impact workflows.

## Recommended Practices

- Keep manifests short and reviewable.
- Prefer relative paths and explicit `pathInputs`.
- Avoid `shell: true`.
- Avoid allowing secret-bearing env vars.
- Keep output caps tight.
- Add one success fixture and at least one failure/safety fixture for risky wrappers.
- Treat `network` and `destructive` tools as requiring human review before agent use.

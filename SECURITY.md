# Security Policy

AgentPort is pre-launch v0.1 software. Please do not use it as the only control around high-impact production systems yet.

## Reporting

After public launch, security reports should be sent through GitHub private vulnerability reporting if enabled on the repository. Until then, open a private maintainer channel rather than filing public issues for vulnerabilities.

Please include:

- Affected version or commit.
- Manifest and command shape involved.
- Steps to reproduce.
- Expected and actual safety boundary.
- Whether secrets, filesystem paths, or external systems were exposed.

## Supported Versions

No stable release line exists yet. The `main` branch is the only supported development target before v0.1 is tagged.

## Security Boundaries

AgentPort aims to reduce risk from agent-driven CLI execution by enforcing:

- argv-array execution by default.
- input schema validation.
- cwd and path jail checks.
- environment allowlists.
- timeouts and output caps.
- redaction of configured secrets.
- destructive-risk confirmation.

AgentPort does not sandbox operating-system syscalls, prevent all network access by a wrapped binary, or prove that a third-party CLI is safe. Use OS-level sandboxing for stronger isolation.

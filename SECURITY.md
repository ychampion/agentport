# Security Policy

AgentPort is pre-launch v0.1 software. Please do not use it as the only control around high-impact production systems yet.

## Reporting

Do not open public GitHub issues for vulnerabilities.

After public launch, use GitHub private vulnerability reporting:

```text
https://github.com/ychampion/agentport/security/advisories/new
```

Until the repository is public and private vulnerability reporting is enabled, use a private maintainer channel instead.

Please include:

- Affected version or commit.
- Manifest and command shape involved.
- Steps to reproduce.
- Expected and actual safety boundary.
- Whether secrets, filesystem paths, or external systems were exposed.

## Supported Versions

No stable release line exists yet. The `main` branch is the only supported development target before v0.1 is tagged.

After v0.1 is published, security fixes target:

- the latest npm release;
- the `main` branch.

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

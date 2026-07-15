# Security Policy

AgentPort is early v0 software. Do not use it as the only control around high-impact production systems.

## Reporting

Do not open public GitHub issues for vulnerabilities.

Use GitHub private vulnerability reporting:

```text
https://github.com/ychampion/agentport/security/advisories/new
```

If that form is unavailable, do not disclose the issue publicly; wait for the repository owner to enable the documented private channel. Enabling private vulnerability reporting is a release-owner gate for v0.1.0.

Please include:

- Affected version or commit.
- Manifest and command shape involved.
- Steps to reproduce.
- Expected and actual safety boundary.
- Whether secrets, filesystem paths, or external systems were exposed.

## Supported Versions

Security fixes target:

- the latest `0.1.x` npm release;
- the `main` branch.

## Security Boundaries

AgentPort narrows agent-driven CLI execution by enforcing:

- argv-array execution with shell mode disabled.
- input schema validation.
- leading-hyphen option guards.
- symlink-aware cwd and path jail checks.
- environment allowlists.
- process-tree timeouts/cancellation and a total output cap.
- redaction of configured secrets.
- destructive CLI confirmation and destructive MCP denial.

AgentPort does not sandbox operating-system syscalls, prevent network access by a wrapped binary, eliminate filesystem TOCTOU races, or prove that a third-party CLI is benign. Wrapped binaries keep the current user's permissions. Use OS-level sandboxing for stronger isolation.

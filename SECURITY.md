# Security Policy

AgentPort is early v0 software. Do not use it as the only control around high-impact production systems.

## Reporting and Supported Versions

This repository is archived and no longer maintained. There is no vulnerability-reporting channel, no supported version, and no fixes will be released. AgentPort was never published to npm.

If you fork it, you take on its security: enable a private reporting channel for your fork before you publish it, and review the boundaries below before trusting it with real work.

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

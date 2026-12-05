# Safety Model

AgentPort gives agents reviewed, typed command shapes instead of unrestricted shell access. It makes local command execution more constrained and inspectable; it does not make an arbitrary executable safe.

This document states the v0.1.0 contract. Release evidence comes from the final tests and gates, not from documentation alone.

## Enforced Controls

- **No shell mode:** AgentPort always spawns an executable and argv array. `shell: true` is invalid; omission or `shell: false` is accepted for migration clarity. Shell metacharacters in input therefore are not interpreted by `sh`, `cmd.exe`, or PowerShell.
- **Schema-validated input:** Every call is validated against the tool's input schema before rendering.
- **Option-injection guard:** An input-derived argv value beginning with `-` is rejected unless it occurs after a fixed `--` in the reviewed argv template, comes after a reviewed fixed option prefix, or every field contributing to that leading value has `x-agentport-allow-leading-hyphen: true`.
- **Symlink-aware path jail:** cwd and declared path inputs must be relative to the configured root. Existing components are checked for symlinks/junctions, and a new output's nearest existing ancestor is checked with `realpath`.
- **Exact child environment:** The child receives only allowlisted variables and explicit permitted overrides. Executable lookup uses the exact PATH supplied to the child. Wildcards fail closed.
- **Process-tree lifecycle:** Timeouts, output overflow, MCP cancellation, and shutdown terminate the practical child-process tree, with forced termination after a grace period. These outcomes cannot report success.
- **One total output limit:** `maxOutputBytes` is the combined byte cap for stdout and stderr, including simultaneous output. Truncation is reported; a cut multibyte UTF-8 sequence may decode as `U+FFFD` while the raw-byte cap remains exact.
- **Reduced result exposure:** Results omit rendered argv, resolved executable paths, absolute cwd, and raw invocation values. Relative summaries are used where helpful.
- **Redaction:** Configured secret values, secret-looking allowed environment values, and validated regex matches are redacted from AgentPort-controlled output, errors, MCP responses, fixture failures, and diagnostics.
- **Risk handling:** Every tool is labeled `read`, `write`, `network`, or `destructive`. CLI execution of a destructive tool requires `--allow-risk destructive`. Destructive tools are denied over MCP in v0.1.0.
- **Protocol state:** MCP supports the `2025-11-25` lifecycle and compatible `2025-06-18` negotiation, requires initialization before operations, sanitizes errors/resources, and handles cancellation.
- **Static and dynamic checks:** `agentport audit --strict`, fixture tests, adversarial tests, package smoke, and release gates check the contract at different layers.

## What the Path Jail Means

The jail prevents AgentPort from accepting common textual and symlink-based path escapes through cwd or fields declared as paths. It handles `..`, absolute paths, Windows drive/UNC paths, mixed separators, symlinked components, and output paths that do not exist yet.

The check is not a kernel-enforced filesystem boundary. Another process can race a pathname after AgentPort checks it, and a wrapped executable can ignore the validated arguments and open any file the user can access. Use a container, VM, OS sandbox, or restricted account when those threats matter.

## Secrets

Do not place credentials in argv or manifest templates. Command lines can be visible to the child, OS inspection tools, or application logs. Prefer a narrowly allowlisted environment variable or stdin, and avoid enabling secret-bearing variables for tools that do not require them.

Redaction is defense in depth against accidental reflection. It cannot recognize every transformed, encoded, fragmented, encrypted, or remotely transmitted value. Review output before sharing it.

## Risk Labels Are Not Permissions

`read`, `write`, and `network` describe intended behavior; they do not prevent a binary from doing something else. The destructive label adds the explicit CLI gate and MCP denial, but even a read-labeled executable inherits the current user's OS permissions. Audit can flag suspicious policy; it cannot establish executable integrity.

## Non-Goals

AgentPort is not:

- a kernel sandbox, network firewall, container runtime, VM, or mandatory access-control system;
- a defense against a malicious or compromised wrapped executable;
- a binary provenance or package-vulnerability guarantee;
- an atomic defense against filesystem time-of-check/time-of-use races;
- a guarantee that redaction removes every secret from arbitrary child output;
- a hosted approval service or remote execution platform.

## Recommended Deployment

- Review manifests as code, including repository-local fallback binaries.
- Prefer trusted absolute executables or a minimal trusted PATH for high-impact tools.
- Mark every path-bearing field and keep jailed cwd policies enabled.
- Use the narrowest environment allowlist, timeout, and output cap that work.
- Require useful success and rejection fixtures, then run `agentport audit --strict`.
- Keep destructive operations on the CLI approval path, not MCP.
- Pair AgentPort with least privilege and OS isolation for untrusted repositories, executables, credentials, or high-impact workflows.

See [Threat model](./threat-model.md) for the explicit finding matrix and [Architecture](./architecture.md) for control placement.

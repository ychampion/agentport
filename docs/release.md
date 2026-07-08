# Release Checklist

AgentPort releases are npm-first. GitHub releases attach the packed tarball and checksum file for transparency, but npm is the supported install channel.

## Maintainer Prerequisites

- Repository is public.
- `package.json` version is the version you intend to release.
- npm package naming is resolved. The unscoped `agentport` package name is already taken on npm, so either get maintainer access or switch to a controlled scoped package name first.
- GitHub Actions are enabled.
- npm package ownership for the final package name is available to the maintainer account.
- npm trusted publishing is configured for this repository and `.github/workflows/release.yml`, or `NPM_TOKEN` is configured as a repository secret.
- GitHub private vulnerability reporting is enabled.

Trusted publishing is preferred because it uses OIDC instead of a long-lived npm token.
See [npm publishing setup](npm-publishing.md) for the exact trusted-publisher and token-fallback setup.

## Local Release Gate

Run:

```bash
npm run release:check
```

This runs formatting, lint, typecheck, build, tests, MCP smoke tests, generated-file checks, audit, doctor, public-clean scan, npm pack dry run, and installed-package smoke tests.

For a clean Linux environment, run:

```bash
npm run public-beta:container
```

This requires Docker or a compatible `CONTAINER_ENGINE`.

## Tag Release

1. Update `CHANGELOG.md`.
2. Confirm `package.json` has the target version.
3. Commit the release changes.
4. Tag the commit:

```bash
git tag v0.1.0
git push origin main
git push origin v0.1.0
```

The release workflow validates that `v0.1.0` matches `package.json` version `0.1.0`.

## Workflow Output

On a version tag, `.github/workflows/release.yml`:

- installs npm with trusted-publishing support;
- runs `npm run release:check`;
- packs `agentport-<version>.tgz`;
- creates `SHASUMS256.txt`;
- uploads the tarball/checksums as a workflow artifact;
- publishes to npm with provenance;
- creates a GitHub release with generated notes.

## Post-Release Smoke

After npm publish finishes:

```bash
npm view agentport version
npm install -g agentport
agentport --version
agentport init
agentport doctor
```

Then test at least one MCP client from [agent setup](agent-setup.md).
For the full evidence matrix, see [Compatibility proof](compatibility.md).

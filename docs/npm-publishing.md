# npm Publishing Setup

AgentPort is configured for npm-first releases as `@ychampion/agentport`. The installed binary remains `agentport`.

## Package Name

The unscoped npm package name `agentport` already exists on npm and is maintained by another npm account, so this repo publishes the scoped package `@ychampion/agentport`:

```bash
npm install -g @ychampion/agentport
agentport --version
```

## Preferred: Trusted Publishing

Trusted publishing uses GitHub Actions OIDC instead of a long-lived npm token. npm currently requires npm CLI `11.5.1` or newer and Node `22.14.0` or newer for trusted publishing; the release workflow installs a compatible npm and runs on Node 22.

On npmjs.com:

1. Sign in with the npm account that owns the `ychampion` scope.
2. Confirm 2FA is enabled on the npm account.
3. Open the `@ychampion/agentport` package settings.
4. Find **Trusted Publisher**.
5. Choose **GitHub Actions**.
6. Configure:
   - Organization or user: `ychampion`
   - Repository: `agentport`
   - Workflow filename: `release.yml`
   - Allowed actions: `npm publish`
7. Save the trusted publisher.

Important: the `npm trust` CLI command requires the package to already exist on the registry. If `@ychampion/agentport` has never been published, do the first publish with an npm token or an interactive publish, then configure trusted publishing for later releases.

## Token Fallback

If trusted publishing is not configured yet:

1. Create an npm granular access token that can publish `@ychampion/agentport`.
2. In GitHub, open repository **Settings** -> **Secrets and variables** -> **Actions**.
3. Add repository secret `NPM_TOKEN`.
4. Keep `.github/workflows/release.yml` as-is. It configures npm auth only when `NPM_TOKEN` exists.

Trusted publishing should replace the token once possible.

## First Real Release

Before tagging:

```bash
npm run public-beta:check
```

Then:

```bash
git tag v0.1.0
git push origin v0.1.0
```

The release workflow validates that the tag version matches `package.json`, runs `npm run release:check`, packs the tarball, creates checksums, publishes to npm with provenance, and creates the GitHub release.

## Post-Publish Checks

```bash
npm view @ychampion/agentport version
npm install -g @ychampion/agentport
agentport --version
agentport init
agentport doctor
```

Also complete the manual MCP matrix in [Compatibility proof](./compatibility.md).

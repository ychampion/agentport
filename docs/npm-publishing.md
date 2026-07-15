# npm Publishing Setup

AgentPort publishes as `@ychampion/agentport`; the installed command remains `agentport`:

```bash
npm install --global @ychampion/agentport
agentport --version
```

The scope avoids conflict with the separately owned unscoped `agentport` package while keeping the CLI name concise.

## Publication Invariant: One Exact Artifact

The release job must pack once and identify exactly one tarball, normally `ychampion-agentport-0.1.0.tgz`. Release checks, file/mode inspection, SHA-256 generation, workflow artifact upload, `npm publish <tarball>`, and the GitHub Release must all use that same file. Do not run bare `npm publish` after packing, because it can repack a different tree.

Repository scripts implement artifact creation and checksum verification:

```bash
npm run release:pack-artifact
npm run release:verify-artifact
```

Before publication, record:

- package name and version;
- tarball filename, size, integrity fields, and SHA-256;
- complete file list and executable mode for `dist/cli.js`;
- candidate commit and successful safe-dispatch workflow URL;
- installed-package smoke result from that tarball.

## Preferred Authentication: Trusted Publishing

npm trusted publishing uses GitHub Actions OIDC instead of a long-lived npm token. As reviewed on 2026-07-15, npm requires npm CLI 11.5.1 or newer and Node 22.14.0 or newer for trusted publishing. The release workflow pins npm 11.18.0 on Node 22; the product's Node 20 baseline is tested in the ordinary CI matrix.

Configure on npmjs.com after the package exists:

1. Sign in as an owner of the `ychampion` scope and enable account 2FA.
2. Open `@ychampion/agentport` package settings.
3. Add a GitHub Actions trusted publisher for owner `ychampion`, repository `agentport`, workflow `release.yml`, and GitHub environment `npm`.
4. Confirm the workflow has only the required `id-token: write` and release-content permissions.
5. Remove any token fallback after OIDC is proven.

See npm's current [trusted publishers](https://docs.npmjs.com/trusted-publishers/) and [`npm trust`](https://docs.npmjs.com/cli/v11/commands/npm-trust/) documentation. Public provenance is generated only under npm's documented public-repository/public-package conditions; verify it on the published version rather than assuming it exists.

## First Publication

Trusted-publisher configuration normally requires an existing package. The first publication may therefore require one owner action using either an interactive 2FA publish or a short-lived, granular npm token scoped only to `@ychampion/agentport`.

Never put a token in a file, shell history, issue, workflow log, or transcript. If a GitHub secret is required, name it `NPM_TOKEN`, restrict its package and lifetime, use it only for the first tag, revoke it immediately after the package exists, then configure trusted publishing.

Staged publishing can add a human approval step, but npm's [staged publishing](https://docs.npmjs.com/staged-publishing/) currently requires npm 11.15.0 or newer and Node 22.14.0 or newer. Use it only if the release workflow implements and verifies that path; do not claim it from a normal publish job.

## Safe Pre-Tag Exercise

Run the release workflow with `workflow_dispatch`. That path may install, test, pack, checksum, and upload `agentport-package-<commit-sha>`, but it must not publish to npm, create a GitHub Release, or create a tag. Download the artifact, verify `SHASUMS256.txt`, inspect the tarball, and run the packed-package acceptance suite.

The safe dispatch proves only the candidate artifact path. Publication still waits for the exact owner confirmation and an annotated `v0.1.0` tag matching `package.json`.

## Publish and Post-Publish Verification

After launch confirmation, the tag workflow should publish the exact verified tarball:

```bash
npm publish release/ychampion-agentport-0.1.0.tgz --ignore-scripts --access public --provenance
```

The workflow, not a copied maintainer command, is the authoritative publisher. After success:

```bash
npm view @ychampion/agentport@0.1.0 name version dist.integrity dist.tarball
npm install --global @ychampion/agentport@0.1.0
agentport --version
agentport init
agentport validate
agentport test
agentport audit --strict
agentport doctor
```

Confirm npm provenance, the GitHub Release tarball, and `SHASUMS256.txt` correspond to the recorded artifact. Complete the real-client matrix in [Compatibility evidence](./compatibility.md).

## Publication Incident

Do not assume npm unpublish is available or desirable. For a defect without credential compromise, immediately [deprecate](https://docs.npmjs.com/cli/v11/commands/npm-deprecate/) the affected version with a precise message and ship a corrected patch. See [Incident response](./incident-response.md).

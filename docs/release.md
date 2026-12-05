# Release Procedure

AgentPort releases are npm-first. npm is the supported install channel; the GitHub Release attaches the exact npm tarball and checksum for independent inspection.

No public publication, repository visibility change, tag push, or GitHub Release occurs until the owner sends the exact confirmation `LAUNCH AGENTPORT v0.1.0`.

## Candidate Prerequisites

- Release work is on `ship/v0.1.0`, not directly on `main`.
- `package.json` is exactly `@ychampion/agentport@0.1.0`, the binary is `agentport`, Node support remains `>=20.0.0`, and license is MIT.
- The repository is ready to become public and contains no credentials, private paths, private manifests, raw logs, or unsupported claims.
- All launch controls in the threat model are implemented and the readiness ledger cites final candidate evidence.
- npm scope ownership and first-publish authentication are confirmed without recording a credential.
- GitHub Actions can run; required CI, CodeQL, and the safe release dispatch have actual successful URLs.
- At least one real MCP client check has passed using the exact candidate tarball.
- Private vulnerability reporting and public support/security files are ready.

## Local Candidate Gate

From a clean checkout of the exact candidate commit:

```bash
npm ci
npm run ci:local
npm run release:check
npm run public-beta:container
```

Also run the complete packed-package acceptance suite and inspect `npm pack --json`. Record every command, result, commit, environment, tarball file list, executable mode, and production audit conclusion in a readiness record for the release. A missing container engine must remain an explicit gap; it is not a pass.

## Safe Release Dispatch

Trigger `.github/workflows/release.yml` with `workflow_dispatch`. The dispatch must:

1. check out the candidate commit and install reproducibly;
2. run the release gate;
3. pack exactly one `ychampion-agentport-0.1.0.tgz`;
4. inspect its contents and executable mode;
5. generate `SHASUMS256.txt` from that file;
6. install and smoke-test that same file;
7. upload the tarball, checksum, and pack metadata as `agentport-package-<commit-sha>`;
8. skip npm publication and GitHub Release creation.

The repository surfaces for steps 3–5 are:

```bash
npm run release:pack-artifact
npm run release:verify-artifact
```

Download the artifact and independently run:

```bash
sha256sum --check SHASUMS256.txt
npm install ./ychampion-agentport-0.1.0.tgz
```

Record the workflow URL, artifact ID, filename, checksum, and result. Do not repack after this review and treat the new file as equivalent.

## Pull Request Gate

Push `ship/v0.1.0`, open a PR to `main`, and inspect every required job. The launch report must include architecture, security fixes and accepted risks, local and hosted evidence, package identity and checksum, client evidence, remaining owner actions, and a GO/NO-GO recommendation. Resolve failures before merge.

After the reviewed PR is merged, confirm `main` points to the reviewed commit and the working/remote state is clean. If any release input changed after the safe dispatch, repeat the full gate and produce a new artifact/checksum.

## Launch Authorization and Tag

Only after the exact confirmation `LAUNCH AGENTPORT v0.1.0`:

1. Confirm `main` and `package.json` still match the reviewed candidate.
2. Make the repository public if required and enable the planned security settings.
3. Confirm npm authentication without exposing it.
4. Run the final release gate once more.
5. Create an annotated tag:

```bash
git tag -a v0.1.0 -m "Release AgentPort v0.1.0"
git push origin main
git push origin v0.1.0
```

The tag workflow must validate tag/package version equality. It must pack once, verify and checksum the exact tarball, publish that file to npm, and attach the same file plus `SHASUMS256.txt` to the verified GitHub tag. Avoid lightweight or conflicting replacement tags.

## Post-Release Verification

```bash
npm view @ychampion/agentport@0.1.0 name version dist.integrity dist.tarball
npm install --global @ychampion/agentport@0.1.0
agentport --version
agentport --help
agentport init
agentport validate
agentport test
agentport audit --strict
agentport doctor
```

Then perform an MCP stdio smoke and a real-client tool call from a clean project. Confirm the GitHub Release, npm registry record, provenance, tarball filename, and SHA-256 all match the final report. Update any checkout-only pre-release instructions.

## Failure and Rollback

- Before the tag: fix the candidate, rerun gates, and replace the candidate artifact record.
- Tag workflow fails before npm publication: fix the workflow or candidate without creating a competing version/tag; rerun only when the tag still identifies the intended immutable commit.
- npm publication succeeds but GitHub Release fails: do not republish. Repair the GitHub release from the exact recorded tarball and checksum.
- A defect is found after publication: prefer immediate npm deprecation plus a prompt `0.1.1` patch. Unpublish only when npm policy permits it and security/legal severity justifies the ecosystem disruption.
- Credential compromise: revoke first, preserve redacted evidence, halt workflows, assess artifact integrity, and follow [Incident response](./incident-response.md).

Never delete or recreate release evidence to make a failed gate look successful.

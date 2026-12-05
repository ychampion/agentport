# Release Incident Response

This plan covers security, packaging, credential, and functional incidents affecting an AgentPort release. Preserve evidence without recording secrets or private user data.

## Priorities

1. Protect users and revoke compromised authority.
2. Determine whether the npm artifact, GitHub Release artifact, tag, source commit, or credentials are affected.
3. Communicate a precise workaround and affected version range.
4. Prefer deprecation plus a corrected patch over disruptive unpublish assumptions.
5. Restore the one-artifact integrity chain and publish a redacted post-incident record.

## Triage Record

Record UTC time, reporter/contact, affected versions, commit/tag, npm integrity, GitHub tarball SHA-256, workflow URL, symptoms, severity, known exploitation, and immediate containment. Do not paste tokens, raw private manifests, usernames, private paths, or sensitive logs.

## Containment

- **Credential or publisher compromise:** Disable the release workflow if needed; revoke npm tokens, GitHub tokens/keys, and affected sessions; remove or rotate the trusted-publisher relationship; inspect audit logs; do not publish until authority is re-established.
- **Artifact mismatch:** Stop distribution links, compare npm registry integrity with the recorded tarball and GitHub checksum, preserve both files, and determine which stage repacked or substituted content.
- **Security defect in AgentPort controls:** Publish an advisory/workaround, discourage the affected feature, and prepare a minimal patch with regression tests and renewed release gates.
- **Ordinary functional defect:** Document the impact and workaround, then prepare a patch without weakening security controls.

If publication has not occurred, invalidate the candidate artifact, fix the branch, and rerun every gate. Do not reuse its checksum or evidence.

## npm Response

For a published defective version, prefer a precise deprecation message:

```bash
npm deprecate @ychampion/agentport@0.1.0 "Security/functional issue: upgrade to 0.1.1; see <advisory-url>"
```

Then ship the smallest safe patch, normally `0.1.1`, through the complete release procedure. Never reuse `0.1.0` or move its tag.

Use npm unpublish only when current npm policy permits it and the security/legal need outweighs dependency breakage. Unpublish is not the normal rollback plan and cannot be assumed to remove cached or copied artifacts. See npm's [`npm deprecate`](https://docs.npmjs.com/cli/v11/commands/npm-deprecate/) documentation.

## GitHub Response

- Keep the immutable tag/commit relationship unless a security/legal requirement demands removal.
- Mark the affected GitHub Release and release notes with the deprecation and fixed version.
- For a vulnerability, use the private reporting/advisory process when appropriate, coordinate disclosure, and publish the advisory with fixed versions and mitigations.
- If only the GitHub Release attachment failed while npm is correct, recreate the attachment from the exact recorded tarball and checksum; do not republish npm.

## Patch Release Gate

The patch must include a reproducing regression test, threat-model/status update, affected documentation, production dependency review, clean local and hosted gates, exact tarball install smoke, artifact checksum, and at least the compatibility checks affected by the incident. High-severity security fixes require the full supported matrix and renewed real-client proof.

## Recovery Verification

After the patch publishes:

```bash
npm view @ychampion/agentport versions deprecated dist-tags
npm install --global @ychampion/agentport@0.1.1
agentport --version
agentport validate
agentport test
agentport audit --strict
agentport doctor
```

Verify npm provenance/integrity, the GitHub Release checksum, a clean-project MCP smoke, and the affected real-client path. Confirm the deprecated version message points to the fixed release.

## Follow-Up

Publish a concise timeline, root cause, affected range, exploitability, containment, fixed version, verification evidence, and prevention changes. Separate confirmed facts from hypotheses. Revoke temporary response credentials and re-enable automation only after review.

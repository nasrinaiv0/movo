# Release readiness and support audit

18 December 2026 · Codex · Based on [26d01f9](https://github.com/nasrinaiv0/movo/commit/26d01f9e0112a7d48a0c75105956e2171c70de2f)

[Owner guide and proposed decision](../../store-compliance/OWNER_RELEASE.md) · [Independent review](../../store-compliance/IPHONE_REVIEW.md)

## What failed

Reviewed the latest 100 failed Actions runs and failed-step metadata from December 14–18. This sample counts failed runs across branches, including superseded revisions. It cannot establish failure rates.

| Workflow | Failures | Evidence and disposition |
| --- | ---: | --- |
| iOS simulator | 62 | Device launch, XCTest, aggregate device requirements and web builds. An aggregate failure alone gives no root cause. [Latest main run](https://github.com/nasrinaiv0/movo/actions/runs/50381831780) passed on both device families. |
| Play production | 18 | Five evidence stops, five CI stops, six version/history stops, one source check and one combined review/settings stop. [Latest](https://github.com/nasrinaiv0/movo/actions/runs/50381986352) stopped before signing. Check the registered upload pin and independent evidence before resolving current version history. |
| Apple production | 5 | Four initial CI or review stops. [One cancelled job](https://github.com/nasrinaiv0/movo/actions/runs/50114132463) had no failed step. [Latest](https://github.com/nasrinaiv0/movo/actions/runs/50381948837) lacked the public review key, signature, completed reviews and four Apple rights records. The pending simulator run later passed. |
| Phase 1 and test AAB | 7 | Four regression, two catalogue and one [reservation contract](https://github.com/nasrinaiv0/movo/actions/runs/50347878518) failures. The [main test AAB](https://github.com/nasrinaiv0/movo/actions/runs/50381322992) and [Phase 1](https://github.com/nasrinaiv0/movo/actions/runs/50371926686) passed. |
| Other checks | 8 | Two container checks and one each for preview verification, holiday visual, hybrid sync, native Android, Wear and header capture. These historical runs do not demonstrate a current signing failure. |

[#492](https://github.com/nasrinaiv0/movo/pull/492) merged after the final applicable checks passed. The optional branding job was skipped. [#493](https://github.com/nasrinaiv0/movo/pull/493) is a separate documentation draft with six successful checks and unsigned records. Keep its technical findings, reconcile the progress index, finish Apple rights and regenerate the worksheet after integration. Its old fingerprint cannot approve this revision.

## Release paths and safeguards

- Apple uses `apple-app-store-release.yml`, the iOS static contract, rights verifier and `scripts/apple-release/` for identity, App Store Connect, unused build numbers, distribution identity and phone/Watch profiles. It rechecks provenance, verifies the IPA and validates with Apple. The optional TestFlight job requires separate authorization. No public submission. Codemagic is a separate seasonal artifact path with evidence and rights checks.
- Play uses `google-play-release.yml` and the seasonal caller. The test AAB is separate. Both protected version checks retain Play and GitHub history, freshness, approved artwork and reservation constraints. Upload certificate export, SHA-256 comparison, strict bundle verification, payload and Java signer checks remain mandatory. The workflow builds an artifact. Play publication is separate.
- Test and production action names changed in place. Workflow paths, job identifiers, release run titles and version sequences remain intact. The icon package, preview verifier and container build grant no store authority. Keep the [owner model](../../store-compliance/OWNER_RELEASE.md#solo-owner-proposal-awaiting-a-separate-decision) a proposal.
- `production-readiness.yml` runs manually on official main. It checks each selected protected environment with pinned actions and read permissions. No dependency install, store API call, key export, signing, publishing, or change to environment rules. GitHub may record environment activity. Store jobs use existing CI checks without polling. Private credentials supply only presence flags. The verifier receives the reviewer public key. Google compares the normalized public console input with the environment variable using a boolean. No stored fingerprint is copied to the report.
- `scripts/production-readiness.cjs` uses existing settings, Apple, signed evidence and Play baseline checks. Structured error fields carry fixed labels. Readiness cannot validate a store account, key material, a future version reservation, live edit permissions, mailbox delivery or authorization. Re-run after resolving blockers. Discovering one failure does not suppress the other store's report.
- Both environments exposed branch-policy metadata with administrator bypass disabled. GitHub returned HTTP 403 for protected variable access. The owner reported saving the Google variable. The supplied fingerprint normalizes to the expected 64 hex digits. Only a protected comparison can confirm the saved value. No key change or private material was requested.

## Support and release verification

The live domain resolved to [189d672](https://github.com/nasrinaiv0/movo/commit/189d672de70d10a0c555cf5d22853bd748e0daa9), 37 first-parent commits behind this base and missing `public/support.html`. The listing URL returned 404. The short path returned the generic application shell. The page already exists on main. Vercel and the portable Node server now route `/support` to that same file. The release manifest checks the canonical file, HTML content type, title, contact link and exact bytes. A separate live check rejects redirects, missing files and generic pages.

After merge approval and successful CI, verify the exact staged deployment and rollback ID using the existing preview verification workflow. Review all intervening changes. Obtain separate approval before moving the live domain. Verify both URLs signed out, test mail delivery separately and stop on any mismatch. No domain change here.

## Verification and rollback

The isolated production web build passed 2,511 tests in 337 suites and generated a ten-file release manifest. Both support routes served the same document locally. A 390 × 844 Chromium check opened a help topic and showed no horizontal overflow. Inspected the screenshot. All six changed workflows passed actionlint 1.7.12. Passed 142 Node release/server tests, 14 Apple tests, five Play bundle tests and disposable Java signer checks including wrong signer and tampering. Phase 1 runs the new workflow and report tests. Hosted PR results belong on the PR. Main-only readiness and signed production builds were not dispatched.

No database, authentication, user data, store account, credentials or policy changes. Revert this PR through review to roll back the labels, checks and route. Keep evidence consistent with the corresponding web build. Recompute the candidate after any change to source or ordinary documentation. Never reuse a stale signature.

## PR #494 validation follow-up

18 December 2026 · Codex. [Phase 1 on f809b39](https://github.com/nasrinaiv0/movo/actions/runs/50401773505) failed because the new workflow test imported js-yaml before npm installed it. In `.github/workflows/phase1-ci.yml`, run this test with the existing YAML and release verification tests after the locked install. The dependency-free group passed all 27 tests in an isolated checkout without node_modules. The installed group passed all 47 tests and actionlint passed. A local run with protected values omitted correctly held both store reports and public support. These simulated missing values provide no evidence about live secrets. No production settings or security controls changed. The preceding rollback and remaining gates still apply. Reverting only this ordering change would restore the dependency error.

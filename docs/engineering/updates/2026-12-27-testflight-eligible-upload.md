# One signed TestFlight build for later App Store selection

27 December 2026 · Codex · `fix/testflight-store-ready-20261227` · [base 5316e9b](https://github.com/nasrinaiv0/movo/commit/5316e9b74e7e4a43ede120ad4973110a3cc708d4)

## What happened

The owner wants an App Store eligible TestFlight upload with MOVO’s logo without a separate review worksheet. [Run #38](https://github.com/nasrinaiv0/movo/actions/runs/52046638381/job/160927699298) selected the correct audience. The request stopped before signing on four Apple records, ten candidate review records and the source fingerprint. [Run #39](https://github.com/nasrinaiv0/movo/actions/runs/52063464698) signed 1.0.38 as **Download IPA only**. It had no upload authorization. A new run must produce its own IPA.

## Changes

- The [workflow](../../../.github/workflows/apple-app-store-release.yml), `scripts/apple-release/preflight.cjs` and `scripts/check-store-compliance.cjs` check the exact source, store metadata and disclosures for both TestFlight audiences. **App Store Production Build** requests the unrestricted App Store Connect export. **TestFlight Internal Build** remains internal-only. Download is still the safe default.
- The original-only asset check, protected owner dispatch, both CI checks before signing and upload, signing, entitlements, version history, same-run digest, privacy, license and Apple validation checks remain. The public distribution audit and submission validators still require their evidence. No review record was changed or signed.
- `scripts/apple-release/release.py` checks the primary AppIcon declarations and packaged iPhone and iPad PNGs when the signed export is inspected and again before delivery. `summary.py` shows the source logo at the exact commit. The README and Apple release guides distinguish TestFlight upload from submission.
- [#533](https://github.com/nasrinaiv0/movo/pull/533) covers additional diagnostics and a cold-launch fix. Its earlier upload hold messaging would need reconciliation with this policy. [#534](https://github.com/nasrinaiv0/movo/pull/534) concerns store prices. No unrelated changes are included.

## Validation

- Reproduced the original production hold on the clean base. The new tests in `readiness.test.cjs`, `release.test.cjs` and `test_release.py` failed on the old behavior. They distinguish the two audiences, reject changed files and incomplete disclosures, exercise the delivery shell and leave the separate public evidence checks strict.
- Verified the GitHub ZIP and IPA digests from run #39. The new payload check passed against those original bytes. The archived iPhone icon is 120×120 and the iPad icon is 152×152. The source is the existing opaque 1024×1024 green wallet logo. No old IPA was reused for upload.
- Linux with Node 26.14.0 and npm 11.19.1 passed 117 Node release tests, 47 portable Apple tests in all twelve distribution, Watch and widget combinations, 18 wearable checks, typecheck, 3,481 app tests in 416 suites, original-only web packaging and iOS source checks. Three Python tests need macOS.

## Risk, follow-up and rollback

No changes to user data, schema, billing, signing material or Apple settings. Owner authorization covers delivery to TestFlight. Submission, legal and export answers, external groups and publication remain separate. A fresh protected run must establish signing, upload acceptance, processing and the exact Apple audience. If the upload succeeds but processing or export is pending, inspect that build before retrying. Revert this change to restore the earlier workflow. Reverting cannot recall a delivered binary.

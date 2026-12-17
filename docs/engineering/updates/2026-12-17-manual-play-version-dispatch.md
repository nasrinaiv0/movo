# Manual AAB run without recurring environment edits — 2026-12-17

Contributor: ChatGPT; isolated candidate based on 4f8cf2c6c21dee2bd299729f6f0018286fa6be55. Owner requested the simple GitHub AAB run flow again after runs [194](https://github.com/nasrinaiv0/movo/actions/runs/49882165316) and [195](https://github.com/nasrinaiv0/movo/actions/runs/49884030829) failed with `play_version_floor_missing`. No merge, real signing, publication, environment change or Play mutation authorized by this implementation.

## Usage after independent review and merge

1. In Google Play Console verify the complete history of uploaded APKs/AABs, including draft/internal/closed/open/production tracks, and coordinate any reserved codes with the Owner Console. Inspect the highest code; the last built artifact alone is not authoritative. Confirm the review in the protected release environment.
2. Open Actions → MOVO Google Play signed AAB (manual) → Run workflow on main. Enter that verified highest code in `verified_play_floor` (0 only after verifying no uploads or reservations). Leave `version_code`, `expected_source_sha` and `branding_sha` blank for an ordinary manual release. For example, a fictional verified floor 31 yields version 32; an optional explicit higher version is also validated. Start a fresh run instead of re-running old input.
3. The workflow uses GitHub's original run creation time as the time of the operator's attestation, checks it is under 24 hours old, rejects reruns, and exports the validated integer for Gradle. This is human-attested history, not independent live Google verification. The independent protected environment reviewer must confirm evidence; recheck history immediately before manual upload. It does not eliminate upload races/reservation coordination.
4. Store evidence, signed artifact verification and all other checks must pass. Download the artifact only on success. Nothing is automatically uploaded to Google Play.

## Engineering and security

- `.github/workflows/google-play-release.yml`: optional manual history input, optional explicit version for ordinary runs, restricted Actions read permission in the signed job for original run metadata, step-scoped GitHub token, main-only and protected environment unchanged. All store evidence and actual native signing/cleanup steps unchanged.
- `scripts/app-icons/play-version-preflight.cjs`: accepts the canonical dispatch history on first attempt only, rejects missing/invalid/stale/future history and exhausted version ranges, chooses floor + 1 when no explicit version is supplied, refuses overrides at/below floor. Export only the checked integer to GITHUB_ENV. If any protected verifier configuration is present, the existing resolver remains mandatory; the manual attested floor cannot lower its result. If existing config is partially present or stale, repair it; the workflow will not silently circumvent it.
- Automated/source-pinned or seasonal dispatches cannot use manual input and still require protected historical floor, timestamp and optional GET-only Play verifier, plus existing automation reservation/owner controls. No changes to API or database. No secrets or personal data in the test.
- This is an intentional change of the manual input boundary: operator-attested history is supplied on each fresh run instead of stored in GitHub environment variables. It does not claim Play history is independently verified by code. Independent reviewer must assess the updated manual path before merge.

## Validation

Red: 6 new workflow contract tests failed against the previous CLI. Green: 24/24 targeted Node tests under Node 24.24.0 (new workflow tests, existing play-version and branding-dispatch tests); YAML parsed and preserved protected environment; CLI fictional floor 31 produced MOVO_ANDROID_VERSION_CODE=32 in GITHUB_ENV; missing floor rejected; syntax passed. Full hosted exact-head CI, disposable-key Android native signing, independent review and live Google Play evidence not yet run/verified. Pending store evidence remains a separate release blocker. No deployment or real signing performed.

Rollback: revert the candidate commit to restore the prior environment-only manual input contract.

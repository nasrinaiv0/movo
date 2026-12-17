# Download a test Android bundle while Play review is pending

Codex · 2026-12-17 · fix/manual-aab-build · base 4d3fc65f

[November build 163](https://github.com/nasrinaiv0/movo/actions/runs/46342869115) signed version 31 with the Play upload key. [Build 200](https://github.com/nasrinaiv0/movo/actions/runs/49932379435) lacked independent version approval. [Build 202](https://github.com/nasrinaiv0/movo/actions/runs/50093471533) stopped before Gradle because the candidate and eleven Google upload reviews were pending. PR tests used a disposable key. The owner chose to retain mandatory store review before Play signing.

## After merge

1. In [GitHub Actions](https://github.com/nasrinaiv0/movo/actions/workflows/google-play-release.yml), start a fresh run on main. Enter only version_code, for example 35. Leave Play signing unchecked and both SHA fields blank.
2. Open the successful MOVO test AAB run. Under Artifacts, download movo-test-only-v35-RUN and extract movo-test-only.aab within seven days. Treat the artifact as public. The disposable key is deleted and differs on every run. The bundle cannot update a Play installation or be used for Play upload. Android needs APKs generated from the bundle for direct device testing.
3. For Play, verify external uploads and reservations, obtain the signed candidate review and meet the version preflight requirements in [the signed history guide](2026-12-17-play-signed-history.md). Select Play signing explicitly. Source-pinned and seasonal requests, including Owner Console automation, continue to select the protected Play job. A failed review stops the job. There is no fallback or automatic Play publication.

## Scope and checks

- .github/workflows/google-play-release.yml reuses the disposable signing job, validates the exact test version, verifies the signer and retains one AAB on main manual requests only. PRs retain no test bundle. The test job cannot access the protected environment and references no secrets.
- scripts/app-icons/play-version-preflight.cjs ignores only well-formed test titles for the version floor. Real Play builds still count and unknown titles block release. scripts/app-icons/play-version-workflow.test.cjs covers isolation and history. No app, account, schema, review records or credential changes.
- Both regression cases failed before the fix. On Node 26.15.0, 64 focused checks and 2,458 Jest tests passed. The optimized web build, bundled sign-in check, Capacitor sync, Android toolchain pins and both host Java suites passed. Local GitHub expression checks covered 32 dispatch combinations and the actual validation step passed nine valid and invalid input checks. Hosted Gradle, artifact download and independent review remain pending. No Play signing or upload performed.
- To roll back, disable the manual test route and restore the previous input form and job conditions. Keep recognition of successful test titles in history so they cannot block future Play preflights.

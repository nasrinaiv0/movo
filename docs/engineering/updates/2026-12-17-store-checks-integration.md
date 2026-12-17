# Reconcile Android test and store signing · 2026-12-17

PR #480 merged to main at `b0ea3044c937303d6e6ed078a8524ab9bbcf9ecd` while [PR #481](https://github.com/nasrinaiv0/movo/pull/481) ran. Both changed the signed job condition in `.github/workflows/google-play-release.yml` and appended to `docs/PR_PROGRESS.md`. Retain both records. Preserve #480's README, implementation record, version history script and workflow tests.

On manual main runs, entering only a version requests #480's disposable test key and downloadable test artifact. The signed job requires the canonical repository, a main dispatch, and either explicit Play signing, a source SHA or seasonal artwork. Version and evidence checks remain. Both jobs inspect AAB native libraries before signature verification. No store key is used by the disposable job.

Tested a combined tree and compared the integrated workflow byte-for-byte. The Play version, release CI and Android auth subset passed 44 checks. Reran the [full release command](2026-12-17-store-checks.md) including #480's two additional tests. All 129 passed. `python3 scripts/test_android_bundle.py` passed three tests. Apple packaging, iOS source checks, metadata lint and whitespace checks passed. No changes to the tested app or dependencies. The first head passed both hosted PostgreSQL versions. Recheck CI and obtain a new candidate fingerprint after integration.

Keep store distribution on hold pending the [release evidence](2026-12-17-store-checks.md). No remote environment, store or database changes. Roll back the PR as a unit against main, keeping #480's test-only isolation. Never reuse a previously signed manifest for changed source.

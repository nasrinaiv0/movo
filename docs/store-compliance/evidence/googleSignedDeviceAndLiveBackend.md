# Android signed acceptance

> **Snapshot of 18 December 2026.** This describes commit 26d01f9 and is kept as a record. "Pending" below was the state on that day. The current decisions are in the [Apple register](../../app-store/submission-evidence.json) and the [store register](../evidence.json).

**Pending review** · MOVO · 18 December 2026 · [Source inspected](https://github.com/nasrinaiv0/movo/commit/26d01f9e0112a7d48a0c75105956e2171c70de2f)

## Findings

Submission stage. The [native job](https://github.com/nasrinaiv0/movo/actions/runs/50371926800) passed on the inspected revision. The isolated Android test build uses its own application suffix. A disposable test bundle cannot validate production identity, Play Integrity or live backend enforcement.

## Source material

- [android/app/build.gradle](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/android/app/build.gradle)
- [.github/workflows/android-build.yml](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/.github/workflows/android-build.yml)
- [scripts/validate-android-auth-config.cjs](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/scripts/validate-android-auth-config.cjs)

## Evidence still required

Record authorized Play-distributed test results on phone, tablet, foldable and Wear where supported. Include artifact identity, runtime permissions, sign-in, backend authorization, sync, offline recovery, deletion, restart, accessibility and device integrity. Use fictional data and redact identifiers.

Before approval, replace this section with a redacted record of the check, its date, the responsible party, scope, result and remaining limitations. Keep private contracts, personal data and credentials outside this public repository.

# Android binary and Wear OS

> **Snapshot of 18 December 2026.** This describes commit 26d01f9 and is kept as a record. "Pending" below was the state on that day. The current decisions are in the [Apple register](../../app-store/submission-evidence.json) and the [store register](../evidence.json).

**Pending review** · MOVO · 18 December 2026 · [Source inspected](https://github.com/nasrinaiv0/movo/commit/26d01f9e0112a7d48a0c75105956e2171c70de2f)

## Findings

Submission stage. The project declares API 36 for compile and target, minimum API 24 for the phone, version name 1.0 and the same application ID for the Wear companion. Twelve local wearable source checks passed. [Test AAB v14](https://github.com/nasrinaiv0/movo/actions/runs/50381322992) verified its disposable signer, base package and 1,686 packaged web assets against the inspected revision.

Test bundle SHA-256 was `70afbcca3f61096235cf5ea08b1bd8169fe71be40d57ccd88a59702d4f1bc8e4`. This is a file digest, not a certificate fingerprint.

## Source material

- [android/variables.gradle](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/android/variables.gradle)
- [android/app/build.gradle](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/android/app/build.gradle)
- [android/wear/build.gradle](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/android/wear/build.gradle)
- [scripts/check_play_bundle.py](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/scripts/check_play_bundle.py)
- [scripts/test-wearable-contract.py](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/scripts/test-wearable-contract.py)

## Evidence still required

Verify the final Play-signed distribution, release manifest, supported ABIs, page-size compatibility, target APIs, R8 behavior and Watch inclusion. Exercise pairing, offline handoff, deep links and entitlement checks across approved devices. Record the actual versions and artifact digest.

Before approval, replace this section with a redacted record of the check, its date, the responsible party, scope, result and remaining limitations. Keep private contracts, personal data and credentials outside this public repository.

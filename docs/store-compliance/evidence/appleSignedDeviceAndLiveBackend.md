# Apple signed acceptance

> **Snapshot of 18 December 2026.** This describes commit 26d01f9 and is kept as a record. "Pending" below was the state on that day. The current decisions are in the [Apple register](../../app-store/submission-evidence.json) and the [store register](../evidence.json).

**Pending review** · MOVO · 18 December 2026 · [Source inspected](https://github.com/nasrinaiv0/movo/commit/26d01f9e0112a7d48a0c75105956e2171c70de2f)

## Findings

Submission stage. [Post-merge iOS checks](https://github.com/nasrinaiv0/movo/actions/runs/50371926791) passed four simulator tests each on iPhone and iPad. The original-only build included the cloud connection. No App Store distribution archive or live device acceptance was achieved by those tests.

## Source material

- [ios/App/UITests/MOVOAcceptance.swift](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/ios/App/UITests/MOVOAcceptance.swift)
- [scripts/check-bundled-cloud-config.cjs](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/scripts/check-bundled-cloud-config.cjs)
- [docs/app-store/GITHUB_IPA_RELEASE.md](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/docs/app-store/GITHUB_IPA_RELEASE.md)

## Evidence still required

Provide authorized signed-device results including iPhone, iPad and Watch, artifact identity, OS versions, authentication, sync, offline recovery, owner boundaries, device integrity, deletion and accessibility. Reconcile with the Apple submission register before delivery.

Before approval, replace this section with a redacted record of the check, its date, the responsible party, scope, result and remaining limitations. Keep private contracts, personal data and credentials outside this public repository.

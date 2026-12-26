# Independent review and candidate integrity

> **Snapshot of 18 December 2026.** This describes commit 26d01f9 and is kept as a record. "Pending" below was the state on that day. The current decisions are in the [Apple register](../../app-store/submission-evidence.json) and the [store register](../evidence.json).

**Pending review** · MOVO · 18 December 2026 · [Source inspected](https://github.com/nasrinaiv0/movo/commit/26d01f9e0112a7d48a0c75105956e2171c70de2f)

## Findings

The last inspected application source is linked above. The candidate digest for this documentation branch is in the adjacent register and can be recomputed with `node scripts/check-store-compliance.cjs --fingerprint`. The verifier validates the exact manifest bytes with the independent public Ed25519 key. The source fingerprint, manifest hash and commit ID are distinct values.

Local testing passed 64 release checks, 11 reviewer-tool and moderation checks, and 68 consent, deletion and purchase tests. None constitutes independent approval.

## Source material

- [scripts/check-store-compliance.cjs](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/scripts/check-store-compliance.cjs)
- [scripts/store-compliance-attestation.cjs](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/scripts/store-compliance-attestation.cjs)
- [docs/store-compliance/IPHONE_REVIEW.md](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/docs/store-compliance/IPHONE_REVIEW.md)

## Evidence still required

An authorized reviewer independent of implementation must inspect the diff, legitimate supporting records, current CI and outstanding issues. Document scope, reviewer role, date, exceptions and disposition. Verify the final fingerprint, finalize all applicable rows, and sign the final register offline. Store only the detached public signature in the repository. Never record the private key or backup here.

Before approval, replace this section with a redacted record of the check, its date, the responsible party, scope, result and remaining limitations. Keep private contracts, personal data and credentials outside this public repository.

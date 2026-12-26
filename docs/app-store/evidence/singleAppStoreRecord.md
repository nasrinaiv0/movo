# Apple · One application record

> **Snapshot of 18 December 2026.** This describes commit 26d01f9 and is kept as a record. "Pending" below was the state on that day. The current decisions are in the [Apple register](../submission-evidence.json) and the [store register](../../store-compliance/evidence.json).

**Pending review** · MOVO · 18 December 2026 · [Source inspected](https://github.com/nasrinaiv0/movo/commit/26d01f9e0112a7d48a0c75105956e2171c70de2f)

## Findings

The Xcode project declares the phone and tablet app `com.nasrinai.movo` and the companion `com.nasrinai.movo.watchkitapp`. The Watch companion points to the same parent ID. The UI acceptance target is simulator-only. The marketing version in the project is 1.0. The local iOS source release check passed. No App Store Connect account was queried.

## Source material

- [ios/App/App.xcodeproj/project.pbxproj](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/ios/App/App.xcodeproj/project.pbxproj)
- [scripts/check-ios-release-readiness.cjs](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/scripts/check-ios-release-readiness.cjs)
- [scripts/apple-release/connect.cjs](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/scripts/apple-release/connect.cjs)

## Evidence still required

Confirm the exact application record in App Store Connect, including developer team, bundle ID and embedded companion. Document the result of a duplicate listing check and verify the proposed build number against uploaded and pending builds. Record only a public-safe reference to the console check.

Before approval, replace this section with a redacted record of the check, its date, the responsible party, scope, result and remaining limitations. Keep private contracts, personal data and credentials outside this public repository.

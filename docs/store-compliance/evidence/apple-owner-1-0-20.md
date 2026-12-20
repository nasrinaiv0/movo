# MOVO owner approval for iOS 1.0, build 1.0.20

The **MOVO project owner** confirmed completion and approval of all seven areas on **2026-12-20**. No exceptions were communicated. This redacted record covers the Apple release discussed with the owner. It contains no private correspondence, contracts, accounts or credentials.

| Owner decision | Status | Scope and supporting records |
| --- | --- | --- |
| Reviewer and date | Complete | MOVO project owner, 2026-12-20. Codex transcribed the decision. |
| Reviewed build | Complete | [cf7a082](https://github.com/nasrinaiv0/movo/commit/cf7a082c414cac23f500d3440e028bf024f45a69) includes the shared Apple environment and optional delivery in #506. [Run 21](https://github.com/nasrinaiv0/movo/actions/runs/50598874352/job/156129037244) signed and validated the iPhone + Apple Watch package. |
| Identity and rights | Complete | The decision covers the MOVO name, artwork, fonts, SDKs and market data. See the [iOS asset policy](../../app-store/APP_REVIEW_PACKET.md), [notices](../../../public/third-party-notices.txt) and [provider inventory](../PROVIDER_AND_PRIVACY_REVIEW.md). Private agreements and provider entitlements are outside this summary. |
| Legal and privacy | Complete | [Terms](../../../public/terms.html), [Privacy Policy](../../../public/privacy.html), [deletion](../../../public/account-deletion.html), [moderation](../MODERATION_OPERATIONS.md), AI consent, 18+ and financial declarations and distribution territories. No territory list or deletion test transcript is attached. |
| Apple setup | Complete | The decision covers the app record, listing, screenshots, reviewer access, agreements, privacy labels and export obligations. See the [Apple record](../../app-store/evidence/owner-1-0-20.md). |
| Device tests | Complete | The owner included device, live backend and companion testing in the confirmation. The [signed build log](https://github.com/nasrinaiv0/movo/actions/runs/50598874352/job/156129037244) establishes package checks. Physical devices, OS versions and dated results are outside the log. |
| Purchases | Complete | The owner included purchase, restore, renewal, cancellation and expiration. [Verification](../../../api/lib/purchaseVerification.js) and [notifications](../../../api/purchases/apple-notifications.js) document implementation. No transaction outcomes or exceptions are inferred. |

## Scope of the decision

- Bundle `com.nasrinai.movo`, App Store Connect ID `6848014802`.
- Git source fingerprint `64e4ec1a950df6a1e4cc81634f98d3b82ed4ed066e9c214e2b8467e69a88a0a9`.
- Reported IPA SHA-256 `42bca7bb002ed30010ef42d934919c4661fa6b93b278512088b4301a342c5f76`.

The [delivery job](https://github.com/nasrinaiv0/movo/actions/runs/50598874352/job/156131164476) stopped before upload. This approval applies to the owner's review of the listed build. It grants no merge, signing, delivery or submission authority and records no decision by Apple. The internal-only export in #507 requires a fresh build. Keep independent evidence for any public distribution candidate.

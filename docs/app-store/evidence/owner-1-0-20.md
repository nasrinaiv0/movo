# Apple owner decision for MOVO 1.0.20

The MOVO project owner confirmed all five Apple review topics on 2026-12-20 as part of the [seven completed owner decisions](../../store-compliance/evidence/apple-owner-1-0-20.md). The decision applies to [cf7a082](https://github.com/nasrinaiv0/movo/commit/cf7a082c414cac23f500d3440e028bf024f45a69).

| Topic | Owner approval | Repository evidence |
| --- | --- | --- |
| Name and trademark | Complete | MOVO and the [app review packet](../APP_REVIEW_PACKET.md). |
| Assets and licenses | Complete | The [packaging checks](../../../scripts/check-app-store-rights.cjs) apply the original-only policy and require license notices. |
| Single app record | Complete | [Run 21](https://github.com/nasrinaiv0/movo/actions/runs/50598874352) used app ID 6848014802 for com.nasrinai.movo with the companion. |
| Listing and screenshots | Complete | [Listing copy](../../store-compliance/metadata.json) and the [privacy manifest](../../../ios/App/App/PrivacyInfo.xcprivacy) describe the candidate. The live listing, agreements and access settings remain in App Store Connect. |
| Signed device and live backend | Complete | [The build log](https://github.com/nasrinaiv0/movo/actions/runs/50598874352/job/156129037244) records signing and package validation. No physical test results are copied here. |

The [encrypted vault](../../../src/lib/financeVault.js) uses XChaCha20-Poly1305. No export classification, exemption, document number, Apple acceptance or tester availability is inferred from the owner decision. Preserve the existing encryption and public release checks.

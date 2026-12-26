# MOVO production review packet

> **Snapshot of 18 December 2026.** This describes commit 26d01f9 and is kept as a record. "Pending" below was the state on that day. The current decisions are in the [Apple register](../app-store/submission-evidence.json) and the [store register](evidence.json).

**Pending independent review · 18 December 2026**

[Apple](https://github.com/nasrinaiv0/movo/actions/runs/50381948837) and [Google Play](https://github.com/nasrinaiv0/movo/actions/runs/50381986352) stopped before signing on [26d01f9](https://github.com/nasrinaiv0/movo/commit/26d01f9e0112a7d48a0c75105956e2171c70de2f). The checks below describe the inspected app and identify missing decisions. The production workflows still require separate authorization.

## Work in this order

1. **Owner and rights holders** — Resolve the four Apple rights records first. Correct the published support URL, which returned HTTP 404 during these checks. Confirm the actual console listings, licenses and territory choices. Record public-safe conclusions in the [Apple register](../app-store/submission-evidence.json) and related files. Apple rights files change the candidate fingerprint.
2. **Release administrator** — Check [GitHub environments](https://github.com/nasrinaiv0/movo/settings/environments). Both jobs reported a missing `MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY`. Verify existing custody before registering only the independently verified public Ed25519 PEM in both release environments. Never paste credentials into a PR. In `google-play-release`, set the missing variable `PLAY_UPLOAD_CERT_SHA256` from the Play Console **upload key** certificate. Use 64 hex digits with no separators. The test bundle hash is unrelated.
3. **Review owners** — Complete the nine shared records plus the two for each target store. Replace each pending note with the real finding and supporting references. Do not mark a record reviewed while its evidence remains unresolved. Keep originals containing confidential terms or personal data in approved private storage.
4. **Independent reviewer** — Inspect the final candidate and the underlying records. Use [Phase 1](https://github.com/nasrinaiv0/movo/actions/workflows/phase1-ci.yml) after all candidate changes. Confirm its fingerprint against the approved revision and rehash any changed evidence files. Use the fresh unsigned worksheet to fill the [store register](evidence.json) with genuine reviewer identities, dates, paths and SHA-256 values. Never copy pending rows over existing approvals.
5. **Reviewer and release administrator** — Follow the [offline signing instructions](IPHONE_REVIEW.md). Sign the final register bytes after review and add the detached signature at `docs/store-compliance/evidence/manifest.sig`. Any edit to the register requires a new signature. Recheck Play version history and time-sensitive settings. Confirm all CI checks on the merged commit before an authorized production dispatch.

No private signing key, keystore, password, backup, credential, customer data or unredacted contract belongs here. Keep all records pending until their named checks are completed. A valid hash identifies file contents only.

## Apple rights before signing

| Review record | Register field |
| --- | --- |
| [Apple · Name and trademark](../app-store/evidence/nameAndTrademark.md) | `nameAndTrademark` |
| [Apple · Asset and software rights](../app-store/evidence/originalAssetsAndLicenses.md) | `originalAssetsAndLicenses` |
| [Apple · One application record](../app-store/evidence/singleAppStoreRecord.md) | `singleAppStoreRecord` |
| [Apple · Listing and screenshots](../app-store/evidence/storeMetadataAndScreenshots.md) | `storeMetadataAndScreenshots` |

## Both stores before signing

| Review record | Register field |
| --- | --- |
| [Developer identity and product rights](evidence/identityRights.md) | `identityRights` |
| [Commercial assets and market data](evidence/commercialAssetsAndMarketData.md) | `commercialAssetsAndMarketData` |
| [Legal disclosures and privacy](evidence/legalAndPrivacy.md) | `legalAndPrivacy` |
| [Age and financial declarations](evidence/ageAndFinancialDeclarations.md) | `ageAndFinancialDeclarations` |
| [Messaging safety, moderation and AI consent](evidence/moderationAndAIConsent.md) | `moderationAndAIConsent` |
| [Account deletion and retention](evidence/accountDeletion.md) | `accountDeletion` |
| [Territories and localization](evidence/internationalAvailability.md) | `internationalAvailability` |
| [Listing accuracy and reviewer access](evidence/metadataAndReviewAccess.md) | `metadataAndReviewAccess` |
| [Independent review and candidate integrity](evidence/independentReview.md) | `independentReview` |

## Store-specific checks before signing

| Review record | Register field |
| --- | --- |
| [Apple privacy and export review](evidence/applePrivacyAndExport.md) | `applePrivacyAndExport` |
| [App Store Connect setup](evidence/appleStoreSetup.md) | `appleStoreSetup` |
| [Google Play Data safety and financial features](evidence/googleDataSafetyAndFinancial.md) | `googleDataSafetyAndFinancial` |
| [Play Console setup and upload identity](evidence/googleStoreSetup.md) | `googleStoreSetup` |

## After signing and before submission

| Review record | Register field |
| --- | --- |
| [Apple · Signed device and backend acceptance](../app-store/evidence/signedDeviceAndLiveBackend.md) | `signedDeviceAndLiveBackend` |
| [Android binary and Wear OS](evidence/androidBinaryAndWear.md) | `androidBinaryAndWear` |
| [Apple signed acceptance](evidence/appleSignedDeviceAndLiveBackend.md) | `appleSignedDeviceAndLiveBackend` |
| [Android signed acceptance](evidence/googleSignedDeviceAndLiveBackend.md) | `googleSignedDeviceAndLiveBackend` |
| [App Store purchase lifecycle](evidence/appleStorePurchaseLifecycle.md) | `appleStorePurchaseLifecycle` |
| [Google Play purchase lifecycle](evidence/googleStorePurchaseLifecycle.md) | `googleStorePurchaseLifecycle` |

## Verify from a clean checkout

Run `node scripts/check-store-compliance.cjs --fingerprint` and compare its result to the register. The commit SHA differs from this digest. The store evidence folder, store register and progress index are excluded from the digest. Changes to Apple records and all other source or documentation require a new fingerprint and review.

The two production checks use `node scripts/check-store-compliance.cjs apple upload` and `node scripts/check-store-compliance.cjs google upload`. A held result is expected while reviews or the signature are missing. Do not run a signing workflow just to check readiness.

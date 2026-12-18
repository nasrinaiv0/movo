# MOVO release checklist for one owner

[All five actions](../../README.md#build-for-apple-or-android) · [Check Production Readiness](https://github.com/nasrinaiv0/movo/actions/workflows/production-readiness.yml) · [Troubleshooting and audit](../engineering/updates/2026-12-18-solo-release.md)

## Start on iPhone

1. Open the readiness link in Safari after the workflow reaches main. If a control is missing, use **Request Desktop Website**. Select **Run workflow → main** and choose **apple**, **google** or **both**.
2. For Google or both, in [Play Console](https://play.google.com/console) select MOVO. Open **Protected with Play → App signing**. Scroll past previous signing keys to **Upload key** and tap **SHA-256 certificate fingerprint**. Paste that public fingerprint into the workflow field. Colons are accepted here. Workflow inputs can be visible to others. Never enter credentials.
3. Tap **Run workflow**, open the run and read **Summary**. Review each selected store and public support. If the job is waiting for environment approval, follow the existing reviewer rules. If a check failed before the summary, open the first red step. Fix the reported issue before starting a build.
4. For a quick test while production is held, use the [Android test bundle](https://github.com/nasrinaiv0/movo/actions/workflows/android-test-aab.yml) or [iOS simulators](https://github.com/nasrinaiv0/movo/actions/workflows/ios-build.yml) with defaults. Neither creates a store release.

## Resolve a hold

- **Main and CI** — Use a merged PR. Check [Actions](https://github.com/nasrinaiv0/movo/actions) on the same commit for Phase 1, finance on PostgreSQL 17.11 and 18, native Android, iPhone and iPad. Wait for pending jobs. Inspect failed tests before retrying. Retain main-only environments, administrator bypass disabled, required checks and existing reviewer protections.
- **Public support** — Open [MOVO support](https://movo.nasrinai.com/support.html) while signed out. Confirm help and the contact link. If a stale deployment or app shell appears, arrange a separately approved web release. A preview alone cannot resolve this.
- **Apple** — Check [Apple settings](https://github.com/nasrinaiv0/movo/settings/environments/31181914152/edit). Confirm the team, App Store Connect API credentials and existing distribution identity. Follow [Apple setup](../app-store/GITHUB_IPA_RELEASE.md) for the accepted key or certificate pair. Never rotate keys to resolve a missing setting. Complete all four [Apple rights records](../app-store/submission-evidence.json) first. Document name and mark authority, asset and software licenses, one listing with phone and Watch identity, and accurate metadata and screenshots.
- **Google** — In [Play settings](https://github.com/nasrinaiv0/movo/settings/environments/26795284567/edit), save the upload fingerprint in variable `PLAY_UPLOAD_CERT_SHA256` as 64 hex digits without separators. Compare it with a fresh copy from Play Console. Confirm the four existing upload secrets, `REACT_APP_SUPABASE_URL` variable and `REACT_APP_SUPABASE_ANON_KEY` secret. A mismatch requires checking the selected app, upload identity and custodian. Avoid **Request reset**. Production checks the actual certificate and signed bundle again.
- **Play history** — Check uploads and reservations across all tracks, drafts, manual records and companion builds. Within 24 hours of release, record the real highest code and verification time in the signed Google review or use the [configured Play history path](../engineering/updates/2026-12-18-mobile-release-verification.md#owner-actions-before-signing). Existing configured checks still apply. The variables are `MOVO_PLAY_VERSION_FLOOR` and `MOVO_PLAY_VERSION_VERIFIED_AT` in UTC Unix seconds. Edit mode also needs the edit ID and verifier secret. Readiness cannot grant a future dispatch approval. Never rerun to guess a higher code.
- **Independent review** — Check the name `MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY` in both environments and [inherited settings](https://github.com/nasrinaiv0/movo/settings/secrets/actions). Confirm custody before any setup. An independent reviewer must verify the evidence and sign the exact final register offline. Follow the [iPhone instructions](IPHONE_REVIEW.md). Keep private keys, backups and original agreements out of GitHub and chat.

## Before authorizing a build

- [ ] Check console identity, agreements, content licenses, commercial data rights, countries, age declarations, support, privacy and account deletion. Reconcile actual SDKs, AI consent, safety reporting, purchases and reviewer access with both listings. Use the [full evidence checklist](README.md).
- [ ] Finalize source and Apple rights. Run [Phase 1](https://github.com/nasrinaiv0/movo/actions/workflows/phase1-ci.yml) again for a fresh worksheet. Recompute the candidate after changes, including ordinary documentation. An earlier PR's worksheet can be stale. Never overwrite approved records with pending rows.
- [ ] Have the reviewer validate the nine shared and two applicable store records, hashes, dates and candidate. Add their detached signature at `docs/store-compliance/evidence/manifest.sig`. Changes to the register require another signature. Verify on the final merged revision.
- [ ] Recheck readiness. Record the approved commit, store, build number or proposed version code, intended distribution and owner decision privately. Confirm public repository artifact visibility. Authorize the specific build separately.
- [ ] Apple requires an unused build number above pending uploads. Google checks version history again. Readiness does not open the keystore, contact either store, reserve versions, issue certificates, test credentials or authorize distribution.
- [ ] After signing, verify the actual binary and test on required devices with fictional accounts. Complete purchase, restore, deletion and backend checks and the applicable submission evidence. Obtain separate approval for TestFlight, Play upload and public submission.

## Which requirements come from where?

| Source | Obligations |
| --- | --- |
| [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) and [App Store Connect](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/) | Valid identifiers, signing and build metadata, accurate listings, rights, working support, privacy and applicable deletion, content, payment and export requirements. Confirm current SDK and account conditions in the console. |
| [Google Play policies](https://play.google.com/about/developer-content-policy/), [app signing](https://developer.android.com/studio/publish/app-signing) and [versioning](https://developer.android.com/studio/publish/versioning) | Correct upload identity, acceptable version codes, target API and testing eligibility, rights, accurate Data safety, deletion, audience, financial features, billing and content declarations as applicable. Confirm current console requirements for this account. |
| MOVO controls | GitHub branch and environment rules, exact CI, evidence files, Ed25519 reviewer signature, 24-hour Play history check, fingerprint variable format, additional asset restrictions and physical acceptance records. The stores do not prescribe these particular GitHub workflows or the MOVO reviewer key. |

## Solo-owner proposal awaiting a separate decision

The owner can already maintain listings, collect proof, run tests, check readiness and authorize individual releases. A GitHub environment with no required reviewer still requires MOVO's independent evidence signature. Being the only developer does not authorize self-attestation.

**Proposed scope.** Let the owner formally attest to firsthand account, listing, version and asset inventory facts with dated references. Keep a distinct reviewer for independent verification, privacy and safety review, rights exceptions, signer custody and the final signature. A qualified external reviewer can serve without joining the development team. Keep an audit trail of what was reviewed, the exact digest, exceptions and expiry. Stop if evidence is incomplete or custody is uncertain.

**Decision required.** Approve or reject that division of responsibility before implementing any new attestation type. Replacing independent approval with owner-only signing would require a separate explicit policy and security review of the threat model, compensating controls, trust anchors, review schema, Play approval path and rollback. Record residual risks and require a reviewed PR and negative tests before any change. This proposal grants no waiver or new signing authority. The existing verification rules remain active.

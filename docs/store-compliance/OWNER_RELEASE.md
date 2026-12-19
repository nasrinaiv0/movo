# Build and download MOVO

Open [Google Play](https://github.com/nasrinaiv0/movo/actions/workflows/google-play-release.yml) or [Apple](https://github.com/nasrinaiv0/movo/actions/workflows/apple-app-store-release.yml). Choose **Run workflow** on **main**, then **Download** in the successful run summary. Tap the ZIP in Files within seven days. Both can select the number automatically. A proposed Play code still has to exceed the verified history. Leave TestFlight disabled for build only.

[All builds](../../README.md#build-for-apple-or-android) · [Optional diagnostics](https://github.com/nasrinaiv0/movo/actions/workflows/production-readiness.yml)

## Only the app needs signing

Both **Run workflow** forms are empty. No worksheet, record, reviewer key or extra signature is needed for a download. GitHub checks the reviewed source, CI, store metadata and the existing platform credentials. The download itself gives no permission to upload or publish.

Before upload, review two topics with the people responsible for the release.

| Topic | What to check |
| --- | --- |
| Applicable store compliance records | Privacy, account deletion, age and financial declarations, export questions, Data safety and other applicable store forms. |
| Rights and licensing, where applicable | Rights to the name, artwork, code and market data. Resolve gaps or document why a license does not apply. |

The [optional notes](build-records.json) help track these reviews. The [iPhone guide](IPHONE_REVIEW.md) explains how to keep them. Missing or incomplete notes never block a download. Keep private originals offline. Review changes to the app, licenses and declarations before delivery.

## Resolve a hold

- **Main and CI** — Use a merged PR. Check [Actions](https://github.com/nasrinaiv0/movo/actions) on the same commit for Phase 1, finance on PostgreSQL 17.11 and 18, native Android, iPhone and iPad. Wait for pending jobs. Inspect failed tests before retrying. Retain main-only environments, administrator bypass disabled, required checks and existing reviewer protections.
- **Public support** — Open [MOVO support](https://movo.nasrinai.com/support.html) while signed out. Confirm help and the contact link. Vercel builds main after each merge. Check [Verify MOVO Production](https://github.com/nasrinaiv0/movo/actions/workflows/verify-production.yml) for that commit. If the build succeeded but the site is stale, check automatic domain assignment in Vercel Production.
- **Apple** — Check [Apple settings](https://github.com/nasrinaiv0/movo/settings/environments/31181914152/edit). Confirm the team, App Store Connect API credentials and existing distribution identity. Follow [Apple setup](../app-store/GITHUB_IPA_RELEASE.md) for the accepted key or certificate pair. Never rotate keys to resolve a missing setting. For TestFlight delivery, also complete the [Apple upload records](../app-store/submission-evidence.json) and the candidate checks below.
- **Google** — In [Play settings](https://github.com/nasrinaiv0/movo/settings/environments/26795284567/edit), save the upload fingerprint in variable `PLAY_UPLOAD_CERT_SHA256` as 64 hex digits or 32 colon-separated bytes. Both forms are checked against the existing keystore and signed AAB. Compare it with a fresh copy from Play Console. Confirm the four existing upload secrets, `REACT_APP_SUPABASE_URL` variable and `REACT_APP_SUPABASE_ANON_KEY` secret. A mismatch requires checking the selected app, upload identity and custodian. Avoid **Request reset**. Production checks the actual certificate and signed bundle again.
- **Play history** — Check every APK and AAB upload, track, draft, manual reservation and companion build. In **google-play-release** set `MOVO_PLAY_VERSION_FLOOR` to the highest verified code and `MOVO_PLAY_VERSION_VERIFIED_AT` to the actual verification time in UTC Unix seconds. Refresh within 24 hours of signing. Keep the approved `MOVO_PLAY_VERIFY_MODE`. Edit mode also requires `MOVO_PLAY_EDIT_ID` and the verifier service account secret. The automatic code must be unused and exceed all known bounds, up to 2,100,000,000. Never rerun to guess a higher code.
- **Independent Play approval** — Only an unpinned manual run without any configured version settings can use the existing independent approval path. A different authorized reviewer must confirm the real history and proposed code for that fresh dispatch. Source-pinned and seasonal builds require protected verification. No store document or readiness result can supply version history or approve a run.

Diagnostics can run with default inputs. To compare the configured pin with Play Console, paste only the public Upload key SHA-256. With the field empty, readiness checks the format and makes no claim of a match. Never enter credentials in workflow inputs. Use **Request Desktop Website** if Safari hides controls.

## Which requirements come from where?

| Source | Obligations |
| --- | --- |
| [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) and [App Store Connect](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/) | Valid identifiers, signing and build metadata, accurate listings, rights, working support, privacy and applicable deletion, content, payment and export requirements. Confirm current SDK and account conditions in the console. |
| [Google Play policies](https://play.google.com/about/developer-content-policy/), [app signing](https://developer.android.com/studio/publish/app-signing) and [versioning](https://developer.android.com/studio/publish/versioning) | Correct upload identity, acceptable version codes, target API and testing eligibility, rights, accurate Data safety, deletion, audience, financial features, billing and content declarations as applicable. Confirm current console requirements for this account. |
| MOVO controls | Protected GitHub environments, branch and CI checks, evidence paths and hashes, fresh Play history, the Play upload fingerprint, original asset restrictions and physical acceptance records. |

## Before delivery or submission

1. Follow the [record instructions](IPHONE_REVIEW.md) for the exact candidate. Check the eight common topics and two for each target store in [evidence.json](evidence.json). Schema 3 contains the substantive store checks only. Preserve any existing evidence privately and review it against the current candidate before reusing it. The Phase 1 worksheet starts pending.
2. Complete the [Apple rights checks](../app-store/GITHUB_IPA_RELEASE.md) before TestFlight. Keep the **apple-testflight** environment and its run-specific GitHub authorization. For a manual Play upload, run `node scripts/check-store-compliance.cjs google upload` on the clean reviewed candidate and obtain separate authorization.
3. Verify the store-signed app on devices. Complete purchase, restore, deletion, backend and applicable wearable checks. Run `node scripts/check-store-compliance.cjs apple submission` or `node scripts/check-store-compliance.cjs google submission` for the relevant store. Retain all other store and legal approvals.

A file hash detects changed bytes. It cannot establish who reviewed a record or whether its contents are accurate. Check the reviewer and underlying sources in the PR. Stop for uncertain custody, rights or disclosures. Never replace an Apple or Google key to resolve a records issue. Signed artifacts are visible to signed-in readers of this public repository.

# Build and download MOVO

Open [Google Play](https://github.com/nasrinaiv0/movo/actions/workflows/google-play-release.yml) or [Apple](https://github.com/nasrinaiv0/movo/actions/workflows/apple-app-store-release.yml). Choose **Run workflow** on **main**, then **Download** in the successful run summary. Tap the ZIP in Files within seven days. Both choose the version code or build number automatically. Leave TestFlight disabled for build only.

[All builds](../../README.md#build-for-apple-or-android) · [Optional diagnostics](https://github.com/nasrinaiv0/movo/actions/workflows/production-readiness.yml)

## Two records for a production download

| Record | Apple | Google Play |
| --- | --- | --- |
| Store compliance records | Applicable declarations required | Applicable declarations required |
| Rights and licensing | Required where applicable | Required where applicable |

Review the declarations that apply to the app, including privacy, deletion, age, financial features and export or Data safety information. Confirm the rights to the name, artwork, code and market data. If a particular license is unnecessary, document why. Leave anything uncertain pending.

Keep private originals offline. In a reviewed PR, save only safe, redacted summaries under `docs/store-compliance/evidence/`. In [build-records.json](build-records.json), fill each applicable store's two entries with the real reviewer, review date (YYYY-MM-DD), repository path and lowercase SHA-256 of the exact file. On iPhone use Shortcuts → Select File → Generate Hash (SHA-256) → Show Result. Set the status to `reviewed` only after checking the facts. Both platforms can reference the same file when it covers both.

Reuse current records across unrelated fixes. Review them again whenever the app, declarations, agreements or rights change. MOVO checks the date, path and file hash. Only the reviewer can confirm the content is accurate. Downloading a signed file grants no permission to submit it.

## Resolve a hold

- **Main and CI** — Use a merged PR. Check [Actions](https://github.com/nasrinaiv0/movo/actions) on the same commit for Phase 1, finance on PostgreSQL 17.11 and 18, native Android, iPhone and iPad. Wait for pending jobs. Inspect failed tests before retrying. Retain main-only environments, administrator bypass disabled, required checks and existing reviewer protections.
- **Public support** — Open [MOVO support](https://movo.nasrinai.com/support.html) while signed out. Confirm help and the contact link. Vercel builds main after each merge. Check [Verify MOVO Production](https://github.com/nasrinaiv0/movo/actions/workflows/verify-production.yml) for that commit. If the build succeeded but the site is stale, check automatic domain assignment in Vercel Production.
- **Apple** — Check [Apple settings](https://github.com/nasrinaiv0/movo/settings/environments/31181914152/edit). Confirm the team, App Store Connect API credentials and existing distribution identity. Follow [Apple setup](../app-store/GITHUB_IPA_RELEASE.md) for the accepted key or certificate pair. Never rotate keys to resolve a missing setting. For TestFlight delivery, also complete the [Apple upload records](../app-store/submission-evidence.json) and signed review.
- **Google** — In [Play settings](https://github.com/nasrinaiv0/movo/settings/environments/26795284567/edit), save the upload fingerprint in variable `PLAY_UPLOAD_CERT_SHA256` as 64 hex digits without separators. Compare it with a fresh copy from Play Console. Confirm the four existing upload secrets, `REACT_APP_SUPABASE_URL` variable and `REACT_APP_SUPABASE_ANON_KEY` secret. A mismatch requires checking the selected app, upload identity and custodian. Avoid **Request reset**. Production checks the actual certificate and signed bundle again.
- **Play history** — Check uploads and reservations across all tracks, drafts, manual records and companion builds. Within 24 hours of release, record the real highest code and verification time in protected variables or use the [configured Play history path](../engineering/updates/2026-12-18-mobile-release-verification.md#owner-actions-before-signing). Existing configured checks still apply. The variables are `MOVO_PLAY_VERSION_FLOOR` and `MOVO_PLAY_VERSION_VERIFIED_AT` in UTC Unix seconds. Edit mode also needs the edit ID and verifier secret. Readiness cannot grant a future dispatch approval. Never rerun to guess a higher code.
Diagnostics can compare the public Upload key SHA-256 directly with the configured pin. Paste only that public fingerprint, with or without colons. Never enter credentials in workflow inputs. Use **Request Desktop Website** if Safari hides controls.

## Which requirements come from where?

| Source | Obligations |
| --- | --- |
| [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) and [App Store Connect](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/) | Valid identifiers, signing and build metadata, accurate listings, rights, working support, privacy and applicable deletion, content, payment and export requirements. Confirm current SDK and account conditions in the console. |
| [Google Play policies](https://play.google.com/about/developer-content-policy/), [app signing](https://developer.android.com/studio/publish/app-signing) and [versioning](https://developer.android.com/studio/publish/versioning) | Correct upload identity, acceptable version codes, target API and testing eligibility, rights, accurate Data safety, deletion, audience, financial features, billing and content declarations as applicable. Confirm current console requirements for this account. |
| MOVO controls | GitHub branch and environment rules, exact CI, evidence files, Ed25519 reviewer signature, 24-hour Play history check, fingerprint variable format, additional asset restrictions and physical acceptance records. The stores do not prescribe these particular GitHub workflows or the MOVO reviewer key. |

## Before delivery or submission

The owner authorized this MOVO policy on 19 December 2026. The signed review covers upload and submission. Manual store uploads outside GitHub require you to verify the same conditions yourself. No release has been approved. You can perform this review yourself. If a license, law, account rule or existing GitHub protection requires another party, obtain that approval too.

1. **Once per owner key** — Follow the [iPhone setup](IPHONE_REVIEW.md). Keep the private review key offline. Register only its public part as `MOVO_OWNER_REVIEW_PUBLIC_KEY` in **apple-testflight** for Apple delivery or **google-play-release** for signed Play history. This is a separate key from your Play upload key and Apple distribution identity.
2. **For each candidate** — Get the Phase 1 worksheet. Check the eight common topics against original records, plus the two topics for each store you intend to use. Resolve discrepancies before signing. In a redacted `ownerReview.md` record the scope, candidate, review date, supporting references, limitations and decision. Keep sensitive originals private. In schema 2 use `ownerReview` with reviewer `nasrinaiv0`, real date, evidence path and hash. Leave unrelated and unverified items pending. The worksheet grants no approval.
3. **Optional signed Play history** — Use this only if relying on the signed register for version history. Include both decimal strings under `reviews.googleStoreSetup.playHistory` as described in the [record instructions](IPHONE_REVIEW.md#5--prepare-records-without-a-production-run). This avoids relying on a second person's dispatch approval. Refresh and sign again if stale. Configured provider and version checks still apply. Never approve your own run as a second person.
4. **Sign once for the reviewed stores** — Check the exact register and candidate, sign offline and add the detached signature in the evidence PR. Keep the public record free of private information. Wait for review, a separately authorized merge and green checks on main.

After building, verify the signed binary on devices and complete purchase, restore, deletion and backend tests for submission. TestFlight, Play upload and public submission need separate approval. Signed artifacts are visible to signed-in readers of this public repository.

## Custody and fallback

One person now verifies and signs the claims. A mistake or compromise can affect both stores. Keep a separate custody log, verify the fingerprint out of band and repeat the review after source changes. Stop for uncertain ownership, legal questions, unsupported claims or a lost key. Suspend both builds and obtain explicit authorization before replacing any key.

The independent route remains available with schema 1, `independentReview` and the independent signer's `MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY`. Never register the same key under both names. A switch requires a fresh review and signature. Mixed roles, unknown versions and missing keys block verification. No fallback on failure. See the [policy and security review](../engineering/updates/2026-12-19-owner-review.md).

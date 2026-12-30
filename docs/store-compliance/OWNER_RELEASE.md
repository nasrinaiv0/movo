# Build and download MOVO

Open [Google Play](https://github.com/nasrinaiv0/movo/actions/workflows/google-play-release.yml) or [Apple](https://github.com/nasrinaiv0/movo/actions/workflows/apple-app-store-release.yml). Choose **Run workflow** on **main**, then **Download** in the successful run summary. Tap the ZIP in Files within seven days. Both select the number automatically. No setup is needed when the existing credentials and public app settings are in place. For an Apple download, keep **Download IPA only** selected.

[All builds](../../README.md#build-for-apple-or-android) · [Optional diagnostics](https://github.com/nasrinaiv0/movo/actions/workflows/production-readiness.yml)

For Android, **Download AAB only** is the only distribution option. You can keep the default. To start the same download from GitHub CLI on reviewed main, run

```sh
gh workflow run google-play-release.yml --repo nasrinaiv0/movo --ref main -f 'distribution=Download AAB only'
```

The workflow rejects other distribution values before accessing the signing key. Download the resulting GitHub artifact and extract `app-release.aab`. The workflow cannot publish to Play.

## Only the app needs signing

Both production builds have defaults. On Apple, [Build target](../app-store/GITHUB_IPA_RELEASE.md#each-release) defaults to **iPhone + iPad + Duo + Apple Watch**. **iPhone + iPad + Duo** needs just the iOS app profile. The **(test only)** choices check the selected devices on the simulator without a signing environment or a downloadable IPA.

For either iPhone choice, **Reuse existing signing only** prevents certificate or profile creation and both Apple uploads for that run. No worksheet, record, reviewer key or extra signature is needed for a download. GitHub checks the reviewed source, CI, store metadata and the existing platform credentials. The download itself gives no permission to upload or publish.

Before upload, review two topics with the people responsible for the release.

| Topic | What to check |
| --- | --- |
| Applicable store compliance records | Privacy, account deletion, age and financial declarations, export questions, Data safety and other applicable store forms. |
| Rights and licensing, where applicable | Rights to the name, artwork, code and market data. Resolve gaps or document why a license does not apply. |

The [optional notes](build-records.json) help track these reviews. The [iPhone guide](IPHONE_REVIEW.md) explains how to keep them. Missing or incomplete notes never block a download. Keep private originals offline. Review changes to the app, licenses and declarations before delivery.

## Resolve a hold

Both workflows wait on Linux for pending checks on the selected main commit. Allow up to 150 minutes for the two simulator jobs and runner allocation. If GitHub still shows **Pending**, **Queued** or **In progress**, follow the linked check and leave the existing release running. A failed test or a change to main stops the release. The signing jobs check the results again before signing.

- **Simulator had no runner** — Open the linked [simulator run](https://github.com/nasrinaiv0/movo/actions/workflows/ios-build.yml). Confirm GitHub could not assign a Mac and the affected device ran zero steps. Once the run ends, select **Re-run job** on that device. If both devices received no runner, select **Re-run failed jobs**. A release already waiting for that run allows up to three two-minute checks for the retry to start within the existing 150 minutes. It never starts a retry itself. Avoid duplicate releases while it is running.
- **Release already stopped** — Inspect failed assertions and screenshots before retrying any tests. Wait for the iPhone, iPad and combined **build-ios** checks to pass for current `main`. Confirm the failed release stopped before signing or delivery. Then select **Run workflow** for a fresh AAB or IPA. Re-running an old release attempt cannot assign a fresh number.
- **Public distribution records pending** — A TestFlight upload can proceed while these records are pending. Before public submission, follow the [review order](IPHONE_REVIEW.md#prepare-delivery-or-submission-separately). Complete the Apple rights records first, then check the new source fingerprint and attach independent reviews.
- **Main and CI** — Use a merged PR. Check [Actions](https://github.com/nasrinaiv0/movo/actions) on the same commit for Phase 1, finance on PostgreSQL 17.11 and 18, native Android, iPhone and iPad. Wait for pending jobs. Inspect failed tests before retrying. Retain main-only environments, administrator bypass disabled, required checks and existing reviewer protections.
- **Public support** — Open [MOVO support](https://movo.nasrinai.com/support.html) while signed out. Confirm help and the contact link. Vercel builds main after each merge. Check [Verify MOVO Production](https://github.com/nasrinaiv0/movo/actions/workflows/verify-production.yml) for that commit. If the build succeeded but the site is stale, check automatic domain assignment in Vercel Production.
- **Apple** — Check [Apple settings](https://github.com/nasrinaiv0/movo/settings/environments/31181914152/edit). Confirm the team, App Store Connect API credentials and existing distribution identity. Follow [Apple setup](../app-store/GITHUB_IPA_RELEASE.md) for the accepted key or certificate pair. Never rotate keys to resolve a missing setting. For internal delivery, see [TestFlight Internal Only](../app-store/GITHUB_IPA_RELEASE.md#delivery-review).
- **Google** — The [Play environment](https://github.com/nasrinaiv0/movo/settings/environments/26795284567/edit) uses the same six settings as [November 30](https://github.com/nasrinaiv0/movo/actions/runs/46342869115/job/141598347608). Keep the existing `PLAY_UPLOAD_KEYSTORE_BASE64`, `PLAY_UPLOAD_KEY_ALIAS`, `PLAY_UPLOAD_STORE_PASSWORD`, `PLAY_UPLOAD_KEY_PASSWORD`, `REACT_APP_SUPABASE_URL` and `REACT_APP_SUPABASE_ANON_KEY`. Only the URL is a variable. The build reads the certificate from the selected alias and verifies every signed payload entry. There is no separate fingerprint setting.
- **Android numbers** — For a normal download GitHub uses the workflow run number. It checks a fresh main dispatch, positive integer range through 2,100,000,000 and prior successful signed builds, including seasonal builds. It rejects reruns and incomplete history. A seasonal request still binds its reserved code, source and artwork. No floor, timestamp, API account or reviewer entry is needed for a normal download. Use the diagnostics to investigate an unavailable history or a collision.

[Diagnostics](https://github.com/nasrinaiv0/movo/actions/workflows/production-readiness.yml) require no inputs. Never enter credentials in workflow inputs. Use **Request Desktop Website** if Safari hides controls.

## Before a Play upload

Compare the **upload certificate** SHA-256 in the download summary with the corresponding upload certificate in [Play Console](https://play.google.com/console). Play also shows a separate app signing certificate. Check the proposed code against every APK and AAB upload, track, draft, manual reservation and companion build. GitHub cannot see all these records. Only use a previously unused code above the verified high-water mark. If either check fails, hold the upload and reconcile the app, credentials or version history with the custodian. Do not reset the key or rerun to guess a higher code.

## Which requirements come from where?

| Source | Obligations |
| --- | --- |
| [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) and [App Store Connect](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/) | Valid identifiers, signing and build metadata, accurate listings, rights, working support, privacy and applicable deletion, content, payment and export requirements. Confirm current SDK and account conditions in the console. |
| [Google Play policies](https://play.google.com/about/developer-content-policy/), [app signing](https://developer.android.com/studio/publish/app-signing) and [versioning](https://developer.android.com/studio/publish/versioning) | Correct upload identity, acceptable version codes, target API and testing eligibility, rights, accurate Data safety, deletion, audience, financial features, billing and content declarations as applicable. Confirm current console requirements for this account. |
| MOVO controls | Protected GitHub environments, branch and CI checks, signed build history, payload verification and original asset restrictions. Before delivery, check applicable evidence, Play history and the registered certificate. Complete device acceptance before submission. |

## Internal TestFlight

From a new owner dispatch on main, choose **iPhone + iPad + Duo** or **iPhone + iPad + Duo + Apple Watch**. Choose **TestFlight Internal Build** and leave **Reuse existing signing only** unchecked. Check applicable rights, privacy and export obligations. The separate delivery job verifies and delivers the exact IPA. Apple may require encryption answers or documents before testing. See [delivery review](../app-store/GITHUB_IPA_RELEASE.md#delivery-review).

## Before delivery or submission

For TestFlight and later App Store selection, the configured owner selects **App Store Production Build** on current `main` and leaves **Reuse existing signing only** off. This uploads the verified signed IPA to Apple. **Check latest Apple build** reads processing, audience and export status. No option submits to App Review. An internal-only export requires a new production build.

The records below apply before public distribution or submission. They do not gate the protected TestFlight upload.

1. Follow the [record instructions](IPHONE_REVIEW.md) for the exact candidate. Check the eight common topics and two for each target store in [evidence.json](evidence.json). Schema 3 contains the substantive store checks only. Preserve any existing evidence privately and review it against the current candidate before reusing it. The Phase 1 worksheet starts pending.
2. Complete the [Apple public distribution checks](../app-store/GITHUB_IPA_RELEASE.md#public-distribution) before submitting the App Store eligible IPA for review. For a manual Play upload, run `node scripts/check-store-compliance.cjs google upload` on the clean reviewed candidate and obtain separate authorization.
3. Verify the store-signed app on devices. Complete purchase, restore, deletion, backend and applicable wearable checks. Run `node scripts/check-store-compliance.cjs apple submission` or `node scripts/check-store-compliance.cjs google submission` for the relevant store. Retain all other store and legal approvals.

A file hash detects changed bytes. It cannot establish who reviewed a record or whether its contents are accurate. Check the reviewer and underlying sources in the PR. Stop for uncertain custody, rights or disclosures. Never replace an Apple or Google key to resolve a records issue. Signed artifacts are visible to signed-in readers of this public repository.

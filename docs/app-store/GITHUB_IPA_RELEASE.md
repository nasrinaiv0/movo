# Build Apple Production IPA from an iPhone

[Open the workflow](https://github.com/nasrinaiv0/movo/actions/workflows/apple-app-store-release.yml) in Safari. Request Desktop Website if GitHub hides an admin control. GitHub supplies the Mac. No Xcode installation, local certificate export or manual encoding is needed.

The native Apple jobs select stable **Xcode 27.3 (27C47)** on `xcode-27`. The [Apple final release](https://developer.apple.com/news/releases/release-20261214h/) and the [GitHub image](https://github.com/actions/runner-images/blob/main/images/macos/xcode-27-arm64-Readme.md) both identify 27C47. The runner still names its folder Xcode_27.3_Release_Candidate.app. Only that precise folder with the final build and matching SDKs is accepted alongside regular stable paths. Minimum iOS remains 15. Check the selected SDKs in the run summary and the signed artifact’s `toolchain` in `manifest.json`. If the pinned installation disappears from the runner, verify the [runner inventory](https://github.com/actions/runner-images/blob/main/images/macos/xcode-27-arm64-Readme.md) before changing the pin. Delivery downloads and verifies the same IPA.

The upload job runs on the standard `macos-26-intel` image. [Apple supports altool for delivery](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/). The job checks for this tool before accessing Apple, then verifies the exact signed IPA, including the Xcode 27.3 and SDK stamps. It never rebuilds the app. Only native builds and signing use the shared `xcode-27` queue. The release lock still covers signing, delivery and the processing check.

The [Mobile Safari screenshot workflow](../../.github/workflows/frosted-header-simulator.yml) renders web pages on an iPhone simulator in the standard macOS 26 pool. Its two jobs check the base and proposed pages separately in light and dark modes. They have no signing credentials and use a separate queue from native iOS builds. The screenshot job logs its actual simulator SDK and runtime.

If Swift Package Manager reports a temporary network failure fetching the pinned Capacitor or Cordova archive, the unsigned target check or pre-signing resolver waits ten seconds and repeats the same command once. Checksum failures and compiler errors stop the job. No signing, export or delivery step is retried by this logic.

## Each release

Open **Actions → Build Apple Production IPA → Run workflow** and select **main**. Choose **Build target** or leave the existing default.

| Build target | What the run verifies |
| --- | --- |
| **iPhone + iPad + Duo + Apple Watch** (default) | A signed App Store IPA with `Payload/App.app/Watch/MOVOWatch.app`. Both apps must pass distribution signature, certificate, profile, identity and entitlement checks. |
| **iPhone + iPad + Duo** | A signed App Store IPA with `Payload/App.app` and no Watch payload. The iOS bundle ID, supported iOS devices, production App Attest and all iOS signature checks stay the same. No Watch registration or profile lookup. |
| **iPhone (test only)**, **iPad (test only)**, **Duo (test only)** | The same simulator checks as a pull request, for that device. The iPhone test also compiles the Apple Watch companion. No protected signing, IPA or upload. |
| **iPhone + iPad + Duo + Apple Watch (test only)** | All three device tests, with the Apple Watch companion compiled in the iPhone one. |
| **Apple Watch (test only)** | The existing MOVOWatch target builds for watchOS Simulator. The job checks the compiled app, platform, iPhone pairing and wearable privacy contract. MOVOWatch depends on MOVO for iPhone. No protected signing, archive, IPA, upload or standalone product. |

MOVO is one app for iPhone, iPad and iPhone Duo, so there is no signed build for a single device. Before 2026-12-22 the signed choices were called **iPhone + Apple Watch** and **iPhone only**. Their contents have not changed.

For a test, leave **Download IPA only** selected and tap **Run workflow** and read the result in **Summary**. The simulator product is discarded. A test does not exercise a paired Watch, live handoff or a physical device, and the Duo simulator stays closed. The signing option has no effect. A test runs beside a release instead of holding it up.

Choose the distribution on a fresh run of reviewed main.

| Distribution | Result | Xcode internal restriction |
| --- | --- | --- |
| **Download IPA only** (default) | Validate and retain the signed IPA. No delivery. | `false` |
| **TestFlight Internal Build** | Upload for internal testers. This build cannot be selected for App Review. | `true` |
| **App Store Production Build** | Upload the signed IPA to TestFlight, verify processing and check App Store eligibility for iOS 1.0. No submission. | `false` |
| **Check latest Apple build** | Read the latest build or pending upload for iOS 1.0. No signing or upload. | No export |

For both signed targets, **Check IPA request** verifies the reviewed main commit and store metadata on Linux. It waits for the required checks, including iPhone and iPad, before requesting a signing Mac. If a check fails, open the linked run and follow [Resolve a hold](../store-compliance/OWNER_RELEASE.md#resolve-a-hold). Both TestFlight options also require a clean checkout and the privacy, terms, support, deletion and license files. The protected job repeats the checks. Public distribution worksheets are separate from the TestFlight upload.

For testing and later App Review, choose **App Store Production Build**. A successful **Download IPA only** run never sends its artifact to Apple. Start a new run for delivery. The source check verifies the 1024×1024 MOVO icon. Both the signing and delivery jobs inspect the primary iPhone and iPad icon declarations and compiled PNGs. The signed artifact summary shows the source icon from that commit.

1. Both upload choices require the configured owner and **Reuse existing signing only** unchecked. The read-only check also requires the owner and a signed target selection. It checks the single MOVO record regardless of the selected companion or widgets. For CLI dispatches, replace the old upload checkbox with the exact `distribution` choice. A boolean upload value cannot identify an audience.
2. The workflow checks CI on the selected main commit and store metadata. It reads existing builds and pending uploads for this marketing version and checks GitHub for retained IPAs before choosing a number. The marketing version stays `1.0`. The minimum build is `1.0.34` after TestFlight 1.0.33. Apple history, pending uploads, the workflow counter and retained artifacts can raise it. The xcode-27 runner selects stable Xcode 27.3 (27C47) and verifies the builder identity and 27.3 device SDKs again in the exported application and any bundled Watch companion. The iOS readiness check scans native automation text and localizations before compilation. The archive check also inspects Xcode’s generated intent metadata before IPA export.
3. Check **Summary**. Under **Artifacts**, download **MOVO-iOS-Signed-IPA-…** within seven days. Tap the ZIP in Files for MOVO.ipa, MOVO.ipa.sha256 and manifest.json. Confirm the selected `buildTarget` and the exact bundle IDs in `signing.verified`. The filename uses a normalized counter so 42 and 42.0 collide. Compare the IPA with its checksum using Shortcuts → Select File → Generate Hash (SHA-256) → Show Result. Install processed builds through TestFlight.
4. For an upload, check the **delivery** job and [App Store Connect](https://appstoreconnect.apple.com/apps/6848014802/testflight/ios). Confirm processing and answer applicable encryption questions. Expect **Internal** only for internal testing. For production confirm the exact number is available in the Build picker for [iOS App Version 1.0](https://appstoreconnect.apple.com/apps/6848014802/distribution/ios/version/inflight). Keep selection and submission separate.

**Visibility.** Signed-in readers of this public repository can download retained artifacts. An IPA includes public signing certificates and embedded profiles. Confirm this policy before dispatch. Never include confidential data in the app.

## Home Screen widgets

**Include the Home Screen widgets** is off by default. Off, the build is exactly what it was before widgets existed. On, both signed targets also contain `PlugIns/MOVOWidgets.appex` (`com.nasrinai.movo.widgets`, iOS 17 or later, iPhone and iPad).

Do this once in [Apple Developer](https://developer.apple.com/account/resources/identifiers/list), as the Account Holder or an Admin, before the first run with the box ticked:

1. [Register an App Group](https://developer.apple.com/help/account/identifiers/register-an-app-group/) named `group.com.nasrinai.movo`.
2. Open the identifier `com.nasrinai.movo`, turn on [App Groups](https://developer.apple.com/help/account/identifiers/enable-app-capabilities/), tap **Configure**, select that group and save. Keep App Attest and everything else as it is.
3. [Register an App ID](https://developer.apple.com/help/account/identifiers/register-an-app-id/) for iOS with the explicit bundle ID `com.nasrinai.movo.widgets`. Turn on App Groups and select the same group. It needs nothing else.
4. Start the run with **Include the Home Screen widgets** ticked and **Reuse existing signing only** unticked, so that Apple can issue the two profiles.

Step 2 makes the current App profile invalid. The next signed run of any kind therefore needs **Reuse existing signing only** unticked, also without widgets. A build without widgets still signs after that: it accepts a profile that lists the group, and checks that the app itself does not use it.

The run stops before signing if App Groups is off for either identifier, and names the one to fix. It also stops if the finished app has a missing, extra or changed extension, another group, a Watch app that joined the group, missing translations or artwork, or an extension without its privacy manifest. `manifest.json` lists `widgetBundleId` and `appGroup`. The box does nothing for device tests and is refused there.

Install the first build with widgets over the existing app, not after deleting it, and check that sign-in, App Lock and saved records still open. To go back, run without the box: people's widgets disappear from the Home Screen and nothing else changes.

## Once per team

Open [Settings → Environments](https://github.com/nasrinaiv0/movo/settings/environments) and select [apple-app-store-release](https://github.com/nasrinaiv0/movo/settings/environments/31181914152/edit). Under Selected branches and tags allow only the branch main. Disable administrator bypass. Preserve required reviewers with self-review prevention if configured. Protect main with PRs and strict, up-to-date web and finance checks. Review workflow and dependency changes before merging.

Check [Actions secrets](https://github.com/nasrinaiv0/movo/settings/secrets/actions) and inherited names for conflicts. Store values under **Environment secrets** only. Never paste them into issues, logs, chat or repository files. GitHub hides saved values. Confirm custody before changing anything.

| Environment secret | Where to get it |
| --- | --- |
| APPLE_API_ISSUER_ID | Existing team issuer UUID in [Users and Access → Integrations](https://appstoreconnect.apple.com/access/integrations/api). |
| APPLE_API_KEY_ID | Existing team key ID. Confirm MOVO, builds, uploads, Certificates, Identifiers & Profiles access and distribution issuance rights with the team administrator. |
| APPLE_API_PRIVATE_KEY | Original multiline .p8 including header and footer. Paste from secure storage. The Codemagic MOVO_ASC label cannot export it. |
| APPLE_TEAM_ID | Ten characters in [Developer account → Membership details](https://developer.apple.com/account). Different from the issuer UUID. |
| MOVO_DISTRIBUTION_KEY | Existing RSA-2048 signing private key as unencrypted multiline PEM, protected by GitHub environment storage. See migration below. |

Confirm the existing MOVO store record and iOS identifier `com.nasrinai.movo` in [Apple Developer](https://developer.apple.com/account/resources/identifiers/list). The app requires production App Attest. The combined build also requires `com.nasrinai.movo.watchkitapp` as its companion with the same team and matching App ID prefix. The Watch app has no separate extension and no App Group. App Groups belongs only to the app and its [Home Screen widgets](#home-screen-widgets). Do not add identifiers to work around a mismatch. The workflow requests an App Store profile only for each selected device target. The two iPhone modes share one build number history.

## Signing key migration and renewal

**Reuse existing signing only** overrides issuance and delivery for one run. It stops if the matching distribution certificate or any selected App Store profile is missing, expired or incompatible. It makes no changes to Apple registrations, credentials or profiles. The workflow still checks the signed IPA with Apple. Leave the option off to follow the existing team settings below.

- First confirm where the distribution private key lives. If the protected environment already has APPLE_DISTRIBUTION_CERTIFICATE_BASE64 and APPLE_DISTRIBUTION_CERTIFICATE_PASSWORD, leave MOVO_DISTRIBUTION_KEY unset to reuse that pair directly. No fresh export. The PEM takes precedence. Neither APPLE_APP_PROVISIONING_PROFILE_BASE64 nor APPLE_WATCH_PROVISIONING_PROFILE_BASE64 is read from GitHub. Keep existing backups through migration.
- Apple can return the public certificate. It cannot recover the matching private key with a .p8. If another custodian holds a usable key, coordinate reuse first. If no usable key exists and the owner authorizes a new one, follow the phone steps below.
- Leave **Environment variables → MOVO_ISSUE_FOR_SPKI** blank for reuse only. To authorize issuance when no matching valid certificate exists, set it to the approved key's lowercase SHA-256 fingerprint of the public SPKI DER. Keeping it set also authorizes future renewal for that same key. Clear it after issuance for one-time permission. Missing or expired profiles are replaced automatically. No revocations. When the certificate limit is reached, stop and ask the account holder to review inventory. Check the portal after a timeout before retrying.

### Only if a new distribution key is authorized

1. In Safari save the reviewed [single HTML file](../../tools/apple-signing/index.html) from the approved commit to Files. A trusted administrator can upload just this file through a static host's web interface to an isolated HTTPS origin. Use no cookies, analytics, service workers, rewriting or redirects. Set Cache-Control no-store and CSP frame-ancestors 'none' as response headers. This PR does not publish a key generator.
2. Verify the trusted host and reviewed revision separately. Use Shortcuts → Get Contents of URL → Generate Hash (SHA-256) → Show Result. This revision is `2d2c947a5f529af3bf1432353841c2d08f611d3b2ba554fe9ed363312189b287`. Stop if different. Hashing a second fetch cannot protect against a hostile origin.
3. On an updated private iPhone disable Handoff, extensions, third-party keyboards and screen sharing. Open the verified page in a private Safari tab. Turn on Airplane Mode and turn Wi-Fi off. Confirm authorization and tap **Generate offline** once.
4. Save the entire private PEM and separate public fingerprint in an approved encrypted password manager with protected recovery. Clear the clipboard, tap **Clear key** and close the tab before reconnecting. Paste the PEM into MOVO_DISTRIBUTION_KEY and the approved fingerprint into MOVO_ISSUE_FOR_SPKI. Clear the clipboard again. Never send the key to anyone or use an online converter.

## Protected Apple delivery setup

Use [apple-app-store-release](https://github.com/nasrinaiv0/movo/settings/environments/31181914152/edit) for signing, delivery and the read-only check. No second environment or duplicate Apple credentials are needed.

1. Keep only the branch rule `main` and disable administrator bypass. No required deployment reviewer is needed. GitHub still enforces any configured protections.
2. In **Environment variables**, set `MOVO_TESTFLIGHT_OWNER_ID` to the owner's numeric GitHub user ID. In **Environment secrets**, keep the existing `APPLE_API_ISSUER_ID`, `APPLE_API_KEY_ID` and `APPLE_API_PRIVATE_KEY`. Ensure that key also permits delivery.
3. Set **MOVO_TESTFLIGHT_ENABLED** to **true** in the same environment variables. This existing switch controls both upload choices. It never requests delivery by itself. Leave unset to disable uploads.

Only the configured owner can request delivery. Start a new workflow on main. Reruns and incompatible target or signing selections cannot upload.

## Delivery review

The owner selects the audience before signing. In [build 1.0.33](https://github.com/nasrinaiv0/movo/actions/runs/51904235539) the upload choice itself enabled [TestFlight Internal Only](https://developer.apple.com/documentation/xcode/distributing-your-app-for-beta-testing-and-releases). Apple cannot convert that build. Use **App Store Production Build** for a fresh export.

Both signed targets use `method=app-store-connect`, `destination=export`, manual Apple Distribution signing and automatic renumbering disabled. Only **TestFlight Internal Build** enables `testFlightInternalTestingOnly`. The workflow checks the actual input plist and any Xcode export receipt, profiles, signatures, entitlements, original-only assets, license notices, privacy manifests and signed disclosures. The manifest records `distributionMode`, `testFlightInternalTestingOnly`, `uploadRequested`, source, build, run, verified targets and SHA-256. A download remains ineligible for the delivery job.

The separate job downloads the verified artifact by its same-run ID. It rechecks main, exact CI, owner selection, the chosen audience, signed ZIP, checksum, metadata, target and Apple build history. Internal runs use `node scripts/check-store-compliance.cjs apple testflight`. App Store eligible runs use `node scripts/check-store-compliance.cjs apple testflight-eligible`. Both modes require the original-only asset check and verify the signed disclosures and license notices. The job validates the original bytes once immediately before delivery. This keeps any record created by validation out of the earlier duplicate checks. An equal or higher build or pending upload blocks delivery. The delivery job cannot rebuild, re-sign, invite testers, change export answers or submit a release.

Confirm applicable licenses, privacy and security obligations for internal use. MOVO uses an encrypted vault and deliberately leaves `ITSAppUsesNonExemptEncryption` unset. The owner must determine the appropriate classification, provide any [required export documentation](https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance/) and complete outstanding Apple questions. Only [internal tester groups](https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers/) can use an internal build.

The signing job records the SHA-256 of the license notices generated from the locked packages on its Mac. The signed export must contain those exact notices. Delivery checks the original IPA digest and compares its bundled notices with that build record. The checked-in example may list optional packages for another platform. No dependency installation or regeneration occurs in delivery.

## Public distribution

The protected **App Store Production Build** uploads an eligible candidate to TestFlight without a separate worksheet. After Apple accepts it, check the exact build in [TestFlight](https://appstoreconnect.apple.com/apps/6848014802/testflight/ios) and the [iOS 1.0 version](https://appstoreconnect.apple.com/apps/6848014802/distribution/ios/version/inflight). Processing, export answers, attaching the build, App Review and publication are separate. No upload changes these decisions.

Before public distribution, use `node scripts/apple-release/preflight.cjs --delivery-readiness` on a clean checkout to audit both evidence registers. This standalone command reports the candidate fingerprint and exits nonzero for missing reviews. It never sends a build.

1. Review [the App Review packet](APP_REVIEW_PACKET.md) and [store requirements](../store-compliance/README.md). Complete the four pre-upload items in [submission-evidence.json](submission-evidence.json) with reviewed evidence files under `docs/app-store/evidence/`. Resolve the MOVO trademark conflict risk, original asset and SDK licenses, single app record, and metadata/screenshots. Use reviewed candidate materials for pre-upload checks. Verify final signed screenshots separately.
2. Check [metadata.json](../store-compliance/metadata.json) against the live console. It is currently a draft. Review brand, market data redistribution and commercial rights, legal/privacy disclosures, age and financial declarations, moderation and AI consent, deletion, territories, metadata and reviewer access, Apple privacy and export compliance, and Apple store configuration. Include phone and Watch data flows, required-reason APIs, binary SDK manifests/signatures, encryption classification, agreements and the real record. Review the XChaCha20-Poly1305 vault and any export documentation requirements. MOVO deliberately leaves `ITSAppUsesNonExemptEncryption` unset. Never invent an encryption answer. Commit only redacted evidence suitable for a public repository.
3. On the clean committed candidate, run `node scripts/check-store-compliance.cjs --lint` and `node scripts/check-store-compliance.cjs --fingerprint`. The reviewer records the matching candidate and real dates, evidence paths and SHA-256 hashes in [evidence.json](../store-compliance/evidence.json). Only that register, its evidence directory and `docs/PR_PROGRESS.md` are excluded from the fingerprint. Finish changes to other files first. A changed candidate needs fresh review.
4. For the independent public distribution audit, run `node scripts/check-store-compliance.cjs apple upload` and `node scripts/check-app-store-rights.cjs --upload` on the reviewed candidate with the App Store bundle built. Before submission, complete `signedDeviceAndLiveBackend`, `appleSignedDeviceAndLiveBackend` and `appleStorePurchaseLifecycle`, then run `node scripts/check-store-compliance.cjs apple submission` and `npm run ios:submission-check`. TestFlight delivery and App Store submission remain separate owner decisions.

## Verify the processed build

Apple transport acceptance alone does not establish selection eligibility. After production delivery the workflow polls for up to 30 minutes. It reads the exact iOS app, version and build, checks for `VALID` and `APP_STORE_ELIGIBLE`, verifies an editable iOS 1.0 version and checks for unresolved expiration, processing and export questions. The [Apple API](https://developer.apple.com/documentation/appstoreconnectapi/builds) identifies the build audience. These checks do not operate the Build picker or attach a build.

For a processing delay or an Apple export hold, inspect App Store Connect before starting another upload. **Check latest Apple build** repeats the read-only checks, including pending deliveries. Its result describes the highest build for the train. If a newer build exists, compare the exact number in the original delivery job and App Store Connect. A completed diagnostic can report `INTERNAL_ONLY` or an unresolved hold.

## Troubleshooting and rollback

- **Swift package changed during sync** — Install the locked dependencies, build the App Store assets and run `npm exec --offline -- cap sync ios`. Review the generated `ios/App/CapApp-SPM/Package.swift` in the PR, including App Attest and Native Purchases. Keep the release and simulator checks enabled.
- **Queued or no runner** — Identify the affected job in the [TestFlight checks](../../.claude/skills/movo-testflight/SKILL.md#find-the-affected-job). Wait for an active run. If `release` never started, no signing ran. If `release` succeeded and **Deliver verified IPA** ended with zero steps, the signed IPA exists but that delivery job made no upload. Check the job’s annotations for a runner assignment failure. Check for later deliveries before requesting a fresh owner dispatch.
- **Main held** — Open the failed step. Wait for exact-main CI and verify branch rules.
- **Internal upload blocked** — Check the selected owner, main commit, first attempt, target, export audience and artifact hash. If Apple has received a build, check processing before retrying. Public evidence records have no role in a TestFlight Internal Only run.
- **Apple 401/403** — Check team key, issuer, original multiline .p8, Apple roles, access and agreements. Confirm the right environment. Never print the token.
- **Apple signing stopped** — Read the reason in **Summary**. If a registration is missing or appears more than once, open [Identifiers](https://developer.apple.com/account/resources/identifiers/list) on the same Apple team. Look for the exact name shown in the error. The iPhone ID is `com.nasrinai.movo` and the Watch ID is `com.nasrinai.movo.watchkitapp`. Check the API key's access if you can see both in the portal. For a prefix mismatch, compare the existing App ID prefix and the team under **Membership details** with the team used for GitHub signing. Stop if they differ. Preserve both registrations and the signing key. A second run with the same settings will not resolve a mismatch.
- **Certificate conversion failed** — Check the operation and category in the job log. The simulator workflow runs the certificate request, export and import with a temporary identity. Resolve any failing fixture on that runner before checking the protected identity. Never paste a password, private key or raw conversion output into an issue.
- **App Groups is off for …** — Do the [Home Screen widgets](#home-screen-widgets) steps for the identifier it names, then start a new run with **Reuse existing signing only** unticked.
- **Profile or archive held** — Check the selected IDs, signing key custody, expiry, production App Attest and device SDKs. For a combined build, also check Watch pairing and its profile. Check portal inventory before authorizing issuance. Never strip the Watch from a signed IPA or silently switch targets.
- **Apple Watch test failed** — Check the watchOS Simulator SDK, the MOVOWatch compile output, platform, companion settings and privacy checks. A signing key cannot fix this test job.
- **Invalid signed entitlements plist** — Confirm the Mac fixture passed and the verifier requested XML from `codesign`. Its default display can be human-readable. Keep signed claims private. A decoding error alone cannot establish that an entitlement or certificate is wrong.
- **Export verification failed** — Read the first target and failed operation in the summary. The verifier checks embedded frameworks, the Watch companion when selected and the iPhone app in that order. A strict signature failure concerns the signed code. An extraction error concerns the local tool or its output. A leaf mismatch means the exported signer differs from the selected identity. For a profile mismatch, check the assignment for that target. For an entitlement failure, compare the named grant to the target's requirements privately. Unrecognized keys appear by position only. Keep raw profiles, entitlements, signing logs and identifiers out of issues. Do not rotate a key to fix extraction.
- **Apple validation failed or unconfirmed** — Check the validation step for the tool exit status, Apple code and suggested check. A zero exit with reported errors still blocks delivery. Missing confirmation or invalid JSON means the tool did not provide usable proof. Check the selected Xcode version and altool JSON format before changing credentials. Keep raw tool output private.
- **Upload failed or unconfirmed** — The message says whether the tool timed out, exited with an error, reported one, or never confirmed. Apple may still have the build, so look for its number in App Store Connect before starting another run. The upload tool in Xcode 27 also logs an `ERROR` about `CDUploaderStateInfoResumeFilePath` when a new upload has nothing to resume. Only that line is set aside, and only with exit 0 and Apple's success message.
- **Duplicate, expired artifact or ambiguous upload** — Check Apple history and other delivery channels first. Start a fresh workflow to select a new number automatically. Reruns are refused. The workflow serializes runs, checks retained artifacts and queries Apple's builds and uploads again before delivery. Apple provides no reservation against another publisher. The failure shows the signed number and the highest normalized number in Apple history. Never edit the signed IPA, reuse a failed run or set a manual number.
- **Rollback** — Reject pending deployments, disable delivery and issuance variables, stop dispatches and revert the release changes through a reviewed PR. Keep tag publishing disabled. Preserve prior credentials and evidence under their custodians. Reverting code cannot undo an issued certificate or accepted delivery.

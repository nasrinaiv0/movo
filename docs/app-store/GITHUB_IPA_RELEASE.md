# Build Apple Production IPA from an iPhone

[Open the workflow](https://github.com/nasrinaiv0/movo/actions/workflows/apple-app-store-release.yml) in Safari after this change reaches main. Request Desktop Website if GitHub hides an admin control. GitHub supplies the Mac. No Xcode installation, local certificate export or manual encoding is needed.

## Each release

Open **Actions → Build Apple Production IPA → Run workflow** and select **main**. Choose **Build target** or leave the existing default.

| Build target | What the run verifies |
| --- | --- |
| **iPhone + Apple Watch** (default) | A signed App Store IPA with `Payload/App.app/Watch/MOVOWatch.app`. Both apps must pass distribution signature, certificate, profile, identity and entitlement checks. |
| **iPhone only** | A signed App Store IPA with `Payload/App.app` and no Watch payload. The iOS bundle ID, supported iOS devices, production App Attest and all iOS signature checks stay the same. No Watch registration or profile lookup. |
| **Apple Watch only** (test-only) | The existing MOVOWatch target builds for watchOS Simulator. The job checks the compiled app, platform, iPhone pairing and wearable privacy contract. MOVOWatch depends on MOVO for iPhone. No protected signing, archive, IPA, upload or standalone product. |

For **Apple Watch only**, tap **Run workflow** and read the test result in **Summary**. The temporary simulator product is discarded. This check does not exercise a paired device or live handoff. The signing option has no effect in this mode.

Follow these steps for either signed IPA.

1. Choose **Reuse existing signing only** to prevent profile or certificate creation and disable TestFlight delivery for this run. Tap **Run workflow**. All fields have defaults.
2. The workflow checks CI on the selected main commit and store metadata. It reads existing builds and pending uploads for this marketing version and checks GitHub for retained IPAs before choosing a number.
3. Check **Summary**. Under **Artifacts**, download **MOVO-iOS-Signed-IPA-…** within seven days. Tap the ZIP in Files for MOVO.ipa, MOVO.ipa.sha256 and manifest.json. Confirm the selected `buildTarget` and the exact bundle IDs in `signing.verified`. The filename uses a normalized counter so 42 and 42.0 collide. Compare the IPA with its checksum using Shortcuts → Select File → Generate Hash (SHA-256) → Show Result. Install processed builds through TestFlight.
4. Delivery is off by default. Only **iPhone + Apple Watch** with reuse-only unchecked can request the optional protected TestFlight job. When enabled, review the commit, build, IPA and recipients, then choose **Review deployments → apple-testflight → Approve and deploy** only if authorized. Reject to stop delivery. Check the delivery job summary and [App Store Connect → Apps → MOVO → TestFlight](https://appstoreconnect.apple.com/apps). Confirm the exact version and build finish processing. Check Apple's email and answer encryption questions accurately. A green build alone proves no delivery. Check existing automatic tester groups before approving. This workflow never submits for public review.

**Visibility.** Signed-in readers of this public repository can download retained artifacts. An IPA includes public signing certificates and embedded profiles. Confirm this policy before dispatch. Never include confidential data in the app.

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

Confirm the existing MOVO store record and iOS identifier `com.nasrinai.movo` in [Apple Developer](https://developer.apple.com/account/resources/identifiers/list). The app requires production App Attest. The combined build also requires `com.nasrinai.movo.watchkitapp` as its companion with the same team and matching App ID prefix. This project has no separate Watch extension or App Groups. Do not add identifiers to work around a mismatch. The workflow requests an App Store profile only for each selected device target. The two iPhone modes share one build number history.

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

## Optional TestFlight setup

Create **apple-testflight** in Environments first. Restrict it to the single branch main, disable administrator bypass, and require the owner as an individual reviewer. If self-review is prohibited, a different authorized operator must dispatch. Set **MOVO_TESTFLIGHT_OWNER_ID** there as an environment variable with the owner's numeric GitHub user ID from https://api.github.com/users/USERNAME (replace USERNAME). Add APPLE_API_ISSUER_ID, APPLE_API_KEY_ID and APPLE_API_PRIVATE_KEY there. Reuse the existing Apple credentials if permitted or use a narrower delivery key. No distribution key is needed there.

After verifying the first IPA, an administrator may set **MOVO_TESTFLIGHT_ENABLED** to **true** in **apple-app-store-release** environment variables for future combined builds. Leave unset for build only. Every delivery still requires approval for that exact run. A GitHub plan without required reviewers cannot enable this path safely.

### When approval verification stops delivery

If the job reports an empty MOVO_TESTFLIGHT_OWNER_ID, check Settings → Environments → apple-testflight → Environment variables. This value is the GitHub numeric user ID. The job reads a variable, so a name, an Apple team ID or a GitHub secret cannot supply it. Confirm that the same individual is a required reviewer, that only the main branch is allowed and that administrators cannot bypass protections. A message about GitHub read access means the policy could not be verified. Do not remove the protection to retry.

The approval check runs before delivery. A hold there means the upload step never started. Review the exact candidate with `node scripts/check-store-compliance.cjs apple upload` and `node scripts/apple-release/preflight.cjs --delivery-rights` from a clean checkout. These commands only check local evidence. Resolve any missing evidence and confirm delivery history before a fresh, separately authorized dispatch. Re-run attempts cannot authorize delivery.

## Delivery review

The IPA build checks store metadata, original-only packaging and real Apple signing requirements. It needs no custom paperwork. The IPA manifest reports the build checks only. Neither the build nor delivery uses a separate reviewer signing key. Use the [iPhone record instructions](../store-compliance/IPHONE_REVIEW.md) for the applicable checks. The GitHub deployment approval remains mandatory for TestFlight.

Delivery is **held** until the following genuine reviews are complete. A successful build, metadata lint or API login cannot establish rights or approval.

1. Review [the App Review packet](APP_REVIEW_PACKET.md) and [store requirements](../store-compliance/README.md). Complete the four pre-upload items in [submission-evidence.json](submission-evidence.json) with reviewed evidence files under `docs/app-store/evidence/`. Resolve the MOVO trademark conflict risk, original asset and SDK licenses, single app record, and metadata/screenshots. Use reviewed candidate materials for pre-upload checks. Verify final signed screenshots separately.
2. Check [metadata.json](../store-compliance/metadata.json) against the live console. It is currently a draft. Review brand, market data redistribution and commercial rights, legal/privacy disclosures, age and financial declarations, moderation and AI consent, deletion, territories, metadata and reviewer access, Apple privacy and export compliance, and Apple store configuration. Include phone and Watch data flows, required-reason APIs, binary SDK manifests/signatures, encryption classification, agreements and the real record. Review the XChaCha20-Poly1305 vault and any export documentation requirements. MOVO deliberately leaves `ITSAppUsesNonExemptEncryption` unset. Never invent an encryption answer. Commit only redacted evidence suitable for a public repository.
3. On the clean committed candidate, run `node scripts/check-store-compliance.cjs --lint` and `node scripts/check-store-compliance.cjs --fingerprint`. The reviewer records the matching candidate and real dates, evidence paths and SHA-256 hashes in [evidence.json](../store-compliance/evidence.json). Only that register, its evidence directory and `docs/PR_PROGRESS.md` are excluded from the fingerprint. Finish changes to other files first. A changed candidate needs fresh review.
4. Before sending the IPA, the TestFlight job runs the canonical Apple **upload** checks, including candidate and file hashes, original-only asset packaging and the four Apple rights records. Before any later public submission, complete `signedDeviceAndLiveBackend`, `appleSignedDeviceAndLiveBackend` and `appleStorePurchaseLifecycle`, then run the separate submission gates on the appropriate reviewed candidate. This workflow does not perform that submission.

## Troubleshooting and rollback

- **Queued or no runner** — Check GitHub macOS capacity. If no steps started, signing was never attempted.
- **Main held** — Open the failed step. Wait for exact-main CI and verify branch rules.
- **TestFlight delivery held** — Check the separate authorization, candidate fingerprint, rights and file hashes. Downloading an IPA does not require these records. Never substitute sample evidence.
- **Apple 401/403** — Check team key, issuer, original multiline .p8, Apple roles, access and agreements. Confirm the right environment. Never print the token.
- **Apple signing stopped** — Read the reason in **Summary**. If a registration is missing or appears more than once, open [Identifiers](https://developer.apple.com/account/resources/identifiers/list) on the same Apple team. Look for the exact name shown in the error. The iPhone ID is `com.nasrinai.movo` and the Watch ID is `com.nasrinai.movo.watchkitapp`. Check the API key's access if you can see both in the portal. For a prefix mismatch, compare the existing App ID prefix and the team under **Membership details** with the team used for GitHub signing. Stop if they differ. Preserve both registrations and the signing key. A second run with the same settings will not resolve a mismatch.
- **Certificate conversion failed** — Check the operation and category in the job log. The simulator workflow runs the certificate request, export and import with a temporary identity. Resolve any failing fixture on that runner before checking the protected identity. Never paste a password, private key or raw conversion output into an issue.
- **Profile or archive held** — Check the selected IDs, signing key custody, expiry, production App Attest and device SDKs. For a combined build, also check Watch pairing and its profile. Check portal inventory before authorizing issuance. Never strip the Watch from a signed IPA or silently switch targets.
- **Apple Watch only failed** — Check the watchOS Simulator SDK, the MOVOWatch compile output, platform, companion settings and privacy checks. A signing key cannot fix this test job.
- **Invalid signed entitlements plist** — Confirm the Mac fixture passed and the verifier requested XML from `codesign`. Its default display can be human-readable. Keep signed claims private. A decoding error alone cannot establish that an entitlement or certificate is wrong.
- **Export verification failed** — Read the first target and failed operation in the summary. The verifier checks embedded frameworks, the Watch companion when selected and the iPhone app in that order. A strict signature failure concerns the signed code. An extraction error concerns the local tool or its output. A leaf mismatch means the exported signer differs from the selected identity. For a profile mismatch, check the assignment for that target. For an entitlement failure, compare the named grant to the target's requirements privately. Unrecognized keys appear by position only. Keep raw profiles, entitlements, signing logs and identifiers out of issues. Do not rotate a key to fix extraction.
- **Apple validation failed or unconfirmed** — Check the validation step for the tool exit status, Apple code and suggested check. A zero exit with reported errors still blocks delivery. Missing confirmation or invalid JSON means the tool did not provide usable proof. Check the selected Xcode version and altool JSON format before changing credentials. Keep raw tool output private.
- **Duplicate, expired artifact or ambiguous upload** — Check Apple history and other delivery channels first. Start a fresh workflow to select a new number automatically. Reruns are refused. The workflow serializes runs, checks retained artifacts and queries Apple's builds and uploads again before delivery. Apple provides no reservation against another publisher.
- **Rollback** — Reject pending deployments, disable delivery and issuance variables, stop dispatches and revert the release changes through a reviewed PR. Keep tag publishing disabled. Preserve prior credentials and evidence under their custodians. Reverting code cannot undo an issued certificate or accepted delivery.

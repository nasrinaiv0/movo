# Build Apple Production IPA from an iPhone

[Open the workflow](https://github.com/nasrinaiv0/movo/actions/workflows/apple-app-store-release.yml) in Safari after this change reaches main. Request Desktop Website if GitHub hides an admin control. GitHub supplies the Mac. No Xcode installation, local certificate export or manual encoding is needed.

## Each release

1. Open **Actions → Build Apple Production IPA → Run workflow**. Select **main** and tap **Run workflow**. There are no fields to fill in.
2. The workflow checks exact-main CI and the [two build records](../store-compliance/OWNER_RELEASE.md). It reads existing builds and pending uploads for this marketing version and checks GitHub for retained IPAs before choosing a number.
3. Check **Summary**. Under **Artifacts**, download **MOVO-iOS-Signed-IPA-…** within seven days. Tap the ZIP in Files for MOVO.ipa, MOVO.ipa.sha256 and manifest.json. The filename uses a normalized counter so 42 and 42.0 collide. Compare the IPA with its checksum using Shortcuts → Select File → Generate Hash (SHA-256) → Show Result. Install processed builds through TestFlight.
4. Delivery is off by default. When enabled, review the commit, build, IPA and recipients, then choose **Review deployments → apple-testflight → Approve and deploy** only if authorized. Reject to stop delivery. Check the delivery job summary and [App Store Connect → Apps → MOVO → TestFlight](https://appstoreconnect.apple.com/apps). Confirm the exact version and build finish processing. Check Apple's email and answer encryption questions accurately. A green build alone proves no delivery. Check existing automatic tester groups before approving. This workflow never submits for public review.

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

Confirm a single existing MOVO store record and both explicit identifiers in [Apple Developer](https://developer.apple.com/account/resources/identifiers/list). App uses com.nasrinai.movo with production App Attest. MOVOWatch uses com.nasrinai.movo.watchkitapp with the phone as companion. Both must belong to the same team with matching App ID prefix. This project has no separate Watch extension or App Groups. Do not add identifiers to work around a mismatch. The workflow requests an App Store profile for each device target. Simulator UI tests need none.

## Signing key migration and renewal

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

After verifying the first IPA, an administrator may set **MOVO_TESTFLIGHT_ENABLED** to **true** in **apple-app-store-release** environment variables for future runs. Leave unset for build only. Every delivery still requires approval for that exact run. A GitHub plan without required reviewers cannot enable this path safely.

## Delivery review and rotation

For delivery, configure one public review key in **apple-testflight** according to the signed schema. The download job needs neither review key.

| Secret | Value |
| --- | --- |
| MOVO_OWNER_REVIEW_PUBLIC_KEY | Schema 2 solo owner's public Ed25519 SPKI PEM including BEGIN PUBLIC KEY and END PUBLIC KEY lines. |
| MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY | Schema 1 only. Independent reviewer's public Ed25519 SPKI PEM including BEGIN PUBLIC KEY and END PUBLIC KEY lines. |


Follow [iPhone reviewer setup and signing](../store-compliance/IPHONE_REVIEW.md). Check existing custody and fingerprints first. The owner for schema 2 or an authorized independent reviewer for schema 1 may initialize a missing key, verify evidence and sign it offline. Keep their encrypted backup and private signing key outside GitHub and CI. The TestFlight job and optional signed Play history check invoke scripts/check-store-compliance.cjs, which uses scripts/store-compliance-attestation.cjs. Verification requires one public PEM and a canonical Base64 detached 64-byte Ed25519 signature over the unmodified manifest bytes. The reviewer tool handles encoding. For suspected compromise, stop both releases, record authorization, independently verify the new public fingerprint, re-review and sign the exact candidate, update each authorized platform's protected public key and verify again before resuming.

Delivery is **held** until the following genuine reviews are complete. A successful build, metadata lint or API login cannot establish rights or approval.

1. Review [the App Review packet](APP_REVIEW_PACKET.md) and [store requirements](../store-compliance/README.md). Complete the four pre-upload items in [submission-evidence.json](submission-evidence.json) with reviewed evidence files under `docs/app-store/evidence/`. Resolve the MOVO trademark conflict risk, original asset and SDK licenses, single app record, and metadata/screenshots. Use reviewed candidate materials for pre-upload checks. Verify final signed screenshots separately.
2. Check [metadata.json](../store-compliance/metadata.json) against the live console. It is currently a draft. Review brand, market data redistribution and commercial rights, legal/privacy disclosures, age and financial declarations, moderation and AI consent, deletion, territories, metadata and reviewer access, signed review, Apple privacy and export compliance, and Apple store configuration. Include phone and Watch data flows, required-reason APIs, binary SDK manifests/signatures, encryption classification, agreements and the real record. Review the XChaCha20-Poly1305 vault and any export documentation requirements. MOVO deliberately leaves `ITSAppUsesNonExemptEncryption` unset. Never invent an encryption answer. Commit only redacted evidence suitable for a public repository.
3. On the clean committed candidate, run `node scripts/check-store-compliance.cjs --lint` and `node scripts/check-store-compliance.cjs --fingerprint`. The reviewer records the matching candidate and real dates, evidence paths and SHA-256 hashes in [evidence.json](../store-compliance/evidence.json). Have the designated signer sign its **exact bytes** with Ed25519 and save the base64 signature in `docs/store-compliance/evidence/manifest.sig`. Only that register, its evidence directory and `docs/PR_PROGRESS.md` are excluded from the fingerprint. Finish changes to other files first. A changed candidate needs fresh review.
4. Before sending the IPA, the TestFlight job runs the canonical Apple **upload** checks, including verification of the signed register and original-only asset packaging. Before any later public submission, complete `signedDeviceAndLiveBackend`, `appleSignedDeviceAndLiveBackend` and `appleStorePurchaseLifecycle`, then run the separate submission gates on the appropriate reviewed candidate. This workflow does not perform that submission.

## Troubleshooting and rollback

- **Queued or no runner** — Check GitHub macOS capacity. If no steps started, signing was never attempted.
- **Evidence or main held** — Open the failed step. Wait for exact-main CI, verify branch rules, candidate fingerprint, rights and signature. Never substitute sample evidence.
- **Apple 401/403** — Check team key, issuer, original multiline .p8, Apple roles, access and agreements. Confirm the right environment. Never print the token.
- **Profile or archive held** — Check registered IDs, signing key custody, expiry, production App Attest, Watch pairing and device SDKs. Check portal inventory before authorizing issuance. Do not revoke or remove the Watch.
- **Duplicate, expired artifact or ambiguous upload** — Check Apple history and other delivery channels first. Start a fresh workflow to select a new number automatically. Reruns are refused. The workflow serializes runs, checks retained artifacts and queries Apple's builds and uploads again before delivery. Apple provides no reservation against another publisher.
- **Rollback** — Reject pending deployments, disable delivery and issuance variables, stop dispatches and revert the release changes through a reviewed PR. Keep tag publishing disabled. Preserve prior credentials and evidence under their custodians. Reverting code cannot undo an issued certificate or accepted delivery.

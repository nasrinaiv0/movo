# Build MOVO for Apple from GitHub

Use [MOVO Apple App Store signed IPA (manual)](https://github.com/nasrinaiv0/movo/actions/workflows/apple-app-store-release.yml) after the workflow reaches `main`. GitHub supplies the Mac. No Codemagic account, local Xcode build, SHA input or version calculation is required.

## Each release

1. Sign in to GitHub in Safari or a desktop browser. Open **Actions → MOVO Apple App Store signed IPA (manual)**. On iPhone, use **Request Desktop Website** if a control is hidden.
2. Tap **Run workflow** and select **main**. Leave **Upload this signed IPA to TestFlight** off for the first run. Turn it on to build and send a new IPA directly to Apple.
3. Tap **Run workflow**. Solo releases can proceed without a GitHub reviewer. If the environment already has required reviewers, GitHub will still require them. Check the run summary for blockers.
4. Under **Artifacts**, download **MOVO-iOS-Signed-IPA-…** within seven days. In Files, tap the ZIP to extract `MOVO.ipa`, `MOVO.ipa.sha256` and `manifest.json`. Keep the IPA intact. On a computer, run `shasum -a 256 -c MOVO.ipa.sha256` in the extracted folder.
5. For direct delivery, follow the summary's **TestFlight** link. Apple accepting the delivery starts processing. Wait for processing and answer any encryption questions accurately. Check Apple's email and App Store Connect for validation errors.

An App Store IPA cannot be installed by tapping it in Files. Install processed builds through the **TestFlight** app. The workflow never submits for public review, publishes publicly, or enables external groups. Check any automatic distribution rules already configured in App Store Connect.

**Artifact visibility** — MOVO is public. Signed-in people with repository read access can download retained Actions artifacts. Environment approval controls who can build. It does not make downloads private. An IPA contains its required public signing certificates and embedded profiles. Never bundle a private key, password, service credential or sensitive test data. Confirm this distribution policy before approving a run.

## One-time GitHub setup

A repository administrator opens [Settings → Environments](https://github.com/nasrinaiv0/movo/settings/environments) and creates **apple-app-store-release** before the first dispatch.

- For solo releases leave **Required reviewers** unchecked. If using reviewers, prevent self-review. Disable administrator bypass. Under deployment branches and tags choose **Selected branches and tags**, then add only the **branch** `main`. No tag or wildcard.
- Require a PR and strict, up-to-date web and both PostgreSQL checks on main. The minimum number of GitHub approvals can be zero. Wait for the exact merged main commit's Phase 1, finance, Android and iPhone/iPad CI to succeed. The workflow checks the merged PR, current head, rules, deployment policy and actual native jobs through the existing MOVO release verifier. It rechecks before signing and before upload.
- Add the following as **environment secrets** here. Avoid repository-wide copies. Never put values in YAML, comments, screenshots, artifacts or support messages. Use trusted local tools for encoding, never online converters. No GitHub token secret is needed.

| Needed to generate the IPA | Value |
| --- | --- |
| `MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY` | Independent reviewer's Ed25519 public PEM for the signed store evidence. The reviewer retains the private key. |
| `APPLE_TEAM_ID` | Existing 10-character Apple Developer Team ID from Membership details. This differs from the API Issuer ID. |
| `APPLE_DISTRIBUTION_CERTIFICATE_BASE64` | Base64 of one password-protected Apple Distribution .p12 containing its private key. |
| `APPLE_DISTRIBUTION_CERTIFICATE_PASSWORD` | Password for that .p12. |
| `APPLE_APP_PROVISIONING_PROFILE_BASE64` | Base64 of the App Store Connect .mobileprovision for `com.nasrinai.movo`. |
| `APPLE_WATCH_PROVISIONING_PROFILE_BASE64` | Base64 of the separate companion .mobileprovision for `com.nasrinai.movo.watchkitapp`. |

| Additional secrets only for direct TestFlight upload | Value |
| --- | --- |
| `APPLE_API_KEY_ID` | Key ID of the existing team API key. |
| `APPLE_API_ISSUER_ID` | Issuer UUID from the same team. |
| `APPLE_API_PRIVATE_KEY` | Original multiline AuthKey .p8 text including BEGIN and END lines. No base64 wrapper or literal backslash-n escapes. |

The build uses MOVO's existing public production web configuration and checks the bundled sign-in origin. Never set a service-role key in client build variables.

## Apple certificates and profiles

Use the existing MOVO team and **one** [App Store Connect](https://appstoreconnect.apple.com/apps) record. Match its bundle ID and version to the reviewed project. The current marketing version is 1.0. No team ID is hardcoded in the project. Verify the team against the existing app before entering it.

1. Ask the team's signing administrator for an encrypted export of the existing Apple Distribution identity. A downloaded .cer alone lacks the private key. If the original private key cannot be exported, have an authorized administrator issue a new distribution certificate in [Certificates, Identifiers & Profiles](https://developer.apple.com/account/resources/certificates/list). Do not revoke an in-use certificate. This one-time credential work may require a trusted workstation.
2. A Mac-free option with OpenSSL on a secure workstation is below. Generate the private key and CSR locally. Upload **only** the CSR when choosing **Apple Distribution**. Download the resulting DER certificate as distribution.cer. Enter strong passphrases interactively and store the encrypted key and export securely.

   ```sh
   umask 077
   openssl genrsa -aes256 -out distribution.key 2048
   openssl req -new -key distribution.key -out distribution.csr
   # After Apple issues the certificate
   openssl x509 -inform DER -in distribution.cer -out distribution.pem
   openssl pkcs12 -export -inkey distribution.key -in distribution.pem -out distribution.p12
   ```

3. In **Identifiers**, check the existing explicit phone App ID with production App Attest and its existing capabilities. Check the paired Watch identifier. In **Profiles → + → Distribution → App Store Connect**, select the phone identifier and the same distribution certificate, generate and download. Repeat for the Watch ID. Use the team's explicit App ID prefix matching its Team ID. Do not use development, ad hoc, enterprise or wildcard profiles.
4. Encode each binary separately. For example, use `openssl base64 -A -in distribution.p12 -out distribution.b64` and repeat for each profile. Paste the text from each file into the matching secret, then securely remove temporary copies. Base64 is reversible. Renew profiles and update the matching secrets whenever the certificate or capabilities change.

The `App` scheme archives the iPhone/iPad `App` and embeds the single-target `MOVOWatch` companion. Its companion key points to the phone. The release copy uses MOVO's existing opaque icon for watchOS and excludes the Watch from standalone archive installation. The simulator-only `MOVOVisualAcceptance` UI tests need no profile. No separate Watch extension, store record or app ID is created.

## Reuse the Apple API key

In **App Store Connect → Users and Access → Integrations → App Store Connect API → Team Keys**, locate the key already used by the team (the repository calls its Codemagic integration `MOVO_ASC`). Check the key ID, issuer, access to MOVO and permission to list builds and upload, for example App Manager. Recover the original .p8 from the owner's secure storage. GitHub cannot extract a key from an integration name, and Apple permits only one download. If lost, have the administrator provision a replacement without disrupting other users of the existing key. The .p8 authorizes API calls. Signing still requires the .p12 and both profiles.

## Evidence required before either mode

This release is **held** until the following genuine reviews are complete. A successful build, metadata lint or API login cannot establish rights or approval.

1. Review [the App Review packet](APP_REVIEW_PACKET.md) and [store requirements](../store-compliance/README.md). Complete the four pre-upload items in [submission-evidence.json](submission-evidence.json) with reviewed evidence files under `docs/app-store/evidence/`. Resolve the MOVO trademark conflict risk, original asset and SDK licenses, single app record, and metadata/screenshots. Use reviewed candidate materials for pre-upload checks. Verify final signed screenshots separately.
2. Check [metadata.json](../store-compliance/metadata.json) against the live console. It is currently a draft. Review brand, market data redistribution and commercial rights, legal/privacy disclosures, age and financial declarations, moderation and AI consent, deletion, territories, metadata and reviewer access, independent review, Apple privacy and export compliance, and Apple store configuration. Include phone and Watch data flows, required-reason APIs, binary SDK manifests/signatures, encryption classification, agreements and the real record. Review the XChaCha20-Poly1305 vault and any export documentation requirements. MOVO deliberately leaves `ITSAppUsesNonExemptEncryption` unset. Never invent an encryption answer. Commit only redacted evidence suitable for a public repository.
3. On the clean committed candidate, run `node scripts/check-store-compliance.cjs --lint` and `node scripts/check-store-compliance.cjs --fingerprint`. The reviewer records the matching candidate and real dates, evidence paths and SHA-256 hashes in [evidence.json](../store-compliance/evidence.json). Have the independent reviewer sign its **exact bytes** with Ed25519 and save the base64 signature in `docs/store-compliance/evidence/manifest.sig`. Only that register, its evidence directory and `docs/PR_PROGRESS.md` are excluded from the fingerprint. Finish changes to other files first. A changed candidate needs fresh review.
4. The release runs the canonical Apple **upload** checks, including independent attestation and original-only asset packaging. Before any later public submission, complete `signedDeviceAndLiveBackend`, `appleSignedDeviceAndLiveBackend` and `appleStorePurchaseLifecycle`, then run the separate submission gates on the appropriate reviewed candidate. This workflow does not perform that submission.

## Delivery, manual alternative and internal testing

- The default mode makes no App Store Connect calls. It uses a unique workflow run and attempt suffix in a dotted Apple build number. With direct upload enabled, the workflow checks the existing iOS version's builds and outstanding uploads, advances to a higher range if needed, then checks again before delivery. Xcode cannot silently renumber the export. Start a new run after a conflict. Avoid simultaneous deliveries through other tools. Offline builds cannot reserve numbers with Apple.
- **Manual alternative** on a Mac with [Apple Transporter](https://apps.apple.com/app/transporter/id1450874784), including a team-operated Mac, requires no compilation. Verify the checksum and confirm the build number is available and higher than prior deliveries for that version. Sign in with upload access, choose **Add App**, select `MOVO.ipa`, verify and choose **Deliver**. Check delivery history before retrying. Do not manually deliver an IPA already accepted by Apple. For iPhone-only operation use the GitHub upload checkbox instead.
- After processing, go to **App Store Connect → Apps → MOVO → TestFlight → Internal Testing**. Create or select an internal group, add eligible App Store Connect users with app access, select the processed build and invite them. Testers accept in TestFlight. Keep external distribution and public review separate.

## If a run stops

| Message or stage | Owner action |
| --- | --- |
| Main, reviewer or CI failure | Check the environment policy above, wait for all exact-main native and financial jobs, then dispatch current main. |
| Evidence, attestation or rights | Use the listed review keys. Check fingerprint, file hashes and reviewer signature. Resolve rights before rebuilding. |
| Missing secret, bad password or expired identity | Check exact environment and key names. Re-export the certificate with its private key and password. Renew expired credentials and regenerate both profiles. |
| Team, App Attest, Watch or signature mismatch | Match team, explicit IDs and certificate on both profiles. Check production App Attest, Watch pairing and capabilities. Never distribute a rejected export. |
| Xcode, SDK, npm or Swift pin failure | Have engineering check macOS 26 availability, Xcode 26.6, device SDKs, Node 26.14.0, npm 11.19.1 and pinned Capacitor 8.6.0. Update pins in a reviewed PR. |
| API 401/403, validation or upload failure | Check team key, issuer, .p8, role, agreements and Apple's delivery messages. Check processing history for the exact version/build before retrying an uncertain delivery. The verified GitHub artifact may still be available. |
| Build accepted but unavailable | Wait for processing and resolve encryption or validation issues in App Store Connect. Acceptance alone does not grant testing or review approval. |

The workflow deletes its temporary keychain, profiles, private key and working archive and uploads no raw Xcode or Apple logs. If a hosted runner is forcibly terminated, GitHub disposes of the VM. Treat suspected disclosure as a credential incident and rotate affected secrets.

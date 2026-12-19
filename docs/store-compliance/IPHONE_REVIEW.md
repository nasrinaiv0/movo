# Sign MOVO store records from an iPhone

For a production download start with the [two build records](OWNER_RELEASE.md). Use this guide for delivery, submission or optional signed Play history.

As sole owner, you can review and sign your own release evidence. In this guide **reviewer** means you for schema 2. Use your own offline Ed25519 review key. Your Apple certificate and Play upload key stay separate. [Owner guide](OWNER_RELEASE.md)

For the optional independent path only, use schema 1, the independent reviewer and `MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY` throughout. Only that person holds their private key. Do not reuse it for owner review.

## 1 · Check before creating anything

1. Open [Settings → Environments](https://github.com/nasrinaiv0/movo/settings/environments) in Safari. If needed use **Request Desktop Website**. In **apple-testflight** for delivery and **google-play-release** for signed history, check for **MOVO_OWNER_REVIEW_PUBLIC_KEY**. Also check [Actions secrets](https://github.com/nasrinaiv0/movo/settings/secrets/actions) and inherited names. Use environment secrets for registration. Never copy values into chat.
2. Check your custody records, encrypted backups and recorded public fingerprint. GitHub hides saved values. If any owner review key exists, verify custody and reuse that key. If only one platform lacks the public key, confirm authorization for that platform before adding it. A 403 or a missing signature tells you nothing about key custody.
3. Only after confirming absence, record your explicit decision to create the owner review key, date, scope and approved signer revision privately. Unknown custody, mismatches or loss require a separate incident and rotation decision. Do not replace existing keys.

### Production signing settings are separate

The release summaries list missing signing settings by name, using presence checks. A listed name means that the job did not receive a value. A saved secret can also come from an inherited scope. Never share a screenshot containing values. Leave administrator bypass disabled and keep the branch restriction at main.

- In **google-play-release**, confirm the existing upload identity with its custodian. Reuse PLAY_UPLOAD_KEYSTORE_BASE64, PLAY_UPLOAD_KEY_ALIAS, PLAY_UPLOAD_STORE_PASSWORD and PLAY_UPLOAD_KEY_PASSWORD. Do not replace a registered upload key just to resolve missing access. Check REACT_APP_SUPABASE_URL under variables and REACT_APP_SUPABASE_ANON_KEY under secrets. The Play version check is separate.
- In **apple-app-store-release**, retain APPLE_TEAM_ID. Follow the [Apple guide for the workflow on main](../app-store/GITHUB_IPA_RELEASE.md). The automatic workflow reuses APPLE_API_ISSUER_ID, APPLE_API_KEY_ID and APPLE_API_PRIVATE_KEY with a separate distribution signing key. The old manual workflow instead requires both profiles and an existing certificate with its private key and password.

## 2 · Prepare a trusted link

You or a trusted administrator must audit [the single page](../../tools/reviewer/index.html) at the approved commit before use. This PR does not publish it. Use a dedicated, reviewer-controlled HTTPS origin with no application cookies, other scripts, analytics, service workers, HTML rewriting or redirects. Serve only the unchanged index.html as text/html, with Cache-Control no-store and CSP frame-ancestors 'none' in the HTTP headers. For an iPhone-only team, an administrator can use a trusted static host's browser upload of just that file from Files. Do not deploy the repository or upload any evidence or backup.

Compare the served file's SHA-256 with the approved **MOVO Phase 1 CI → Summary → MOVO review inputs** for that exact revision. On iPhone use Shortcuts → Get Contents of URL → Generate Hash (SHA-256) → Show Result. Verify through a separate trusted channel. A second fetch cannot protect against a malicious host. Only proceed if the host and reviewed code are trusted. Avoid PR previews, online key generators, shared devices, extensions and third-party keyboards. The embedded CSP limits connections but cannot authenticate a replaced page. If Safari lacks Web Crypto Ed25519 support, or file recovery fails, stop. Test with disposable material on the intended device first.

## 3 · Reviewer, once authorized

1. On a passcode-protected, updated iPhone set Safari Downloads to **On My iPhone**. Use a password manager to create and retain a unique random ASCII password of at least 24 characters. Keep password recovery separate from the encrypted backup.
2. Open the verified HTTPS page in a new private Safari tab. Enable Airplane Mode and turn Wi-Fi off. Stay disconnected until closing the tab. The page also checks the browser's offline signal.
3. Expand **First time only**. Confirm actual authorization, fill both fields and tap **Generate encrypted backup** once. Tap **Save encrypted backup to Files**. Keep the .movo-key file in reviewer-only storage and a second protected offline location. Never upload it to GitHub, even encrypted. Never share the password or use screen recording.
4. Choose the downloaded backup under **Unlock a saved backup**, enter the password and tap **Verify backup and show public key**. This checks a random challenge. Record the public fingerprint separately. Lock and restore the second copy in a fresh offline session. Compare both fingerprints. Stop on any mismatch. If downloading fails, do not register a key.
5. Share only the public PEM and confirm its fingerprint out of band. Tap **Lock and clear**, close the private tab and only then reconnect. The unlocked session expires in ten minutes. Closing the tab is essential. This is software custody, without Secure Enclave protection or guaranteed memory erasure.

## 4 · Owner, register only the public part

Recheck the secret names immediately before saving. Under each authorized environment select **Add environment secret**. For owner review name it **MOVO_OWNER_REVIEW_PUBLIC_KEY**. Paste the entire three-line value from **Public PEM for GitHub** unchanged, including -----BEGIN PUBLIC KEY----- and -----END PUBLIC KEY----- on their own lines. Use literal newlines. Do not encode the PEM again. Do not edit an existing entry. Confirm the same fingerprint for both stores sharing this manifest. Record the fingerprint, scope and date separately. Keep main-only restrictions and admin bypass disabled. Never place the private key, backup or password in GitHub, Actions, a PR, a ticket or an artifact.

## 5 · Prepare records without a production run

1. In Safari open [Phase 1 CI](https://github.com/nasrinaiv0/movo/actions/workflows/phase1-ci.yml) for the intended main commit. The **Store review details** in Summary separates missing records for both stores, Apple only, Google only and Apple rights. Phase 1 has no review keys. It cannot approve a release.
2. For Apple, have the rights owners first complete the four pre-upload items in [submission-evidence.json](../app-store/submission-evidence.json) with the actual redacted documents under docs/app-store/evidence/. Leave signedDeviceAndLiveBackend for its real device review. These files **change the candidate**. Complete the rights PR and all intended code changes before obtaining the final candidate fingerprint. Google alone does not require the four Apple items.
3. Open an evidence-only PR. Place only approved, public, redacted documents under docs/store-compliance/evidence/. Use the exact row name with one extension, for example accountDeletion.pdf. Accepted worksheet formats are md, txt, pdf, json, png and jpg in lowercase. Keep just one file for each row. Missing, ambiguous, linked or empty documents get no automatic hash. Never upload private contracts, credentials or personal details.
4. On this PR's Phase 1 run, download **MOVO-store-review-draft** from Artifacts within seven days. Tap the ZIP in Files. The evidence.DRAFT.json worksheet fills the fingerprint, paths and SHA-256 of matching files. All 18 rows intentionally start pending. Never overwrite approved records with the draft. Keep the final device and purchase rows pending until verified.
5. Compare the candidate to approved main. On GitHub, edit only the relevant rows of docs/store-compliance/evidence.json, preserving other valid reviews. Use the generated file hashes only after checking records and custody. The authorized reviewer supplies actual reviewed status, reviewer identity and reviewedOn date (YYYY-MM-DD) only for work completed. For schema 2 use ownerReview.md for your decision and set the ownerReview reviewer to exactly `nasrinaiv0`. A stale fingerprint requires fresh review. Both stores share this single register and detached signature. Changes for either store require signing the full register again.
6. For Google, verify Play history separately. Where using a signed history, googleStoreSetup.playHistory must contain highestUploadedOrReserved and verifiedAt as decimal strings, with the latter in UTC Unix seconds from a genuine check within 24 hours. Existing configured Play verification remains mandatory. The worksheet never guesses these values.

## 6 · Reviewer, each genuine review

1. Review the exact source, metadata, underlying records, reviewer authority, dates and the store-specific [requirements](README.md). Obtain the clean candidate fingerprint from the approved main Phase 1 summary. A Git commit SHA is different. Prepare only truthful, redacted evidence and paths, including SHA-256 of each referenced file. Compare file hashes in Shortcuts using Select File → Generate Hash → Show Result. Check all claimed reviews, including Play history if supplied. Reject duplicated JSON keys, ambiguous content, unverified claims or missing required records.
2. Use an evidence-only PR. Download the final raw docs/store-compliance/evidence.json to Files from its reviewed revision. Check the PR summary's candidate matches the approved main candidate. Check the downloaded file against its published digest. Avoid copying JSON into a text editor. Whitespace and final newlines count.
3. Reopen the trusted signer, go offline, unlock the existing backup and compare its public fingerprint to the registration record. Select evidence.json. Read the entire preview and compare its SHA-256 with the exact reviewed summary. Confirm the role reads **Owner review · nasrinaiv0** for schema 2 or **Independent reviewer** for schema 1. Stop if the role is wrong. Confirm only after completing your review. Tap **Sign these exact bytes**. Save manifest.sig to Files, lock and close before reconnecting.
4. Only the detached signature goes in docs/store-compliance/evidence/manifest.sig alongside the reviewed evidence in the PR. Reconfirm candidate and manifest digests after adding it. A change to either requires renewed review and signing. Store workflows still verify metadata, supporting files, the signed review, CI and all other release gates. Signing a manifest does not authorize release or store submission.

## Compatibility and recovery

[The existing verifier](../../scripts/store-compliance-attestation.cjs) uses plain Ed25519 over the raw file bytes, without a separate prehash. Public format is X.509 SubjectPublicKeyInfo DER in standard Base64 PEM. The public fingerprint is SHA-256 of that DER. The detached 64-byte signature is canonical standard Base64, 88 characters including two trailing equals signs. No URL-safe alphabet, JSON envelope or PEM for the signature.

The local v1 backup authenticates its header (MOVO-ED25519-v1, random 16-byte salt, random 12-byte IV, 44-byte SPKI) as AES-256-GCM additional data. PBKDF2-HMAC-SHA256 uses 600,000 iterations. Web Crypto wraps PKCS#8 with a 128-bit tag. The initial key must be extractable for wrapping. Restored signing keys are non-extractable. No server recovery. On suspected loss or exposure stop releases, notify the owner, suspend trust and require documented rotation approval, new verification and re-signing. Never silently replace a key or use test material.

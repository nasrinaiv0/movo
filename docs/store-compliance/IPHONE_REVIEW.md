# Independent compliance signing from an iPhone

The owner manages the GitHub public key. The independent reviewer alone operates the signer and holds the private key. Neither role is granted by tapping a checkbox. No terminal, Mac, store signing certificate or GitHub token is needed on the reviewer's device.

## 1 · Check before creating anything

1. Owner, open [Settings → Environments](https://github.com/nasrinaiv0/movo/settings/environments) in Safari. If needed, use the page menu → Request Desktop Website. In **apple-app-store-release** and **google-play-release** check Environment secrets for **MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY**. Also check [Actions secrets](https://github.com/nasrinaiv0/movo/settings/secrets/actions) and any inherited secret names. Do not copy a value into chat.
2. Ask the authorized reviewer to check their custody record, encrypted backups and recorded public fingerprint. GitHub hides saved secret values. A 403 or missing signature proves nothing about key custody. If any key exists, stop setup and verify its fingerprint with the custodian. If one platform is missing its anchor, establish authorization for that platform before registering the existing public key. Never generate a second pair to fix a missing entry.
3. Only after confirming absence, record the owner's explicit authorization, reviewer identity, date, scope and approved signer revision outside the public repository. Unknown custody, mismatched fingerprints or lost credentials require a separate incident and rotation decision. No automatic replacement.

## 2 · Prepare a trusted link

An independent reviewer or trusted administrator must audit [the single page](../../tools/reviewer/index.html) at the approved commit before use. This PR does not publish it. Use a dedicated, reviewer-controlled HTTPS origin with no application cookies, other scripts, analytics, service workers, HTML rewriting or redirects. Serve only the unchanged index.html as text/html, with Cache-Control no-store and CSP frame-ancestors 'none' in the HTTP headers. For an iPhone-only team, an administrator can use a trusted static host's browser upload of just that file from Files. Do not deploy the repository or upload any evidence or backup.

Compare the served file's SHA-256 with the approved **MOVO Phase 1 CI → Summary → MOVO review inputs** for that exact revision. On iPhone use Shortcuts → Get Contents of URL → Generate Hash (SHA-256) → Show Result. Verify through a separate trusted channel. A second fetch cannot protect against a malicious host. Only proceed if the host and reviewed code are trusted. Avoid PR previews, online key generators, shared devices, extensions and third-party keyboards. The embedded CSP limits connections but cannot authenticate a replaced page. If Safari lacks Web Crypto Ed25519 support, or file recovery fails, stop. Test with disposable material on the intended device first.

## 3 · Reviewer, once authorized

1. On a passcode-protected, updated iPhone set Safari Downloads to **On My iPhone**. Use a password manager to create and retain a unique random ASCII password of at least 24 characters. Keep password recovery separate from the encrypted backup.
2. Open the verified HTTPS page in a new private Safari tab. Enable Airplane Mode and turn Wi-Fi off. Stay disconnected until closing the tab. The page also checks the browser's offline signal.
3. Expand **First time only**. Confirm actual authorization, fill both fields and tap **Generate encrypted backup** once. Tap **Save encrypted backup to Files**. Keep the .movo-key file in reviewer-only storage and a second protected offline location. Never upload it to GitHub, even encrypted. Never share the password or use screen recording.
4. Choose the downloaded backup under **Unlock a saved backup**, enter the password and tap **Verify backup and show public key**. This checks a random challenge. Record the public fingerprint separately. Lock and restore the second copy in a fresh offline session. Compare both fingerprints. Stop on any mismatch. If downloading fails, do not register a key.
5. Share only the public PEM and confirm its fingerprint out of band. Tap **Lock and clear**, close the private tab and only then reconnect. The unlocked session expires in ten minutes. Closing the tab is essential. This is software custody, without Secure Enclave protection or guaranteed memory erasure.

## 4 · Owner, register only the public part

Recheck the secret names immediately before saving. Under each authorized environment select **Add environment secret**. Name it **MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY**. Paste the entire three-line value from **Public PEM for GitHub** unchanged, including -----BEGIN PUBLIC KEY----- and -----END PUBLIC KEY----- on their own lines. Use literal newlines. Do not encode the PEM again. Do not edit an existing entry. Confirm the same fingerprint for both stores sharing this manifest. Record the fingerprint, scope and date separately. Keep main-only restrictions and admin bypass disabled. Never place the private key, backup or password in GitHub, Actions, a PR, a ticket or an artifact.

## 5 · Reviewer, each genuine review

1. Review the exact source, metadata, underlying records, reviewer authority, dates and the store-specific [requirements](README.md). Obtain the clean candidate fingerprint from the approved main Phase 1 summary. A Git commit SHA is different. Prepare only truthful, redacted evidence and paths, including SHA-256 of each referenced file. Compare file hashes in Shortcuts using Select File → Generate Hash → Show Result. Check all claimed reviews, including Play history if supplied. Reject duplicated JSON keys, ambiguous content, unverified claims or missing required records.
2. Use an evidence-only PR. Download the final raw docs/store-compliance/evidence.json to Files from its reviewed revision. Check the PR summary's candidate matches the approved main candidate. Check the downloaded file against its published digest. Avoid copying JSON into a text editor. Whitespace and final newlines count.
3. Reopen the trusted signer, go offline, unlock the existing backup and compare its public fingerprint to the registration record. Select evidence.json. Read the entire preview and compare its SHA-256 with the exact reviewed summary. Confirm only after completing the independent review. Tap **Sign these exact bytes**. Save manifest.sig to Files, lock and close before reconnecting.
4. Only the detached signature goes in docs/store-compliance/evidence/manifest.sig alongside the reviewed evidence in the PR. Reconfirm candidate and manifest digests after adding it. A change to either requires renewed review and signing. Store workflows still verify metadata, supporting files, independent attestation, CI and all other release gates. Signing a manifest does not authorize release or store submission.

## Compatibility and recovery

[The existing verifier](../../scripts/store-compliance-attestation.cjs) uses plain Ed25519 over the raw file bytes, without a separate prehash. Public format is X.509 SubjectPublicKeyInfo DER in standard Base64 PEM. The public fingerprint is SHA-256 of that DER. The detached 64-byte signature is canonical standard Base64, 88 characters including two trailing equals signs. No URL-safe alphabet, JSON envelope or PEM for the signature.

The local v1 backup authenticates its header (MOVO-ED25519-v1, random 16-byte salt, random 12-byte IV, 44-byte SPKI) as AES-256-GCM additional data. PBKDF2-HMAC-SHA256 uses 600,000 iterations. Web Crypto wraps PKCS#8 with a 128-bit tag. The initial key must be extractable for wrapping. Restored signing keys are non-extractable. No server recovery. On suspected loss or exposure stop releases, notify the owner, suspend trust and require documented rotation approval, new verification and re-signing. Never silently replace a key or use test material.

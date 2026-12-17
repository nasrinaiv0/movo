# MOVO Android AAB one-toggle launcher — isolated implementation checkpoint

Date: 2026-12-18 (Asia/Manila)
Verified upstream main: `b0ea3044c937303d6e6ed078a8524ab9bbcf9ecd`

## User experience

Open Actions → **MOVO Android AAB (one toggle)** → Run workflow, on main.
Only one boolean appears: **Use Google Play signing**. Default is OFF.
- OFF dispatches the existing disposable-key test AAB worker. It uses a separate
  monotonic test counter (launcher run number + 36), starting at 37. This is not a
  reservation and is not a Google Play upload code.
- ON requests a canonical Play-signed bundle (normal artwork). Exact source and
  compliance evidence are checked before reservation; the existing worker checks
  them again before signing. The downstream artifact is manually uploaded by a
  human if approved. The launcher never publishes anything.
- Keep the existing Google Play signed AAB (manual) worker and existing
  Owner Branding automation for advanced/seasonal artwork. Never enter a
  guessed artwork digest or source SHA.

## Security and consistency

- New workflow accepts manual main dispatches only, first attempt only, default
  unsigned test mode, pinned action revisions, no persisted checkout credentials.
- OFF has narrow repository Actions dispatch permission and no release
  environment, Play keys, private storage access, or OIDC permission.
- ON has a protected dispatch environment and only contents read / OIDC write.
  No upload key or Supabase service key is copied to GitHub.
- The narrow machine endpoint is feature-flagged OFF by default, separate from
  human owner MFA authorization. A GitHub OIDC JWT is validated against fixed
  issuer/JWKS, signature, audience, repository and owner IDs, environment,
  workflow path, exact reviewed source, main ref, fresh first attempt and runner.
  The live run, main ref, and independent environment approval are also verified.
  Invalid requests do not initialize a privileged storage client.
- The next signed code is MAX(fresh protected Play historical/observed floor,
  verified successful signed-build history, shared private reservations) + 1.
  A private once-per-run marker and atomic no-upsert reservation prevent
  duplicate allocation. Ambiguous or failed requests are never retried or
  recycled automatically. Existing MFA owner automation uses the same reservation
  function; seasonal source/artwork verification and existing worker
  concurrency, independent compliance gate, signing and artifact-only behavior
  remain intact.
- Store upload/submission approval is not established by any successful test
  AAB. No real signing or publication was performed.

## Verification

- Recovered 17 exact upstream blobs from the verified main SHA and verified their
  Git blob hashes using Python. Direct full-repository clone failed TLS
  certificate validation; certificate verification was not disabled.
- Original focused release/branding/compliance tests: 40/40.
- Final focused tests: 57/57 on Node 24.24.0, including 17 candidate tests.
  Test-first failures were reproduced; route tests caught premature creation of
  service clients and the implementation was changed to lazy initialization.
- Python PyYAML structural validation and JavaScript syntax checks passed.
- Full npm test command was attempted; the extracted subset lacks
  scripts/security/install-glob-compat.cjs and installed dependencies.
  Native Gradle/AAB build, GitHub exact-head CI, live OIDC claims and protected
  environment, real private ledger, Vercel deployment, and independent Claude
  review remain unverified. Do not mark production-ready.
- At inspected upstream main, store evidence candidate is null and individual
  review entries pending. Do not fill them with fictional evidence or enable
  signing until real independently signed evidence is accepted.

## Safe rollout (not executed)

1. Apply the patch on a fresh branch from the specified upstream main. Run the
   full repository test suite under its locked Node version (26), actionlint,
   native Android CI and security/static checks. Verify the patch's exact head.
2. Obtain independent security review (Claude Opus 5.5 if available), using the
   accompanying review instructions. Resolve findings before approval.
3. Configure GitHub environment `google-play-dispatch` (main-only, required
   independent reviewers, prevent self-review, no bypass) and set the existing
   independent compliance public key as
   `MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY`. Do not place upload keys or private
   Supabase credentials there. Keep `google-play-release` protected.
4. Deploy the reviewed API changes only with explicit approval. Keep new
   `MOVO_ANDROID_TOGGLE_ENABLED` server flag absent or false until acceptance.
   Existing protected branding dispatch flags, private bucket, narrowly scoped
   GitHub Actions token (read run/approvals/history and dispatch worker),
   exact reviewed main SHA and fresh protected Play verification configuration
   must already be valid. Match reviewed history between the server and
   downstream GitHub protected environment; inconsistent values fail closed at
   the worker and may consume a reservation. Keep the historical Play floor
   accurate (including all prior uploads and reservations); live edit mode is
   only an additional bound and never replaces the historical review.
5. Reconcile and complete the independent store-review evidence for the final
   candidate. Update the protected reviewed main SHA when the accepted commit
   changes. Verify the server and worker use the same review.
6. In staging/controlled acceptance, verify a genuine OFF build creates a
   disposable artifact, and ON is denied with missing/stale evidence, stale
   reviewed SHA, missing environment review, private-storage outage, duplicate
   request or invalid identity. Real ON signing requires separate authorization.
7. For everyday Play builds select the one-toggle launcher; retain independent
   human checks for direct advanced manual dispatches. Direct manual signed
   dispatches do not use the automated reservation ledger, so don't run them
   concurrently with automatic/seasonal releases. Disable direct manual signed
   use by operational policy or separately implement a mandatory reservation
   attestation at the worker before relying on fully unattended release flows.
8. Enable the feature flag only after all gates and cost approvals. No automatic
   Google Play upload, submission, or production rollout.

## Review hot spots

JWT audience, issuer, immutable repository identifiers and JWKS rotation;
environment approval semantics; replay prevention and cross-path storage races;
legacy manual release interactions; source change before worker checkout;
Google Play historical vs live edit bounds; pending evidence; public endpoint
rate limiting; restrictive environment settings; absence of leaked credentials.


## GitHub branch transfer

The owner authorized pushing this candidate, but not paid execution or
production publishing. The transfer targets only
`codex/android-aab-toggle`, with a branch-specific `git.deploymentEnabled`
false entry in `vercel.json` and a CI-skip commit marker. No other Vercel
configuration is changed. Keep the new feature flag off, the existing
worker protected, and main unchanged. GitHub CI/native acceptance and
independent review remain required before promotion.

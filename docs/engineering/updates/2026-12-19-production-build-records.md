# Simplify Apple IPA and Google Play AAB downloads

19 December 2026 · Codex · Based on [main 3c26b0e](https://github.com/nasrinaiv0/movo/commit/3c26b0e6860fc40f100efedc460eddae1dec87b2) after [#496](https://github.com/nasrinaiv0/movo/pull/496).

## Decision and evidence

The owner asked to remove custom review keys and signatures, then clarified that downloading a build should require no paperwork or new setup. Both existing GitHub production workflows keep their empty manual forms. Authorization to build, deliver or publish remains separate.

- [Play #225](https://github.com/nasrinaiv0/movo/actions/runs/50446252215/job/155653905911) and [Apple #6](https://github.com/nasrinaiv0/movo/actions/runs/50446283647/job/155654008657) on bcd5bacc reported the earlier review requirements. [Apple #7](https://github.com/nasrinaiv0/movo/actions/runs/50463585554/job/155708493024) on the new main stopped before compilation on two pending records. Both local build checks reproduced that hold.
- [Readiness #2](https://github.com/nasrinaiv0/movo/actions/runs/50460139714/job/155697621267) saw the Play setting names present, a valid supplied fingerprint, a failed comparison and no configured history. The previous comparison normalized only the pasted value. Formatting may explain the mismatch. The real upload identity still needs confirmation. Presence flags cannot verify private keys or passwords.
- [#493](https://github.com/nasrinaiv0/movo/pull/493) remains a separate draft based on older review rules. No evidence, reviewer decisions or files were borrowed from it. Reconcile any genuine records with the current candidate before delivery. Preserve historical PR notes.

## Behavior and paths

- The Apple and Google production workflows, Codemagic label and `scripts/check-store-compliance.cjs` retain metadata checks. A download never reads the optional build register, delivery worksheet, custom signing key or detached signature. Phase 1, readiness and `scripts/prepare-store-review.cjs` report applicable declarations and rights and licensing as planning notes. Missing notes do not change build eligibility.
- `docs/store-compliance/evidence.json` uses schema 3. Removed one pending signer row. Preserved all 17 substantive rows and the empty candidate. Upload and submission still require a clean checkout, candidate binding, dated human reviews, nonempty regular files in the evidence directory and exact hashes. Earlier schemas need review. Apple delivery retains the separate Apple rights gate, original-only packaging checks and protected TestFlight approval. The IPA receipt and summary in `scripts/apple-release/` distinguish what was checked from what still requires review.
- `scripts/app-icons/play-version-preflight.cjs` never accepts a version from a review document. Keep both freshness checks, provider verification, successful build bounds, pinned seasonal reservations and the existing independent GitHub approval path for eligible manual builds. [Play #193](https://github.com/nasrinaiv0/movo/actions/runs/49752121028/job/153265849059) failed on missing history. Never infer a floor from the requested code.
- `scripts/play-upload-pin.cjs` accepts only a 32-byte SHA-256 value in hex or colon-separated octets. Normalize the protected setting before dependencies and use the same pin for keystore and per-entry bundle verification. A diagnostic input can only compare, never set this value. A blank diagnostic input explicitly records no comparison. Recheck the reviewed scripts, package files and Gradle inputs before access to the key. Add the helper to Android test AAB path coverage.
- The main guide, contributor instructions and store guides reflect this policy. The separate offline utility under `tools/reviewer` is marked legacy. Its isolated compatibility and tamper tests still run. No release step invokes that utility or reads its signature.

## Verification before commit

- Reproduced the original blockers and failing new regressions before the changes. After the changes both CLI download checks succeeded against the pending registers and in a clean temporary directory containing only the validator and metadata. The tests require a real failure for invalid metadata and incomplete upload evidence.
- Locked npm 11.19.1 install, production audit (zero findings), typecheck, 126 targeted Node tests, 14 Apple release tests and actionlint on five workflows passed. The integrity test ran the actual Play shell guard against clean, staged and unstaged fixture edits. JDK 21 disposable signing accepted only the correct certificate and rejected unsigned, missing pin, wrong signer, unsigned addition and tampering cases.
- Apple original-only web build, bundled cloud check, Capacitor iOS sync, asset policy, privacy and Watch checks passed. Local project preparation initially lacked the GitHub runner temp directory. With isolated runner paths and the native marketing version it passed. All 52 web entries checked against the prepared project matched. Examined the archived helper header at mobile width with scripting and network disabled. Native packaging and simulator results will be recorded against the pushed revision in the PR.
- Android toolchain, native bundle and unsigned Gradle tests, iOS toolchain and simulator harness tests, icon checks and the wearable contract passed. No live purchase, trusted Play history, production certificate, physical device acceptance, store delivery or publication is claimed.

## Security, release and rollback

No auth, finance, database, RLS, product, dependency, signing credential or store setting changed. Removing signature-based authorship makes genuine human source review and protected GitHub approvals important. Hashes identify bytes and cannot certify ownership. Keep protected main, exact CI, independent reviews, real platform signatures, upload identity verification and temporary file cleanup. Obtain actual fresh Play history and resolve any certificate discrepancy before signing. Verify Apple credentials during the authorized build. Store delivery requires its own evidence and authorization.

Rollback through a reviewed revert of this change, including the register, validators and workflows together. Pause releases and reconcile any subsequent evidence first. Leave protected credentials and existing approvals under their custodians. No deployment, signing or store action is authorized by this PR.

## Runner portability and CI coverage

[PR #497](https://github.com/nasrinaiv0/movo/pull/497) · Codex · 19 December 2026

On [5152e8b](https://github.com/nasrinaiv0/movo/commit/5152e8b1c8f3347a12dd0f4118fc00e4d2fec12d), the 72-test Apple release command passed with a physical temporary directory. Running with a linked temporary directory, as can occur under macOS /var, reproduced two false negatives for valid fixture evidence. The wider suite also flagged one archived utility fixture. The validator correctly rejects links inside a record path. The tests supplied a linked parent directory outside the record tree.

- Resolve only the temporary fixture roots in `scripts/check-store-compliance.test.cjs` and `scripts/iphone-reviewer.test.cjs`. Keep production validators and all checks against linked registers and linked evidence unchanged.
- Run the actual download metadata commands in the existing `android-test-aab.yml` and `ios-build.yml` jobs. The iOS simulator job also exercises the Apple packaging and compliance tests on macOS without production signing access.
- Verified locally with both layouts. All 127 targeted Node tests passed in each. The 73-test Apple production subset and 14 Python packaging tests passed with the linked parent. Actionlint passed for six workflows. No new operator steps, settings, account access, app, data or signing changes. Revert this follow-up as a unit if necessary.

The first revision passed [Phase 1](https://github.com/nasrinaiv0/movo/actions/runs/50466488416), [finance](https://github.com/nasrinaiv0/movo/actions/runs/50466488365), [Android native security](https://github.com/nasrinaiv0/movo/actions/runs/50466701243) and [test AAB #24](https://github.com/nasrinaiv0/movo/actions/runs/50466488412). The disposable build checked its signature and 1,686 packaged web files. Local web tests passed 2,515 of 2,515. Gradle clean, debug, lint (0 errors, 36 warnings), release unit, R8 bundle and separate Wear diagnostics passed. Bundletool verified the unsigned local diagnostic version 1. No production app or upload authorization resulted. Hosted checks for the new revision will be tracked in the PR.

A read-only API check showed both build environments restricted to main with administrator bypass disabled and no required reviewer rule. GitHub denied the variable and secret inventory requests (403). The separate TestFlight environment was unavailable (404). With no configured Play history or independent dispatch reviewer in the last observed configuration, verify and refresh the protected history before signing. These controls and any approvals remain under owner control. No settings were changed.

# Prepare MOVO store records from an iPhone

To download an IPA or AAB, skip this worksheet and open the [production build guide](OWNER_RELEASE.md). For a store review, use Safari and GitHub. Choose **Request Desktop Website** if controls are hidden. The paperwork needs no key generation, public key registration or detached signature. Leave existing Apple and Google credentials with their custodians.

For [TestFlight Internal Only](../app-store/GITHUB_IPA_RELEASE.md#delivery-review), choose either iPhone target in a fresh protected owner run. The internal workflow verifies the specific export, security, privacy and licensing checks separately from public store forms.

## Optional notes before upload

1. Check the app and the live store forms. Record the declarations that apply to this release. Check the name, artwork, SDKs, data providers and any applicable licenses. If a license is unnecessary, include the reason in the reviewed rights record. Leave uncertain facts pending.
2. Keep original agreements, customer information, secrets and account details private. Prepare a redacted summary for each topic. Save the final files under `docs/store-compliance/evidence/` on a PR branch. Use a plain filename such as `apple-declarations.md`. The same document can serve both stores only if it covers both.
3. Download the exact committed file in Files. In Shortcuts choose **Select File → Generate Hash → SHA-256 → Show Result**. Recheck after any edit, including line endings.
4. Edit just the relevant store in [build-records.json](build-records.json). For `storeDeclarations` and `rightsAndLicensing` supply the real reviewer, `reviewedOn` as YYYY-MM-DD, repository-relative `evidence` path and 64 lowercase hexadecimal characters for `sha256`. Use `reviewed` only once the person has checked the facts. Never use test fixtures.
5. If you commit notes, follow normal PR review, merge authorization and required checks. Apple reports skip the optional worksheet reminders. Google Play retains them. The builder reads neither the notes nor their evidence files. In [readiness](https://github.com/nasrinaiv0/movo/actions/workflows/production-readiness.yml) check the protected configuration separately. The Android number and certificate come from the build. [Check them in Play Console before upload](OWNER_RELEASE.md#before-a-play-upload).

## Prepare delivery or submission separately

For public distribution, Phase 1 groups related Apple and candidate records by topic. A missing reference describes repository coverage only. It does not establish the status of an Apple review. Reuse an existing review when it covers the same candidate and facts. Check any uncovered details separately. The Apple register needs a redacted reference under `docs/app-store/evidence/`. The candidate register needs a dated, hashed record under `docs/store-compliance/evidence/`. Keep confidential originals private. Neither record grants delivery permission.

1. Finish source changes, any optional notes and the [Apple rights register](../app-store/submission-evidence.json) first. In [Phase 1](https://github.com/nasrinaiv0/movo/actions/workflows/phase1-ci.yml) select the exact reviewed revision. Check its commit and source fingerprint. Download **MOVO-store-review-draft** if useful. This blank worksheet grants no approvals.
2. Compare [evidence.json](evidence.json) with the schema 3 worksheet. Supply the exact candidate fingerprint and real dated reviews for applicable common and store-specific rows. Each row uses the same file and SHA-256 rules. The draft never copies a prior decision. Never overwrite existing evidence with a draft. Keep unrelated and unverified items pending.
3. On a clean checkout check the fingerprint again and run the [store validators](README.md#p4--store-evidence-and-engineering-review). Only the register, files under `docs/store-compliance/evidence/` and `docs/PR_PROGRESS.md` are excluded from that fingerprint. Recheck if any other file changes.
4. Keep the separate internal TestFlight authorization, Play upload authorization and store submission decisions. Signed-device, live backend and purchase records are required for submission. The download receipt alone provides none of these approvals.

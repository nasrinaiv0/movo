# Check the IPA request before reserving a Mac

26 December 2026 · Codex · `fix/ipa-review-preflight-20261226` · [Base 84443a2](https://github.com/nasrinaiv0/movo/commit/84443a2a4bfa30007e7c73503f9f277303ca1d25)

## What happened

[Apple run 36](https://github.com/nasrinaiv0/movo/actions/runs/51999482860/job/160776078005) selected **App Store Production Build** with Watch and widgets. The job waited for a hosted Mac and printed a generic request for both reviews. The details were in the job summary. The source and CI checks passed. No build number, signing, archive or delivery step ran.

The owner record covers 1.0.20 on different source. On 84443a2 the two public validators identified four Apple rights and listing records, a mismatched candidate and ten candidate review records. The [Phase 1 worksheet](https://github.com/nasrinaiv0/movo/actions/runs/51986388922) is a draft. No entry was approved or changed.

## Behavior

- [The Apple workflow](../../../.github/workflows/apple-app-store-release.yml) checks the exact dispatch on Linux with read-only repository access and no signing environment. Only the signed targets use this prerequisite. A failed or cancelled request prevents the protected job from starting.
- [Preflight](../../../scripts/apple-release/preflight.cjs) checks the selected operation with the existing validators. A production hold prints the missing entries, source fingerprint, any verified historical owner note and instructions in both the step log and summary. A separately authorized **Download IPA only** run checks metadata. Internal TestFlight checks the clean source and disclosures. The workflow never changes the requested audience.
- The [owner guide](../../app-store/GITHUB_IPA_RELEASE.md#each-release) distinguishes the signed download from delivery. Existing authorization, CI, security, rights, assets, privacy, export, signing and delivery checks remain in place. No changes to credentials, environments, data, app code, purchases or Android packaging.

## Verification

- Reproduced the three failing expectations in the [readiness](../../../scripts/apple-release/readiness.test.cjs) and [workflow](../../../scripts/apple-release/release.test.cjs) tests before implementation. Exercised invalid requests, both incomplete registers, each register separately, a changed candidate, changed evidence and a complete synthetic fixture. The fixture never supplies release evidence.
- Ran the new command against clean 84443a2 without platform credentials or installed dependencies. Public distribution stopped and listed the missing records. The download and internal record checks passed. This did not sign or upload anything.
- For each distribution with Watch and widgets, all 126 Node tests passed. Python passed 47 tests and skipped three that require macOS. Actionlint 1.7.12 passed across all workflows. The offline zizmor scan of the Apple workflow reported the same two low findings on base and branch for a pinned package invocation and a local workflow reference. Neither was suppressed.
- Independently checked [signed Android v228](https://github.com/nasrinaiv0/movo/actions/runs/51999511712). The GitHub digest matched. The public signing certificate matched v227. JDK 21 verified the payload, all 2,362 entry hashes matched, and Bundletool 1.18.3 validated version 1.0. All 1,854 web assets matched the isolated build of 84443a2, including the updated legal pages. No Play Console action was taken.

## Remaining work and rollback

Check the PR head and obtain merge approval separately. Complete the [independent records](../../store-compliance/IPHONE_REVIEW.md#prepare-delivery-or-submission-separately) on the final source. Any change to this workflow or the Apple rights register changes the fingerprint. The configured owner can then start a fresh production run. Apple processing, audience, export questions, physical devices and subscription behavior still require verification. App Review is a separate decision.

To roll back, revert this change through a reviewed PR. That restores the previous timing and messages. Keep the protected checks and existing records in place.

## Update after #532

Claude merged main after [#532](https://github.com/nasrinaiv0/movo/pull/532) with the owner’s request to merge. Only the progress register conflicted, and both entries are kept. The product lookup from #532 and this request check change different files. The code in this PR is unchanged.

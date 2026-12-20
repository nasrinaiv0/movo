# Show Apple delivery holds before the build

2026-12-20 · Codex · `fix/apple-upload-readiness-20261220` · main cf7a082

## Failure and scope

The [release job](https://github.com/nasrinaiv0/movo/actions/runs/50581332114/job/156074945074) signed, validated and saved build 1.0.19. The [TestFlight job](https://github.com/nasrinaiv0/movo/actions/runs/50581332114/job/156081104134) stopped before invoking upload. On the clean source revision the candidate field was empty and all ten required store records were pending. Running the independent Apple rights check also found four pending items. Draft #493 contains pending review material only.

The Apple workflow now checks readiness after dispatch and source checks, before reading Apple history or generating any assets. The report uses the same source, file and rights validators as delivery. A known hold leaves a warning, both lists of missing references, the source fingerprint and a download-only build. The TestFlight job requires explicit readiness as well as the existing owner, target and attempt constraints. It still checks current main, authorization, both evidence gates and the original artifact before upload. The summary distinguishes a skipped upload from an uncertain Apple response. The default download and Watch-only paths skip the readiness step.

Changed `.github/workflows/apple-app-store-release.yml`, `scripts/check-store-compliance.cjs`, `scripts/apple-release/preflight.cjs`, `summary.py`, the related release and readiness tests, README and the [release guide](../../app-store/GITHUB_IPA_RELEASE.md#delivery-review).

## Checks and independent review

- Reproduced both lists on merged #506. Watched new tests fail on the previous scheduling, summary and register error handling.
- Ran Node tests for `scripts/apple-release/*.test.cjs`, iOS readiness, App Store rights, compliance, release CI, store review preparation, production readiness and the iOS icon suite. All 100 passed. Python discovery in `scripts/apple-release` passed 29 with two macOS-only skips. Whitespace checks passed.
- Checked the decision against isolated synthetic commits with no records, only candidate records, changed rights, matching reviews and tampered evidence. Dirty checkouts and invalid JSON stop without emitting a ready result. Diagnostics omit malformed JSON contents. Checked that the final delivery steps still fail closed and that successful signing alone never claims Apple acceptance.

No record was approved or replaced. No credentials, financial data, live settings, schema, signing, delivery or publication changed. Hosted CI and real owner review remain required. Complete the rights records first, review the resulting source fingerprint and supply the dated evidence on that candidate. Only the owner can initiate a fresh protected upload.

To roll back, leave the upload option off and revert this change through a reviewed PR. The old workflow checks pending records during the delivery job and fails there.

## Settings on iPhone

2026-12-20 · Codex · [#507](https://github.com/nasrinaiv0/movo/pull/507)

The [iPhone smoke run](https://github.com/nasrinaiv0/movo/actions/runs/50585679386/job/156089607294) failed at Appearance on 2ee379c. The recording shows search disappearing as UIKit takes over the header. The tap logged at y=316.5 opened Connected Accounts, which routes to Wallet. The iPad check passed. Review showed that the native header mirrors the title and Back but has no search field.

In `src/screens/Settings.css` keep the search control in the web view during that handoff. Only hide the duplicated title and Back. In `ios/App/UITests/MOVOAcceptance.swift` wait for stable geometry before the initial tap and check the current screen for both attempts. Retain the requirement to actually reach Appearance. Added a regression check in `scripts/test-ios-simulator-smoke.py`.

The production build passed. All 52 Settings, native chrome and iOS interface tests and 68 runnable simulator tooling tests passed. In a local synthetic guest session the old CSS lost search. On the rebuilt bundle, toggling the native chrome class in Chromium and WebKit at 390, 402 and 834 points preserved search and opened Appearance in all six cases. Checked screenshots for duplicated controls and inspected the phone row positions. Browser checks exercise only the web side of the transition. A broader local compatibility run exposed an unrelated iOS rail keyboard offset, tracked with the separate navigation work. Fresh hosted iPhone and iPad checks are pending.

No account, permissions, finance, logging or delivery behavior changed. Revert this follow-up to restore the previous header handoff and first tap. Owner evidence and existing release protections remain required.

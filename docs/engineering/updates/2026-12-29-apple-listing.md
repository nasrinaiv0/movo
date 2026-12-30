# Restore the Terms of Use link for MOVO 1.0

29 December 2026 · Codex · [#545](https://github.com/nasrinaiv0/movo/pull/545)

## Incident and correction

The owner supplied Apple's automated message about the missing Terms of Use link in subscription metadata. The draft English description also lacked this URL. The regression test failed with zero links. The [Apple standard EULA](https://www.apple.com/legal/internet-services/itunes/dev/stdeula/) returned HTTP 200. The English draft now includes that standalone URL and the metadata check requires it. Google copy, service terms, subscriptions and prices are unchanged.

The [listing workflow](../../store-compliance/README.md#apple-subscription-listing) runs offline checks on PRs. Only the protected owner operation on verified main can access Apple. It requires a confirmed standard license, the existing app and an exact iOS 1.0 record. Only a repair dispatch can patch the description field in draft or rejected states. Verify all live descriptions independently. No signing, submission, agreement edits or build selection occurs in this operation. Apple may reject further edits or require additional review.

## Verification

The application sources are unchanged from 606de7e. The prior local suite passed 3,546 tests and both platform builds. [Safari capture](https://github.com/nasrinaiv0/movo/actions/runs/52502536611) ran out of time on a single simulator. Split the two builds into serial jobs on fresh Macs with six screenshots each, distinct artifacts and the same 75-minute limit per job. The two workflow regression tests failed before implementing the workflow changes.

Passed 129 Node release tests, the metadata lint, Bash syntax and nine Python toolchain tests. A local routing harness used mock simulator commands with disposable HTTP servers and verified six requests per variant, twelve in the original combined mode and failure on invalid input. Hosted screenshots and simulator tests remain necessary. Check the exact main revision after merge. The owner requested a signed Android download only and Apple delivery separately from review.

## Recovery

If a concurrent edit or Apple error interrupts a repair, run the read-only check before retrying. A retry appends only absent links. If a correction is needed, edit only the affected localized footer in App Store Connect after comparing the current description. Reverting this commit through a PR restores the previous workflow and draft without changing Apple's records. A code revert cannot undo an App Store edit.

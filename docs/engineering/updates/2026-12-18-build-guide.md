# Apple and Google build entry points

18 December 2026 · Codex · [PR #492](https://github.com/nasrinaiv0/movo/pull/492)

The owner authorized merging #490 and #492. [#490](https://github.com/nasrinaiv0/movo/pull/490) merged at c465581 after 17 successful checks and the conditional branding skip. Merging that main revision into #492 reproduced the expected combined tree, 841c7014. Both histories remain in the register.

The README now separates simulator and disposable bundle tests from protected builds. Phase 1 shows Apple and Google Play records separately, with links to test workflows and the guide. The summary checks for evidence files only. Full signature verification, version checks and owner approvals remain mandatory in the release workflows. No signing credentials, store operations or live configuration changes.

Node 26.14.0 passed all 123 release tests. The new test covers incomplete Apple evidence, an absent signature, an unverified file and links to the two test workflows. The preceding #492 head passed iPhone, iPad, native Android, disposable AAB and R8 checks. Recheck the new commit and final main separately. A reviewed revert of the guide, summary and test restores the previous presentation without changing signing policy.

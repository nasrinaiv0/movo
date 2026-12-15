# Hide scrollbars throughout MOVO

Codex, 2026-12-15. The owner requested that the scrollbar in Upgrade MOVO and all other scroll indicators in MOVO disappear. Base commit a770b806ce44b889a91e053d3861a2a8de047e3f.

## Changes

All six HTML entry points in public load scrollbars.css. The stylesheet hides standard and WebKit indicators without changing overflow, scroll snapping, focus or input behavior. AdaptiveLayout.css, DeviceLayout.css and OwnerWorkspace.css no longer reintroduce thin bars. The offline shell and portable server include the same public CSS resource. The iOS MainViewController, Android MainActivity, MOVOWatchApp and WearActivity hide their own native indicators.

## Evidence

- CI-mode Node 26 build passed typecheck, 15 prebuild tests and 2,272 tests in 325 suites. The offline and portable-server tests cover the cache, content type and CSS rules. The source and built stylesheet shared SHA-256 b0493d1fd5de7cb5b1be29dbfb28c4094e5d93174340b3134726cd47a862887e.
- Chromium with its default scrollbar suppression disabled checked the 430×932 dark layout and the 1180×600 light layout. Page Down, Home and wheel input moved the plans list. Touch input on the phone moved it back. The final plan details remained visible. Both layouts reached the end of Appearance and its two horizontal strips. The five standalone pages kept their root indicators hidden.
- All 12 wearable contract checks passed. Native compilation, simulator checks and physical-device verification remain separate.

## Impact and rollback

No changes to financial records, permissions, billing, authentication or APIs. Revert this change to restore platform scroll indicators and the earlier offline shell. Scrollable lists still respond to native gestures and keyboard navigation.

## Follow-up on PR #447

Codex identified one more customer surface in `api/download.js`. The iPhone referral page is generated on request and now links to the same stylesheet as the six static HTML entry points. The code, copy action and allowlisted redirects are unchanged. Added a regression assertion in `src/lib/referralApi.test.js`. Moved this PR’s progress entry away from the insertion point in the newly opened bottom-bar PR #449 to prevent a merge conflict.

All eleven workflows passed on [680854f](https://github.com/nasrinaiv0/movo/commit/680854f81bec0be389d7129205d04ac6e10b1691), including the [two Apple simulator families](https://github.com/nasrinaiv0/movo/actions/runs/49438900514) and [two Wear OS profiles](https://github.com/nasrinaiv0/movo/actions/runs/49438900480). A combined local build with #448 and #450 passed 2,367 tests and 15 prebuild checks before the referral follow-up. For this change all 34 referral tests passed, and Chromium scrolled the actual generated page to the end at 568 × 195 dark and 320 × 225 light with native scrollbar suppression disabled. Only the local document, script and stylesheet were requested. No live store or referral was used. Revert the link and test together to undo the page change. Hosted checks on the updated head, independent review and physical-device QA remain separate.

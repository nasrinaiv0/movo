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

# Native guide sheet and larger dock selection

2026-12-21 UTC · Codex · [#508](https://github.com/nasrinaiv0/movo/pull/508) · `feat/first-open-guide-20261219` · main `13ec4c0`

The owner requested iOS frosted glass on the tutorial controls and both the dock and its larger selection. The [prior revision](https://github.com/nasrinaiv0/movo/commit/9ed48f5f2a9a22871fc39cb1924593289aa4aec5) passed 2,556 tests in 341 suites and ten hosted workflows. Its [iPhone 17 and iPad A16 screenshots](https://github.com/nasrinaiv0/movo/actions/runs/50675813618) showed clear Welcome and sign-in titles, original provider marks, plain accent header actions and an unfilled All themes link. [Earlier implementation notes](2026-12-20-first-open-and-ios.md) cover the rest of #508.

## Implementation and data

- `src/components/MovoGuide.js`, `src/components/Onboarding.css` and `src/lib/nativeSheetGlass.js` measure the playback panel after entrance and expose its background to UIKit. Playback, captions, the scrubber, playback rate, steps, hit targets, focus and VoiceOver stay in WebKit. The iOS sound and size actions retain the unfilled accent style. Scrolling, rotation, zoom, dismissal, modal overlays and accessibility preferences can restore the ordinary surface.
- `ios/App/App/MovoNativePlugin.swift` and `SheetGlass.swift` install a system glass panel with a softly tinted, opaque underlay beneath the web content. The guide supplies an ephemeral ID, geometry and theme colours. It does not snapshot video, account pages, credentials or records. The web surface becomes transparent only after a successful native response. Earlier iOS versions use system blur. Reduce Transparency keeps solid backgrounds.
- `ios/App/App/GlassChrome.swift` lets the native outer capsule sample scrolling content directly. The moving selection uses a separate clear system glass effect with the system fill. The horizontal selection changes from 44 to 48 points high and grows 10 points wider within the existing 54-point bar. The 46-point targets, lower safe-area spacing, rail insets, accent icons and reduced-motion behaviour remain. Android navigation, account flows, entitlements, databases, signing and public release evidence are unchanged.

## Verification

- Tests in `src/lib/nativeSheetGlass.test.js` failed before the new bridge. A WebKit run caught a two-point padding change after enlarging the video. The regression test covers measuring the border box and waiting for the entrance transform to finish. `ios/App/UITests/MOVOAcceptance.swift` captures the player, enlarged video, steps and restored playback before continuing through setup. `scripts/test-ios-simulator-smoke.py` checks those transitions.
- Passed 124 tests in ten UI suites, 127 Node checks, 71 simulator harness tests, five toolchain cases and 12 Watch checks. Python release tests passed 35 with three platform-specific cases left to macOS. The restricted Node run could not spawn OpenSSL. The repeat used synthetic signing fixtures and passed.
- Built the staged tree `fd375e4075` in an isolated folder. App Store asset checks, offline packaging, Capacitor sync, cloud configuration and all 52 generated web files passed. In Chromium and WebKit, 81 measurements against a simulated iOS bridge matched the live panel exactly across English and Arabic, light and dark appearance, rotation, motion preferences, return from Steps, playback, speed, chapter selection, scrubbing and replay. These tests measure geometry. The hosted iOS run verifies native rendering.

## Follow-up and rollback

Inspect the new hosted iPhone and iPad renders, including the frosted guide, selected Wallet and Menu positions, the active icon and the iPad rail. Physical-device review, merge, production deployment and Apple delivery require separate decisions. To roll back, revert this follow-up and rebuild native and web assets together. Preserve the earlier Welcome correction and release work. Drafts #493, #504 and #512 are separate. #512 shares app shell and generated locale files with earlier #508 work. Reconcile those files with the other author if either draft lands first.

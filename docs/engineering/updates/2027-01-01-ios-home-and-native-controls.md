# Keep the Home balance visible and use native controls on iOS

1 January 2027 · Codex · [Branch](https://github.com/nasrinaiv0/movo/tree/ui/ios-native-controls-20270101) · [Starting main](https://github.com/nasrinaiv0/movo/commit/7daaa4cc73e84ef524352ca80d2f6311a65080c1)

## Report and evidence

The iPhone screenshot shows a large empty area where Total Balance and the month selector belong. The Gemini mascot extends towards the status bar. The owner also requested native switches across MOVO and native glass controls for transaction entry, Money Flow, billing cycles, Appearance and legal navigation.

With fictional data, a failed SVG image mask removed the whole balance surface, including its live text. A partial scroll hid the month before it crossed the header. An obsolete observer could also overwrite a new header measurement. The old mascot calculation placed the top of an 84 pt portrait 18 pt into the safe area with a 59 pt inset and 54 pt header. These are reproducible failure modes. The original device's compositor state is unknown.

## Implementation

- `NotchedBox` tests the actual rounded clip path. `notch.js` reflects the path and arc direction in RTL. Older engines retain the SVG fallback. Home avoids filtering the entire iOS card and calendar together. The existing base shadow remains.
- `useUnderHeader` uses the inset already supplied by the native header, ignores obsolete callbacks and reads the latest observation. The portrait stays inside the safe area while the greeting follows the native buttons. Hiding the balance on purpose still works.
- `MovoNativePlugin` advertises the new capability. `ControlGlass.swift` renders passive UISwitch, UISlider, UISegmentedControl and UIButton faces over measured controls. The host uses the system glass button configuration on iOS 26 and later and thin material on earlier systems. It reuses controls and skips unchanged items during drags.
- `nativeControlGlass.js` and `nativeSettingsControls.js` limit the new bridge data to geometry, presentation state, four opted-in range fractions, predefined translated choices, fixed icons and a drawn “Aa” sample. No switch descriptions, merchant text, account names, filter values, financial records or receipts are sent. WebKit owns touch, keyboard focus, form state, plan gates and accessibility. Native faces ignore hit testing and hide from VoiceOver.
- The shared Toggle covers both the WebKit system switch and the older fallback. Six captions now point to a single input or button by ID, avoiding nested labels. Switches and sliders still use UIKit when decorative glass is off. Web controls stay visible while scrolling, on missing acknowledgement, in unsupported hosts and when layouts wrap. Inset or text scale changes remeasure their positions. Unrelated taps no longer measure the controls.
- The transaction sheet has close, type and scan controls. Money Flow and legal tabs follow their real segment widths. Transactions keeps its original billing cycle select. Appearance covers plan and app accents, clarity, edge lighting, depth, Home header style, scenery visibility, font and text size. The desktop and Android views keep web controls.

## Validation

The first focused runs exposed mask, scroll, geometry and native handoff failures. A full run flagged a literal CSS test path as a missing translation. The fix tests the actual computed shape and leaves the translation gate intact. Two further regression tests caught unnecessary layout reads and stale frames after a native inset update.

- 121 focused tests passed across 16 suites. The local simulator orchestration suite passed 89 tests. It does not run Xcode.
- WebKit and Chromium passed 16 scenarios combined. Each engine rendered Home at widths 320, 375, 402 and 430, checked an intentionally hidden balance at 390, and exercised three groups of interactive controls. The 402 pt case used a fictional Gemini profile, a zero balance, a 59 pt inset and a disabled SVG mask. Checks included painted pixels, the privacy eye, month dialog, partial scroll, restoration, switch acknowledgement, controls inside the front sheet and navigation. The fixture simulates native acknowledgements. It cannot draw UIKit.
- `CI=true GENERATE_SOURCEMAP=false npm run build` passed on Node 26. Results include 20 Node tests, translation checks, type checking, 3,592 tests in 422 suites, an optimized build and 341 offline resources. The linked PR tracks native checks for the pushed revision.
- To repeat the UI checks with Playwright and pngjs available, run the following commands from the repository root. Set `OWNER_QA_WEBKIT` and `OWNER_QA_CHROME` only if using non-default browser executables.

```sh
NODE_ENV=development BABEL_ENV=development MOVO_UI_QA_ENTRY=galaxy node scripts/ui-qa/build.cjs
node scripts/ui-qa/ios-home-and-controls.cjs
python3 -B scripts/test-ios-simulator-smoke.py
```

## Device checks and rollback

Review the [iOS builds for this branch](https://github.com/nasrinaiv0/movo/actions/workflows/ios-build.yml?query=branch%3Aui%2Fios-native-controls-20270101) and both device jobs. The iPhone XCTest records Home at rest and after scrolling, the settings switch before and after a tap and restore, plus the Glass clarity and Text size sections. Verify Gemini, large text, right-to-left layout, VoiceOver, Reduce Transparency, rapid tab changes, rotation, drag cancellation and restoring from the background on a physical device before publishing.

No schema, entitlement, receipt, signing or deployment change. To roll back, revert this change on a reviewed branch and rebuild web and iOS together. No database operation is needed. A web bundle on an older binary keeps its web controls through capability detection.

## Recovery test follow-up

1 January 2027 · Codex · [PR #554](https://github.com/nasrinaiv0/movo/pull/554)

[Phase 1 on 8d921f5](https://github.com/nasrinaiv0/movo/actions/runs/53123169824) and the first local production build passed. A repeat local run caught a timing assumption in `src/AppPreferenceIsolation.test.js`. The test allowed the asynchronous retry one 90 ms pause before it expected Home. With the same fictional ledger delayed for 110 or 180 ms, the check could run before the read finished. The original assertion at line 165 failed with a 180 ms response. The app eventually restored the correct balance.

The test now deliberately holds the response. It checks that the retry reaches the ledger, navigation stays hidden and no empty workspace is persisted while the request is pending. Once released, the test waits for navigation and verifies the saved opening balance of 429.35. Each wait is bounded. The same delayed case passed, followed by all 44 account-isolation tests. No app, session, storage or entitlement behavior changed. Reverting this follow-up restores the previous timing-sensitive test.

## Keep Menu visible

1 January 2027 · Codex · [PR #554](https://github.com/nasrinaiv0/movo/pull/554)

All 11 workflows on [d5bd1eb](https://github.com/nasrinaiv0/movo/commit/d5bd1eb888a7f897d1eb932a54830927e3c0ded6) passed, including [iPhone](https://github.com/nasrinaiv0/movo/actions/runs/53124059494/job/164505664404) and [iPad](https://github.com/nasrinaiv0/movo/actions/runs/53124059494/job/164517610376). Visual inspection of the iPhone screenshots `MOVO-appearance-text`, `MOVO-switch-changed` and `MOVO-switch-restored` showed a switch covering the Menu symbol after scrolling. The In-App Alerts switch itself changed and restored correctly.

Capacitor uses the web view as its root view. Navigation and the passive control overlay share that parent. Appending the overlay last could draw a scrolling switch in front of a fixed bar. WebKit cannot detect these native siblings through hit testing. Insert the overlay immediately above the page scroll view, which keeps the navigation layers in front regardless of creation order. If the expected parent is unavailable, leave the host unattached so the bridge declines the overlay and WebKit keeps the original controls. No new layout measurement, device offsets or changes to hit targets are needed.

The new order check failed on the original implementation. With the change, five suites passed 96 tests and the simulator workflow suite passed all 89 tests. Recheck the three captures on the new commit, verify that all four squares in the Menu symbol are visible and that switches and sliders still render. On iPad check the side rail. Also check scrolling and taps on a device with VoiceOver enabled. The PR records current build results. Reverting this follow-up restores the old ordering and can bring the overlap back.

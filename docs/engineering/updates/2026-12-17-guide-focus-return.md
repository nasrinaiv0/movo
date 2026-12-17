# Preserve focus when returning from the MOVO guide

17 December 2026 · Codex · `fix/movo-guide-return-focus-20261217` · [base b0ea3044](https://github.com/nasrinaiv0/movo/commit/b0ea3044c937303d6e6ed078a8524ab9bbcf9ecd)

## What happens

[PR #456](https://github.com/nasrinaiv0/movo/pull/456) merged the compact controls. A post-merge test found an intermittent focus problem when returning to Welcome. Start the existing guide, choose a chapter, enlarge the player, then use browser Back twice. The first Back restores the controls. The second returns to Welcome. The Play button should remain focused so a keyboard user can reopen the guide with Enter.

Before this change, the guide focused the correct button, then Welcome sometimes moved focus to the surrounding dialog. In one WebKit trace that happened 19 ms later. The ordering depends on whether the browser's next animation frame runs before React's passive effects. Both Chromium and WebKit reproduced it.

## Change and regression coverage

- `src/components/Walkthrough.js` focuses the Welcome dialog on entry only when focus is outside it. A child control that already has focus keeps it.
- `src/components/Walkthrough.test.js` verifies initial dialog focus and deterministically exercises a guide return before Welcome's effect runs. The new assertion failed before the fix and passed afterward.
- `scripts/ui-qa/launch-guide.cjs` checks both browser Back presses after enlarging the video. The test verifies that the Play button retains focus across subsequent frames at 390 × 844 and 568 × 320 in light and dark themes.

## Validation and review

- On the base commit, the web production build passed all 2,458 tests across 336 suites. All 24 standard guide layouts passed. Separate browser Back checks exposed the missed case.
- With the fix, the seven focused suites passed all 64 tests for Welcome, guide playback, setup, back navigation and translations. Chromium and WebKit each exercised 390 × 844, 568 × 320, 320 × 960 and 1280 × 800 on a local build. The guide retained position, mute and speed on collapse, returned focus on dismissal, and opened fresh on the next visit. No page errors or external writes were observed.
- A separate code review found no blocker and recommended covering the short landscape case in the permanent browser script. That case is included. Syntax and whitespace checks passed. ESLint reported the same existing redundant region role on the import preview as the base revision, with no errors.
- The PR records the complete production rerun and hosted checks for the submitted commit. Browser tests do not establish physical-device or screen reader behavior.

## Scope and rollback

Only focus behavior on Welcome changes. The existing video, transcript, [compact layout](2026-12-16-compact-movo-guide.md#before-and-after), navigation handlers, data import and setup choices are unchanged. No storage, permissions, analytics, API, database, financial, privacy or release settings changed. Revert this commit to restore the previous focus behavior without data repair. Signing, store submission and production rollout are outside this change.

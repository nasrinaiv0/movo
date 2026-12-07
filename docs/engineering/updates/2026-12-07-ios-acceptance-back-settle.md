# iOS acceptance: Appearance Back settles and presses once more only while Appearance stays (2026-12-07)

## Problem
`testGuestPlanningAndDeepLinkEntitlementGate` failed intermittently with "Back must return to Settings" on
#387, #388 and earlier main runs, on iPhone and iPad, with native chrome and with the web header. The
accessibility tree printed after the failure (#388, 29256db1) still showed Appearance-only content (the Text size
slider, the "Groceries" preview, "Home Currency PHP · ₱1,234.50"), so the Back press had been absorbed without
navigating. Two paths absorb a press: the test swipes the web view to bring Back into view and taps at once (a tap
during deceleration stops the scroll), and native chrome deliberately drops a Back tap whose target is being
re-synced (`nativeChrome.js` re-syncs instead of guessing).

## Change (test only; no app code)
- After any swipe, wait until the Back button's frame is steady before tapping.
- If Settings has not appeared after 6 s and Appearance is still showing ("App icon" exists only there), print a
  note and press Back once more, as a person would. A second press is never sent once Settings is showing.
- The "Back must return to Settings" assertion and its diagnostics are unchanged.

The initial retry gate could become stale while waiting for the frame or the Back control. The retry now
rechecks Appearance and Settings immediately before the tap. If the first navigation is already underway, the
test still waits for Settings, preserving the previous minimum wait for slow navigation.

## Validation
The 22 native bridge Jest tests passed. The pending macOS `build-ios` job is the Swift compile and simulator check.

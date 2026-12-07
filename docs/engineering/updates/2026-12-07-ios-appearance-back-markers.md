# Identify Appearance at the Back position in iOS acceptance

Date 2026-12-07. Contributor Codex.

On post-merge run `47848196771`, iPad XCTest reported that Back had left Appearance visible. The accessibility summary identified a hittable web Back button, no native chrome buttons, and the Appearance-only `Scenery visibility` slider. The test had used `App icon` as its retry guard even after scrolling back toward the top. It had also watched the Back button frame, which can be stationary while its surrounding content scrolls.

In `ios/App/UITests/MOVOAcceptance.swift`, use `All themes` or `Scenery visibility` to recognize Appearance around the Back position. Use the page content frame for scroll settling. Keep the single conditional retry, check the active screen immediately before tapping, and still require the Settings Theme row. Print the retry outcome and markers after the accessibility tree so they survive the workflow log limit.

The first commit updates XCTest and its engineering records. Revert the test change to restore the earlier locator behavior.

The iPhone run `47860056791` later reproduced the Back failure with a hittable web Back button at `(18, 72)` and the previous native bar still exposing only Search, Notifications, and Settings. The native `UIView` spanned the web Back button and received taps on its blank background. `ios/App/App/GlassChrome.swift` now routes bar hits to native controls and lets background hits reach the underlying web view. This preserves native buttons, layout, accessibility labels, and appearance. The native workflow must verify the combined fix. Revert the hit-testing change to restore the old overlay behavior.

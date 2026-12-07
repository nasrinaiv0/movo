# Identify Appearance at the Back position in iOS acceptance

Date 2026-12-07. Contributor Codex.

On post-merge run `47848196771`, iPad XCTest reported that Back had left Appearance visible. The accessibility summary identified a hittable web Back button, no native chrome buttons, and the Appearance-only `Scenery visibility` slider. The test had used `App icon` as its retry guard even after scrolling back toward the top. It had also watched the Back button frame, which can be stationary while its surrounding content scrolls.

In `ios/App/UITests/MOVOAcceptance.swift`, use `All themes` or `Scenery visibility` to recognize Appearance around the Back position. Use the page content frame for scroll settling. Keep the single conditional retry, check the active screen immediately before tapping, and still require the Settings Theme row. Print the retry outcome and markers after the accessibility tree so they survive the workflow log limit.

This change affects XCTest and its engineering records. The app uses the same navigation, layout, API, and database files as `main`. The native workflow is the test of record. Revert the test change to restore the earlier locator behavior.

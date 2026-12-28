# Widget gallery and Show amounts

Codex, 28 December 2026. Started from [main at 9b426c5](https://github.com/nasrinaiv0/movo/commit/9b426c591059f8961b3d5d9d74bd7d1f6d926d4d) for Nas's widget report.

## Symptoms and corrections

- The text beside a switch was a plain span. Taps on it did nothing. In a synthetic 390 × 844 session, revealing amounts also pushed the switch from y = 637 to 747. `WidgetSwitch.js` and `src/components/Toggle.js` associate the label with either the iOS switch input or the drawn button, without nested labels or a second click handler. `Gallery.js` and `gallery.css` place Show amounts above the resizing preview and keep Save within reach. `SessionForm.js` uses the same label behavior. A temporary Live Activity still requires a current, unprotected session to show amounts.
- A single value represented both the saved choice and the current disclosure rules. Editing an accent while offline reset an earlier opt-in. A user can now set the per-card preference even while masked, see the reason and revoke the choice at any time. Saving still requires an explicit tap on Save or Show on Home Screen. New cards remain private. The grey switch reported by Nas is editable for guests too. Protected guests cannot share amounts. The reason appears beside the switch in the 12 complete language catalogs. The gallery grid, detail rows and preview respect masking.
- Native rejection triggered a global reset which revoked the active publisher. `bridge.js` clears stale content inside the same serialized queue. `Publisher.js` prioritizes saved choices, retries a failed write once with fresh guards, and cancels superseded work. Account revocation and global clears still invalidate the old publisher.

## Safety and review

No change to ledger writes, subscriptions, database, native schemas, signing or account storage. The existing encrypted, per-owner setting stores the opt-in. The native packet still independently enforces owner, workspace, balance visibility, plan, data freshness and time limits. App Lock or profile protection, an offline copy, a hidden balance and a change of account continue to prevent disclosure. A pending delivery cannot send amounts in the background. WidgetKit and the Android launcher own the final refresh timing.

## Evidence

- Before the correction, five new tests detected both label failures, disabled signed-in choice, lost offline preference and blocked delivery. A second pass caught a delayed save and a retry that would send after backgrounding. `src/companion/widgets/Amounts.test.js` also covers protected profile previews, revocation and bounded retries.
- 110 tests passed across widget, profile protection and toggle suites. All 17 companion and Apple widget packaging tests passed. Type checking passed.
- Local Chromium with the real gallery, synthetic records, isolated browser storage and external requests blocked passed tap, save, reload, mask and revoke flows. Tested 320 and 390 px English, 430 px Filipino, 390 px Arabic RTL and 768 px English across light and dark themes. The switch moved less than two pixels in the 390 px check, Save was visible and label and switch both had at least 44 px targets.
- The full local production web build passed 3,490 tests across 417 suites before the final guest and translation refinements. The first run hit a timing-sensitive damaged-preferences assertion. All 44 account tests passed separately and in the repeat run without an auth change. Existing React test console warnings include `act` and boolean `inert`. The focused 110 tests and all five layouts passed again with the guest change, including three regression checks that first failed. Verify the final commit in CI.

The two pictures below use sample data. The second shows the saved choice with App Lock active.

| Visible daily summary | Protected daily summary |
| --- | --- |
| ![Sample amounts after saving](2026-12-28-widget-visible.png) | ![Saved choice with amounts masked](2026-12-28-widget-protected.png) |

## Release and rollback

Run the pull request checks for this commit, including unsigned Apple companion surfaces. Verify actual Home Screen refresh on iPhone and Android after saving, locking, deactivating the widget and switching accounts. The Xcode runner for release 40 built an earlier commit. A fresh owner dispatch from updated main is needed for a signed build containing this patch. Reverting this patch restores the previous controls and queue behavior without a data conversion.

## Integration on 28 December 2026

Codex merged main 3746944, including the Apple ID changes and the welcome test correction. Both sides of the progress log were preserved. No widget behavior or other runtime code changed during conflict resolution. The prior iPhone failure was in the welcome screen contrast test addressed by #539.

The integrated tree before this note and register entry matched the tested tree 742ca6d8e8424915a8a7d3b36a8680e639458bf8. Passed 167 Jest tests across ten widget, switch, billing and native purchase suites, 17 packaging and companion checks and TypeScript. Rechecked the attached visible and protected previews. Hosted native evidence is separate. No signing, store activity, schema or privacy policy change. The existing rollback instructions apply.

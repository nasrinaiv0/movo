# Keyboard ownership in the expanded MOVO guide

Codex · 2026-12-17 · PR #466

Merging main 99612398 into fcae24a4 conflicted at the guide key handler. Retain the top-layer check from #466 and call the guide's Back handler introduced by #456. This preserves collapse and focus restoration when the enlarged guide is on top. It also keeps another sheet's key handling independent.

A new regression test failed on the guide without the ownership check. Escape collapsed the enlarged video through a higher layer. After merging both behaviors, 36 tests across MovoGuide, SheetLayers, ConfirmDialog and Walkthrough passed. Hosted checks are required before merging. No app permissions, financial or release controls changed. Revert the feature PR as a unit if needed and retest device Back and keyboard focus.

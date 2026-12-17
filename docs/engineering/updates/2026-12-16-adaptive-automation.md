# Keep setup and key controls readable in narrow panels

Codex · December 16, 2026 · #439 · parent 91f875ce

FE-003. Consolidated automatic logging controls and corrected RTL review link and hint direction. No prompt, key, registration or clipboard logic changes.

The baseline had conflicting action and style grids in App.css, partially overridden in Workspace.css. Chromium already fit the actions in all 40 layouts. The confirmed defect was the review URL inheriting RTL direction and fallback English punctuation moving to the beginning of lines. Keep the URL LTR and let translated paragraphs determine direction. A single intrinsic action grid now sizes against each panel width, with wrapping labels and a 48px minimum height. Removed the duplicate mode overrides.

On Node 26, npm test -- --runInBand --runTestsByPath src/components/AutoLogSheet.test.js src/lib/autoLog.test.js passed 31/31 in two suites (exit 0). The new direction assertion failed first on the original source (30 passed, one failed, exit 1). The test also verifies the displayed link matches the copied key-free value. The first browser harness selected both disclosure elements and was corrected to target Advanced only.

Run NODE_ENV=development MOVO_UI_QA_ENTRY=automation node scripts/ui-qa/build.cjs then node scripts/ui-qa/automation.cjs with Playwright and OWNER_QA_CHROME set to Chromium. Before and after ran 40 layouts each (exit 0), 320/375/390/768/1280px, English and RTL, 100% and 130% computed text, light web and dark simulated Android, synthetic signed-out state. Post-change also asserts computed URL direction inside both layouts. See evidence/2026-12-16-actions for representative pairs. No device clipboard or live registration exercised. Real keyboards, font scaling and authenticated device tests remain open.

## Paths including this record

- docs/PR_PROGRESS.md
- docs/engineering/updates/evidence/2026-12-16-actions/after-320-android-rtl-130.png
- docs/engineering/updates/evidence/2026-12-16-actions/after-375-web-rtl-130.png
- docs/engineering/updates/evidence/2026-12-16-actions/after-768-web-ltr-100.png
- docs/engineering/updates/evidence/2026-12-16-actions/before-320-android-rtl-130.png
- docs/engineering/updates/evidence/2026-12-16-actions/before-375-web-rtl-130.png
- docs/engineering/updates/evidence/2026-12-16-actions/before-768-web-ltr-100.png
- scripts/ui-qa/build.cjs
- src/App.css
- src/Workspace.css
- src/components/AutoLogSheet.js
- src/components/AutoLogSheet.test.js
- scripts/ui-qa/automation-entry.jsx
- scripts/ui-qa/automation.cjs
- docs/engineering/updates/2026-12-16-adaptive-automation.md

Independent review, native acceptance and owner approval are outstanding. No production, database, financial write, authentication or entitlement changes. Revert the source change to roll back without resetting user data.

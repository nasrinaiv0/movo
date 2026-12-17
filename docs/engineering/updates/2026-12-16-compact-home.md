# Compact the Home header while preserving touch targets

Codex · December 16, 2026 · #439 · parent 4f8cf2c6

The 359px rule forced utilities onto a separate row. Keep them beside the greeting and place the date below them.

On e6725167 the updated Jest assertion failed before the change and 40 tests passed after it. npm run build and typecheck passed. Chromium at 320px measured 130 to 82px and 182 to 108px with the date. Three cases remain under investigation including 280px scenery with the date and tablet resize hit testing. Rechecking on 4f8cf2c6 and adding holiday glimmer.

## Paths including this record

- docs/PR_PROGRESS.md
- src/App.css
- src/components/HeaderButtonSpacing.test.js
- scripts/ui-qa/home-header.cjs
- docs/engineering/updates/2026-12-16-compact-home.md

Independent review, native acceptance and owner approval are outstanding. No production, database, financial write, authentication or entitlement changes. Revert the source change to roll back without resetting user data.

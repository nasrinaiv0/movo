# Improve owner console keyboard access and layout

Codex · December 16, 2026 · #439 · parent 4f8cf2c6

FE-009. Added owner chart, drawer and table regression cases. Chromium with synthetic users on e6725167 found activity overflow at 320px, chart keyboard failures and drawer focus problems. Implementation and current baseline validation pending.

## Paths including this record

- docs/PR_PROGRESS.md
- scripts/ui-qa/owner-console.cjs
- src/owner/OwnerAnalytics.test.js
- src/owner/OwnerStudio.test.js
- scripts/ui-qa/owner-layout.cjs
- docs/engineering/updates/2026-12-16-owner-density.md

Independent review, native acceptance and owner approval are outstanding. No production, database, financial write, authentication or entitlement changes. Revert the source change to roll back without resetting user data.

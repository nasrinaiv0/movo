# Rank local financial reminders within the active account

Codex · December 16, 2026 · #439 · parent 4f8cf2c6

The existing briefing has static tips and no ranking contract. Introduce typed, pure local candidate generation from existing renewal, limit and savings summaries with civil day expiry, stable scoring, threshold, deduplication and a three-item cap. Filter by owner and generation, entitlement, masking, opt-out, dismissal, completion and snooze. Quiet hours use device-local wall time. No telemetry, notifications, raw record persistence or automatic financial actions.

The new suite failed before implementation with the module missing. TZ=America/New_York npm test -- --runInBand --runTestsByPath src/lib/habitInsights.test.js src/lib/insights.test.js passed eight tests in two suites. npm run typecheck exited 0. UI integration, translated presentation and independent review still pending.

## Paths including this record

- docs/PR_PROGRESS.md
- src/lib/habitInsights.test.js
- src/lib/habitInsights.ts
- docs/engineering/updates/2026-12-16-local-insights.md

Independent review, native acceptance and owner approval are outstanding. No production, database, financial write, authentication or entitlement changes. Revert the source change to roll back without resetting user data.

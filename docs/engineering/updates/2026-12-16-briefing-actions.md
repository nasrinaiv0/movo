# Connect local suggestions to the existing briefing

Codex · December 16, 2026 · #439 · parent 82d33df8

The new suggestions now open the existing subscription, goal and spending-limit views for review. The briefing respects the existing entitlement, owner transition and balance masking. Session-only settings offer dismissal, snooze to the next civil day, reset, disable and automatic Monday or daily cadence. Automatic presentation checks quiet hours and the owner epoch. It does not initiate a payment, mutate a financial record or schedule a push.

TZ=Asia/Manila npm test -- --runInBand --runTestsByPath src/lib/habitInsights.test.js src/lib/insights.test.js src/components/BriefingActions.test.js src/App.test.js passed 80 tests across four suites, npm run typecheck exited 0. Session controls clear on restart. No new persisted schema or tracking approved. Full production build, localized copy review, real-device QA and separate Claude design review remain open.

## Paths including this record

- docs/PR_PROGRESS.md
- src/App.js
- src/components/Briefing.js
- src/lib/habitInsights.ts
- src/components/BriefingActions.css
- src/components/BriefingActions.js
- src/components/BriefingActions.test.js
- docs/engineering/updates/2026-12-16-briefing-actions.md

Independent review, native acceptance and owner approval are outstanding. No production, database, financial write, authentication or entitlement changes. Revert the source change to roll back without resetting user data.

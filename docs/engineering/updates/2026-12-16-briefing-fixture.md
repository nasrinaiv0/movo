# Verify briefing focus and publish the Frontend 2 handoff

Codex · December 16, 2026 · #439 · parent 7e92570c

The isolated 320px browser capture opened at the bottom because the final action claimed autofocus. Let Sheet retain initial focus, and transfer focus when a suggestion disappears. The [handoff](../handovers/2026-12-16-frontend-2-checkpoint.md) records PRs, independent review, integration risks and performance measurements.

NODE_ENV=development MOVO_UI_QA_ENTRY=briefing node scripts/ui-qa/build.cjs then node scripts/ui-qa/briefing.cjs passed eight local Chromium layouts. QA_BASELINE=1 uses the previous Briefing.js component in the isolated test checkout. [Before and after](evidence/2026-12-16-briefing/) use synthetic inputs. The catalog test caught a selector string in an initial run. After correcting it, npm test -- --runInBand --runTestsByPath src/components/BriefingActions.test.js src/App.test.js src/lib/habitInsights.test.js src/lib/i18n.test.js passed 100 tests in four suites. Prior combined npm run build passed all 2,418 tests and compiled. Revalidate the final focus change in CI.

## Paths including this record

- docs/PR_PROGRESS.md
- docs/engineering/handovers/2026-12-16-frontend-2-checkpoint.md
- docs/engineering/updates/evidence/2026-12-16-briefing/after/dark-1280.png
- docs/engineering/updates/evidence/2026-12-16-briefing/after/dark-320.png
- docs/engineering/updates/evidence/2026-12-16-briefing/after/dark-390.png
- docs/engineering/updates/evidence/2026-12-16-briefing/after/dark-768.png
- docs/engineering/updates/evidence/2026-12-16-briefing/after/light-1280.png
- docs/engineering/updates/evidence/2026-12-16-briefing/after/light-320.png
- docs/engineering/updates/evidence/2026-12-16-briefing/after/light-390.png
- docs/engineering/updates/evidence/2026-12-16-briefing/after/light-768.png
- docs/engineering/updates/evidence/2026-12-16-briefing/before/dark-1280.png
- docs/engineering/updates/evidence/2026-12-16-briefing/before/dark-320.png
- docs/engineering/updates/evidence/2026-12-16-briefing/before/dark-390.png
- docs/engineering/updates/evidence/2026-12-16-briefing/before/dark-768.png
- docs/engineering/updates/evidence/2026-12-16-briefing/before/light-1280.png
- docs/engineering/updates/evidence/2026-12-16-briefing/before/light-320.png
- docs/engineering/updates/evidence/2026-12-16-briefing/before/light-390.png
- docs/engineering/updates/evidence/2026-12-16-briefing/before/light-768.png
- scripts/ui-qa/build.cjs
- src/components/Briefing.js
- src/components/BriefingActions.js
- scripts/ui-qa/briefing-entry.jsx
- scripts/ui-qa/briefing.cjs
- docs/engineering/updates/2026-12-16-briefing-fixture.md

Independent review, native acceptance and owner approval are outstanding. No production, database, financial write, authentication or entitlement changes. Revert the source change to roll back without resetting user data.

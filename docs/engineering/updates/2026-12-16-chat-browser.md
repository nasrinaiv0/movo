# Record passing NasrinAI reading and keyboard checks

Codex · December 16, 2026 · #439 · parent 6bdcd941

All 22 geometry and interaction checks passed on a local Chromium production build with synthetic guest data. PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node scripts/ui-qa/chat-reading.cjs exited 0 after the keyboard fixes. [Screenshots and measurements](evidence/2026-12-16-chat/) include English and Arabic with simulated visual viewport changes. Native keyboards, keyboards with predictive bars and screen readers need device QA.

## Paths including this record

- docs/PR_PROGRESS.md
- docs/engineering/updates/evidence/2026-12-16-chat/after/dark-keyboard.png
- docs/engineering/updates/evidence/2026-12-16-chat/after/geometry.json
- docs/engineering/updates/evidence/2026-12-16-chat/after/light-keyboard.png
- docs/engineering/updates/evidence/2026-12-16-chat/before/dark-keyboard.png
- docs/engineering/updates/evidence/2026-12-16-chat/before/light-keyboard.png
- docs/engineering/updates/2026-12-16-chat-browser.md

Independent review, native acceptance and owner approval are outstanding. No production, database, financial write, authentication or entitlement changes. Revert the source change to roll back without resetting user data.

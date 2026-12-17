# Replace hanging Home ornaments with a subtle glimmer

Codex · December 16, 2026 · #439 · parent 2c830353

The holiday SVG occupied the action area. Home and its owner preview now share five small, noninteractive points of light and a fading wash at the edges. Greetings, costumes, opt-out, launch artwork and the calendar stay independent.

Motion is finite, uses transforms and opacity, and stops out of view or under reduced motion. High contrast hides the light. The 280px hero with a date also gets space for its controls.

On Node 26, npm run build completed through postbuild with 331 suites and 2,388 Jest tests passing, 299 offline resources. Main gzip changed by +248 B JS and +293 B CSS against 4f8cf2c6. Seven targeted suites passed 46 tests. The first browser fixture incorrectly omitted required holiday fields and failed two assertions. After supplying the complete public setting, node scripts/ui-qa/home-header.cjs passed 150 Chromium layouts (exit 0), including utility clicks, date control, RTL, large text and reduced motion. At 320px the default header measured 130px before and 82px after. Review [original Chromium captures](evidence/2026-12-16-header/) from local builds with synthetic guests. Real WebKit and Android checks still required.

## Paths including this record

- docs/PR_PROGRESS.md
- docs/engineering/updates/evidence/2026-12-16-header/after-holiday-dark.png
- docs/engineering/updates/evidence/2026-12-16-header/after-holiday.png
- docs/engineering/updates/evidence/2026-12-16-header/after-light.png
- docs/engineering/updates/evidence/2026-12-16-header/before-holiday-dark.png
- docs/engineering/updates/evidence/2026-12-16-header/before-holiday.png
- docs/engineering/updates/evidence/2026-12-16-header/before-light.png
- scripts/ui-qa/home-header.cjs
- src/App.css
- src/owner/OwnerExperience.js
- src/owner/OwnerStudio.test.js
- src/screens/Home.js
- src/components/HomeGlimmer.css
- src/components/HomeGlimmer.js
- docs/engineering/updates/2026-12-16-home-glimmer.md

Independent review, native acceptance and owner approval are outstanding. No production, database, financial write, authentication or entitlement changes. Revert the source change to roll back without resetting user data.

# Keep the balance controls visible in RTL and improve header contrast

Codex · December 16, 2026 · #439 · parent d314a9ba

Independent code review identified the privacy control behind the date notch in Arabic at largest type, and light theme icon contrast at 2.39:1. Align the grid cell to inline end in RTL. Enlarge date and eye hit areas. Put the tint on the scenery layer to preserve glass rendering and darken the actual SVG ink in light mode. Hero and galaxy artwork keep their own treatments.

Local combined production compilation with #462 artwork passed. QA_OUTPUT=/tmp/h5 node scripts/ui-qa/home-header.cjs passed 180 Chromium cases (exit 0). Includes real balance hide/show, calendar clicks, large RTL and 44px targets. [Review captures](evidence/2026-12-16-header/review/) supersede initial captures. Gear fill against the adjacent pixel at 275,49 in 320px screenshots measured 8.67:1 light and 10.85:1 dark, 7.48:1 and 9.24:1 at maximum winter visibility. Other seasons, native screens and assistive technology remain unverified.

## Paths including this record

- docs/PR_PROGRESS.md
- docs/engineering/updates/evidence/2026-12-16-header/before-rtl.png
- docs/engineering/updates/evidence/2026-12-16-header/review/dark-320x568.png
- docs/engineering/updates/evidence/2026-12-16-header/review/holiday-320x568.png
- docs/engineering/updates/evidence/2026-12-16-header/review/holiday-dark-320x568.png
- docs/engineering/updates/evidence/2026-12-16-header/review/light-320x568.png
- docs/engineering/updates/evidence/2026-12-16-header/review/rtl-320x568.png
- docs/engineering/updates/evidence/2026-12-16-header/review/vivid-320x568.png
- docs/engineering/updates/evidence/2026-12-16-header/review/vivid-dark-320x568.png
- scripts/ui-qa/home-header.cjs
- src/App.css
- src/screens/Home.css
- docs/engineering/updates/2026-12-16-home-access.md

Independent review, native acceptance and owner approval are outstanding. No production, database, financial write, authentication or entitlement changes. Revert the source change to roll back without resetting user data.

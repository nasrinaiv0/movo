# 2026-12-07 — Yellow accent, Financial planning accent icons, Home section icons

Owner request (2026-12-07): build the accent and icons from the Financial planning mockup and apply them to the Home sections in the owner's screenshot. The Christmas cat greeting from the same mockup is out of scope.

## Changes
- Settings → Appearance: new **Yellow** accent preset (`#f4d81c`, `.accent-yellow`), translated in all 12 complete catalogs. Text on yellow uses the existing `--on-accent` and `--accent-ink` contrast helpers, so light mode draws a darker olive ink.
- `SectionTitle` takes an optional `icon`, drawn as one line glyph in the accent ink before the title. Home uses it for Financial planning (layers), Upcoming Renewals (calendarClock), Spending This Month (chart) and Recent Transactions (list). "See All" never wraps, and long titles wrap beside it.
- `PlanningCard`: a 4px accent bar beside Net worth; wallet and layers glyphs on Assets and Liabilities; Bills due uses the calendar icon; the bills, loans, owed and goals tile icons become plain accent glyphs with no coloured tile.
- CSS is one appended block, "Accent section icons + Financial planning accent", at the end of `App.css`.

## Validation
- `npx tsc --noEmit`, Jest (all suites) and `CI=true npx react-scripts build` pass.
- Playwright screenshots at 430×932 in dark and light themes with the yellow accent: Home planning card, Upcoming Renewals, Spending and Recent Transactions. The signed-in planning tiles were not rendered locally because they need cloud data.

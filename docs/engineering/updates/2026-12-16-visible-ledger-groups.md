# Format only visible transaction groups without reducing totals

Codex · December 16, 2026 · #439 · parent 91f875ce

FE-008. Retain complete daily and period totals while limiting heading calculations to visible transaction groups. No viewport, row, sorting or money-format redesign.

Transactions.js used to format every day and copy even hidden groups on every page render. Keep the ordered day index and calculate a heading from all entries for each visible day. Only the final partial group needs slicing. Merchant and other non-date orders retain paging and rows keep stable IDs. No virtualizer or scroll-container replacement.

Node 26, npm test -- --runInBand --verbose --runTestsByPath src/screens/TransactionsPaging.test.js src/screens/Transactions.test.js. Red on main with 1,961 longDate calls instead of 1 (one failed, ten passed, exit 1). Green with 11/11 in two suites (exit 0). Synthetic 10,000 expenses across 1,961 days, with 200 on day one. Checked the day total for 200 despite rendering just 150, full period total, 9,850 left, manual paging to 300, preserved focus and first node, sort reset and hidden balance accessibility. Existing automatic paging and no-observer fallback passed.

Timing probe in disposable Jest/jsdom, five mounts per variant. Repeated the new fixture through its first remaining-count assertion, timing render and assertions with performance.now. Main 355.8, 268.5, 174.2, 183.5, 187.1 ms. Changed 263.3, 187.4, 167.3, 152.9, 235.6 ms. Medians 187.1 and 187.4 ms are effectively unchanged. Only the reduced work count is demonstrated, with 1,961 vs 1 heading formats consistently. Device profiling, browser scroll restoration, deep navigation and screen reader checks are pending. No visual change intended.

## Paths including this record

- docs/PR_PROGRESS.md
- src/screens/Transactions.js
- src/screens/TransactionsPaging.test.js
- docs/engineering/updates/2026-12-16-visible-ledger-groups.md

Independent review, native acceptance and owner approval are outstanding. No production, database, financial write, authentication or entitlement changes. Revert the source change to roll back without resetting user data.

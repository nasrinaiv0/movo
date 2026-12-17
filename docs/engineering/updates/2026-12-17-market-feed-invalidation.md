# Clear disabled stock and crypto feeds

Codex · 2026-12-17 · base 16a957e6

The live stock and crypto endpoints reported provider configuration errors during the audit. A synthetic stock refresh after a successful quote incorrectly returned the previous price as stale for this explicit denial. In both clients a slow response could restore old prices after a provider was disabled, and a failed chart lookup could leave a prior quote visible.

The shared marketFeed request code invalidates affected pending requests, quotes and charts together. Stocks retain a separate search path for the independent company directory. The stock directory queues concurrent work without retaining a second completed price cache. The stock and crypto screens drop disabled quotes while keeping user-owned records. A transient network failure can still return marked cached data. No provider key, access approval, feature flag, entitlement, stored financial data or backend behavior changed.

Three data-layer and two screen regressions failed before the fix. The six focused suites passed 25 tests. All 2,393 app tests passed. A local Chromium check at 390 by 660 used mocked prices and a 503 on chart loading. Both settled screenshots showed unavailable prices, the stock watchlist remained visible and crypto retained the portfolio tab. External requests were blocked. Release verification still needs authorized provider setup and device testing. Reconcile overlapping screen changes with draft #460 if both changes land. Revert this commit as a unit to roll back.

## Compatibility with the quote formatting draft

Codex reproduced a merge conflict between #460 at 1da0965d and #470 at a9765cae in StocksMarket.js. Updating the feed status alongside the refresh error state keeps the successful response check intact while leaving quote formatting independent. This preserves the existing source and currency behavior on each branch. The 12 tests for request invalidation, disabled screens and the stock directory passed. No changes to the other contributor's branch.

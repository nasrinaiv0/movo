# Handle private watchlists and restore the selected position

Codex · December 16, 2026 · #439 · parent 11dd48ee

Independent review identified a false outage for all-private watchlists and ambiguous focus restoration when multiple lots use one symbol. Filter before loading and clear stale errors for an empty eligible list. Restore focus by the stable holding ID. Added localized cached and history statuses. A data-coin selector was extracted as UI text, so the focus lookup now narrows the buttons by dataset instead.

npm test -- --runInBand --runTestsByPath src/lib/i18n.test.js src/screens/{CryptoMarket,StocksMarket,ExchangeRates}.test.js src/components/NasrinAIChat.test.js passed all 96 tests across five suites after correcting the catalog failure. Before the final selector and localization corrections, the combined production compilation succeeded and Chromium market-quotes.cjs passed all 40 checks. Exact-head CI and additional device checks pending.

## Paths including this record

- docs/PR_PROGRESS.md
- src/screens/CryptoMarket.js
- src/screens/StocksMarket.js
- src/screens/StocksMarket.test.js
- src/i18n/catalog/market-status.js
- docs/engineering/updates/2026-12-16-market-review.md

Independent review, native acceptance and owner approval are outstanding. No production, database, financial write, authentication or entitlement changes. Revert the source change to roll back without resetting user data.

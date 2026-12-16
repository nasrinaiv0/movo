# Improve market readability and privacy

Codex · December 16, 2026 · #439 · parent 4f8cf2c6

FE-005. Added market checks including long quote metadata, control sizes and portfolio masking. The earlier focused Jest run on e6725167 failed 12 cases. Implementation and new baseline validation pending.

## Paths including this record

- docs/PR_PROGRESS.md
- src/screens/CryptoMarket.test.js
- src/screens/ExchangeRates.test.js
- src/screens/StocksMarket.test.js
- scripts/ui-qa/market-quotes.cjs
- docs/engineering/updates/2026-12-16-market-readability.md

Independent review, native acceptance and owner approval are outstanding. No production, database, financial write, authentication or entitlement changes. Revert the source change to roll back without resetting user data.

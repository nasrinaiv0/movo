# Preserve quote precision and mask private holdings

Codex · December 16, 2026 · #439 · parent 816c44e4

Small quotes incorrectly rounded to zero. The new display formatter retains fractional digits, with a scientific fallback at extreme scales. Invalid conversions show as unavailable. Source and stale status travel with quotes, private listings avoid public fetches, missing history no longer borrows a current price and personal holdings follow the balance privacy switch. Crypto tabs support keyboard switching and quote navigation restores focus.

npm test -- --runInBand --runTestsByPath src/screens/{CryptoMarket,StocksMarket,ExchangeRates}.test.js passed 24 tests across three suites after 12 initial failures. Synthetic provider fixtures only. No provider access changes or ledger arithmetic changes. Responsive browser verification, translated copy and live provider acceptance outstanding.

## Paths including this record

- docs/PR_PROGRESS.md
- src/screens/CryptoMarket.js
- src/screens/ExchangeRates.js
- src/screens/StocksMarket.js
- src/screens/quotePrecision.js
- docs/engineering/updates/2026-12-16-quote-integrity.md

Independent review, native acceptance and owner approval are outstanding. No production, database, financial write, authentication or entitlement changes. Revert the source change to roll back without resetting user data.

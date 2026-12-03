# Stock-data access and exchange-rate overview

Contributor: Codex. Base commit `6439ee1c8415cd1858c84c79b3be554a4d882b55`.

- The stock route uses the public SEC EDGAR company directory when licensed search is unavailable. The directory request sends no user search text and shares a bounded refresh and backoff within each server instance. Existing licensed quote and history requests still use the configured Twelve Data feed.
- Android and iOS users can enter their own Market Data key for previous-session U.S. closing prices and up to one year of history. MOVO calls the provider directly from the device, uses a bearer header, rejects redirects, and releases the connection when the user leaves Stocks, switches MOVO accounts, or disconnects. The key and results do not enter app storage, exports, or MOVO APIs. The private price path stops periodic polling and handles rejected keys, provider restrictions, and request limits.
- The exchange-rate page uses one top panel for the converter and historical chart. Currency selectors sit in two columns, with visible code prefixes in right-to-left layouts. History follows the selected pair and range. Programmatically opening a tracked pair uses the existing reduced-motion preference. The watchlist stays below the panel.

## Validation

The full local React suite passed 286 suites and 1,892 tests. Six stock API tests, TypeScript, the strict compiler, and offline shell generation passed. The standard build wrapper reached a pre-existing file-symlink fixture that this Windows host cannot create. The suite and compiler were run directly.

Chromium used fictional data and verified four layouts including 320 pixels, dark mode, right-to-left display, and 130% text. It also exercised swapping currencies, loading the appropriate chart, and using company search without a licensed price feed. Public endpoint probes confirmed the SEC directory schema and the documented Market Data demo response. The private-key and account-switch behavior was verified with fictional credentials.

Hosted CI, independent review, and installed Android and iOS verification with a personal provider key remain pending. Rollback is a code revert with no data migration.

- [SEC EDGAR directory and access guidance](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data)
- [Market Data personal-key integration](https://www.marketdata.app/education/licensing/bring-your-own-key/)
- [Market Data historical candles](https://www.marketdata.app/docs/api/stocks/candles/)

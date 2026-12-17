# Adapt quote details and market actions to narrow screens

Codex · December 16, 2026 · #439 · parent 20279075

The browser run exposed tiny metadata, overflow and undersized actions. Market routes share wrapping controls, minimum label sizes and flexible number columns. The QA harness also distinguishes the exchange tile from the other teal tile and waits for the navigation rail to settle.

npm test -- --runInBand --runTestsByPath src/screens/{CryptoMarket,StocksMarket,ExchangeRates}.test.js passed all 24 tests. A local combined build with chat and owner code compiled with react-scripts build. PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node scripts/ui-qa/market-quotes.cjs passed 40 checks on that build. [Chromium layouts and measurements](evidence/2026-12-16-markets/). Only intercepted synthetic feeds. Independent review, devices, full translation review and provider acceptance still required.

## Paths including this record

- docs/PR_PROGRESS.md
- docs/engineering/updates/evidence/2026-12-16-markets/dark.png
- docs/engineering/updates/evidence/2026-12-16-markets/geometry.json
- docs/engineering/updates/evidence/2026-12-16-markets/light.png
- scripts/ui-qa/market-quotes.cjs
- src/screens/CryptoMarket.js
- src/screens/ExchangeRates.js
- src/screens/StocksMarket.js
- src/screens/MarketLayout.css
- docs/engineering/updates/2026-12-16-adaptive-market-controls.md

Independent review, native acceptance and owner approval are outstanding. No production, database, financial write, authentication or entitlement changes. Revert the source change to roll back without resetting user data.

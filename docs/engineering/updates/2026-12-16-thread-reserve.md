# Keep replies and jump controls reachable in short viewports

Codex · December 16, 2026 · #439 · parent 4639e261

Independent review caught missing keyboard scroll space and a jump control that could overlap the split layout header. Reserve the keyboard height beneath the thread, use the composer bar for the jump action when space is short, and resume following on explicit thread changes. Existing history pagination stays separate.

npm test -- --runInBand --runTestsByPath src/components/NasrinAIChat.test.js src/screens/{CryptoMarket,StocksMarket,ExchangeRates}.test.js passed all 75 tests. The combined react-scripts production build compiled. PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node scripts/ui-qa/chat-reading.cjs exited 0 with 26 checks, including jumping and sending over an overlay keyboard. [Measurements and screenshots](evidence/2026-12-16-chat/after/). Physical foldable and iOS software keyboards remain open.

## Paths including this record

- docs/PR_PROGRESS.md
- docs/engineering/updates/evidence/2026-12-16-chat/after/geometry.json
- docs/engineering/updates/evidence/2026-12-16-chat/after/light-keyboard.png
- scripts/ui-qa/chat-reading.cjs
- src/components/NasrinAIChat.css
- src/components/NasrinAIChat.js
- src/components/useChatReading.js
- docs/engineering/updates/2026-12-16-thread-reserve.md

Independent review, native acceptance and owner approval are outstanding. No production, database, financial write, authentication or entitlement changes. Revert the source change to roll back without resetting user data.

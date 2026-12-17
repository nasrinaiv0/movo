# Keep history readable during delayed replies and preserve typed drafts

Codex · December 16, 2026 · #439 · parent 121d1780

Chat followed every incoming message and overwrote unsent text on suggestion failure. Track the active scroll surface, follow explicit sends and replies within 80px of the end, and provide an accessible Jump to latest action. Preserve existing focus when reading. Reuse the translated label from the Friends catalog.

npm test -- --runInBand --runTestsByPath src/components/NasrinAIChat.test.js passed 50 of 50 tests on Node 26 after the earlier four failures. A duplicate translation check rejected an initial redundant catalog, which was removed. Browser and device checks remain open.

## Paths including this record

- docs/PR_PROGRESS.md
- src/components/NasrinAIChat.css
- src/components/NasrinAIChat.js
- src/components/useChatReading.js
- docs/engineering/updates/2026-12-16-chat-follow.md

Independent review, native acceptance and owner approval are outstanding. No production, database, financial write, authentication or entitlement changes. Revert the source change to roll back without resetting user data.

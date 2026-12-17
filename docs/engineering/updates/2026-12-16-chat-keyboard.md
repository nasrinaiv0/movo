# Keep the NasrinAI composer above overlay keyboards

Codex · December 16, 2026 · #439 · parent 220afe33

The fixed composer sat behind keyboards that changed only the visual viewport. Apply the observed bottom inset at normal zoom, cap the draft field and recover space on very short viewports. Keep bubble entrances vertical to prevent transient sideways overflow. No change to chat prompts, consent, sending or ledger operations.

The first Chromium run of scripts/ui-qa/chat-reading.cjs identified six failures across LTR and RTL. npm test -- --runInBand --runTestsByPath src/components/NasrinAIChat.test.js src/owner/OwnerAnalytics.test.js src/owner/OwnerStudio.test.js passed 67 tests in the combined fixture, including all 50 chat tests. Synthetic build compiled. Repeat viewport testing and physical keyboard checks are still required.

## Paths including this record

- docs/PR_PROGRESS.md
- src/components/NasrinAIChat.css
- src/components/NasrinAIChat.js
- src/components/useChatReading.js
- docs/engineering/updates/2026-12-16-chat-keyboard.md

Independent review, native acceptance and owner approval are outstanding. No production, database, financial write, authentication or entitlement changes. Revert the source change to roll back without resetting user data.

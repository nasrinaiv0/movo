# Preserve NasrinAI reading position and unsent drafts

Codex · December 16, 2026 · #439 · parent 4f8cf2c6

FE-004 regression tests for interrupted reading and draft loss. Four focused NasrinAIChat cases failed on e6725167, including busy updates, near-bottom follow, explicit send, and failed prompt while composing. Implementation and current main verification pending.

## Paths including this record

- docs/PR_PROGRESS.md
- src/components/NasrinAIChat.test.js
- scripts/ui-qa/chat-reading.cjs
- docs/engineering/updates/2026-12-16-reading-position.md

Independent review, native acceptance and owner approval are outstanding. No production, database, financial write, authentication or entitlement changes. Revert the source change to roll back without resetting user data.

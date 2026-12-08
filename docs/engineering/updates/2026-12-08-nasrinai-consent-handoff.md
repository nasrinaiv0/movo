# Recheck NasrinAI consent before provider handoff

December 8, 2026. Contributor Codex. Base `b149d9aa`, after [#390](https://github.com/nasrinaiv0/movo/pull/390).

Chat already checks the verified user's consent before reading the financial snapshot. A second check now runs after those reads, before the snapshot is handed to a provider. If NasrinAI fails, chat and voice transcription check consent again before sending the question and context or the audio to OpenRouter. Revocation at either check returns the existing consent-required response. A provider request already submitted may still complete, and previously saved turns remain in chat history.

Three regressions reproduced calls after consent changed before the fix. All 65 tests across `aiFallback`, `nasrinaiTranscription`, `nasrinaiApi`, `aiConsent`, `clearCloud`, and `aiReceiptEndpoint` passed with the fix. `npm run typecheck` passed on Node 26.14.0. All test accounts, provider responses, and transcripts were fictional. Hosted consent migration replay, installed native compatibility, and authenticated cross-user and provider scope checks remain release gates.

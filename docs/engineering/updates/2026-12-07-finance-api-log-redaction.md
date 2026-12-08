# Keep free-form messages out of finance API logs

Date 2026-12-07. Contributor Codex. Follow-up to issue #143.

Database errors may include row values in their message text. The automation logger kept truncated messages, and the NasrinAI outer handler stripped punctuation from arbitrary exceptions before logging them. Automation now logs fixed operation labels and the request stage. Chat logs only an allowlisted error reason or a generic failure code. Both retain the original HTTP behavior.

The automation and NasrinAI API regression tests inject fictional private text and check that it stays out of server logs and HTTP error bodies. All 72 focused tests passed. There are no migrations or changes to authentication, permissions, data retention or response payloads. Revert the commit to restore the previous logging. The remediation plan records the pending production, consent and remaining review items.

The log redaction is also prepared independently from draft PR #390 against `main` at `0e9f7601`. The automation, chat API, and transcription suites passed with 95 tests. The account consent design and rollout remain in #390.

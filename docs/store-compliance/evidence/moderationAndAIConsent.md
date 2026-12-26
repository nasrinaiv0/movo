# Messaging safety, moderation and AI consent

> **Snapshot of 18 December 2026.** This describes commit 26d01f9 and is kept as a record. "Pending" below was the state on that day. The current decisions are in the [Apple register](../../app-store/submission-evidence.json) and the [store register](../evidence.json).

**Pending review** · MOVO · 18 December 2026 · [Source inspected](https://github.com/nasrinaiv0/movo/commit/26d01f9e0112a7d48a0c75105956e2171c70de2f)

## Findings

AI report submission and reportability in the chat endpoint depend on MOVO_AI_REPORTS_ENABLED. The repository contains an AI reporting migration and a proposed moderation plan. Local tests covered rejection of unauthenticated reports, reference-only reports, missing RPCs and rate limits. Consent tests ran against isolated fixtures. The deployed flag values and moderation service were not verified.

## Source material

- [api/nasrinai/chat.js](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/api/nasrinai/chat.js)
- [scripts/moderation.test.cjs](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/scripts/moderation.test.cjs)
- [src/lib/aiConsent.test.js](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/src/lib/aiConsent.test.js)
- [docs/store-compliance/MODERATION_OPERATIONS.md](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/docs/store-compliance/MODERATION_OPERATIONS.md)
- [supabase/migrations/20261217164638_movo_ai_reporting_moderation.sql](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/supabase/migrations/20261217164638_movo_ai_reporting_moderation.sql)

## Evidence still required

Verify AI sharing opt-in and withdrawal, provider retention, abuse prevention and in-app reporting on the deployed service. Test blocking, report receipt, staff access, escalation and appeals for Friends and AI using test accounts. Record operator coverage, access boundaries and a redacted outcome.

Before approval, replace this section with a redacted record of the check, its date, the responsible party, scope, result and remaining limitations. Keep private contracts, personal data and credentials outside this public repository.

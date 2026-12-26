# Account deletion and retention

> **Snapshot of 18 December 2026.** This describes commit 26d01f9 and is kept as a record. "Pending" below was the state on that day. The current decisions are in the [Apple register](../../app-store/submission-evidence.json) and the [store register](../evidence.json).

**Pending review** · MOVO · 18 December 2026 · [Source inspected](https://github.com/nasrinaiv0/movo/commit/26d01f9e0112a7d48a0c75105956e2171c70de2f)

## Findings

The deletion URL returned HTTP 200 and the expected heading on 18 December. The delete endpoint delegates to the account erasure handler. The handler returns HTTP 503 when MOVO_ACCOUNT_ERASURE_ENABLED is not true. Local tests exercised deletion requests and client session handling. No real account was deleted.

## Source material

- [public/account-deletion.html](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/public/account-deletion.html)
- [api/account/delete.js](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/api/account/delete.js)
- [api/_lib/accountErasure.js](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/api/_lib/accountErasure.js)
- [src/lib/accountDeletionApi.test.js](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/src/lib/accountDeletionApi.test.js)
- [src/lib/accountDeletionSession.test.js](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/src/lib/accountDeletionSession.test.js)
- [supabase/tests/account_erasure_retention.test.sql](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/supabase/tests/account_erasure_retention.test.sql)

## Evidence still required

Use an authorized disposable account to verify in-app and web initiation, reauthentication and completed deletion. Confirm identity, local data, cloud records, shared items, uploads, provider data and backup expiry. Verify the retention exception list, failed-job recovery, cross-account isolation and customer confirmation. Do not use customer accounts.

Before approval, replace this section with a redacted record of the check, its date, the responsible party, scope, result and remaining limitations. Keep private contracts, personal data and credentials outside this public repository.

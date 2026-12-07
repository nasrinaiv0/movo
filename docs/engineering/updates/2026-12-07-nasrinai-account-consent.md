# Enforce account-wide NasrinAI consent

Date 2026-12-07. Contributor Codex. Draft follow-up to issue #143.

Chat and transient voice transcription now require both an explicit request flag and an account consent record checked with the verified user's database session. The consent endpoint accepts an explicit grant or revocation for that user only and works without a paid plan or AI provider key. Local-only recording and receipt scanning keep their own existing behavior. The consent table holds the user ID and authorization time, uses owner-only RLS and removes the row on account erasure. Settings confirms the server revocation before showing sharing as off.

The migration `20261207054213_movo_ai_financial_consent.sql` was created with the Supabase CLI. It grants authenticated owners read, insert and delete of their own consent. It grants no client update, direct anonymous or service-role access. The SQL test qualified duplicate opt-in, revocation and tenant isolation in disposable PostgreSQL 17.5 and is registered for hosted 17.11 and 18 replay. Focused API, UI and legal suites passed.

Existing local flags do not seed the table. Users re-confirm in an updated client. Older installed clients cannot create a new grant, so coordinate the server cutover with native app availability. The updated policy describes account-wide revocation and advances the Privacy Policy effective date; Terms keep their prior effective date. No production migration or configuration was applied.

Roll back by reverting the client and API before considering removal of the table. Verify the authenticated provider and cross-account canaries with synthetic data after the intended release. Already submitted requests and recorded chat history are outside revocation.

Full-suite follow-up. The cloud-reset path revokes consent through the existing owner-scoped database client and only after the ledger reversal RPC succeeds. This preserves reset behavior independently of the AI endpoint. Transcription tests permit the consent lookup and still assert that the route reads no financial data or chat history. The acceptance revision test now accepts a new effective date's first revision.

Hosted SQL follow-up. [Run 47759399809](https://github.com/nasrinaiv0/movo/actions/runs/47759399809) applied the migration but rejected the test owner's first insert. The hosted test bootstrap reads the JWT subject from `request.jwt.claim.sub`, while the disposable fixture checked the JSON claim. The test now supplies both formats and keeps the owner and anonymous assertions. The migration and RLS policies are unchanged.

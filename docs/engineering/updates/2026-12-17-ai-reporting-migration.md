# December 17, 2026 · Store compliance follow-up

Branch `fix/store-ai-reporting` from `b0ea3044c937303d6e6ed078a8524ab9bbcf9ecd`. Separate from [store preflight #481](https://github.com/nasrinaiv0/movo/pull/481). Draft until independent review. No UI or artwork changes.

## Findings and changes

- AI-01 · P0 · Tested locally · `api/nasrinai/chat.js` checked consent before dispatch but accepted successful responses after withdrawal. Require the authenticated owner on consent reads, recheck after chat, fallback and transcription, and verify eligibility before collecting a reportable request's financial context. `src/lib/aiFallback.test.js` and `src/lib/nasrinaiTranscription.test.js` reproduce the failures.
- AI-02 · P0 · Tested locally · The chat API accepted any pair of messages as evidence of reporting support. Check exact user and assistant text, role, distinct UUID strings, conversation and trusted provenance. Missing RPCs and invalid responses return no answer and never trigger legacy writes.
- AI-03 · P0 · Tested locally, hosted rollout blocked · The reporting schema only existed in `docs/store-compliance/AI_REPORT_DATABASE_DRAFT.sql`. Moved it to `supabase/migrations/20261217164638_movo_ai_reporting_moderation.sql` with transaction timeouts, matching service database and JWT roles, and locked active-case checks. The draft permitted inspection after resolution. Reject missing decisions and prevent access after closure. Keep anonymous and authenticated roles out of reporting tables and functions. Existing messages stay unverified.
- AI-04 · P1 · CI pending at commit · Removed obsolete `scripts/prepare-ai-report-migration-candidate.sh`. Updated `.github/workflows/finance-tenant-isolation.yml` and `scripts/test-finance-rpc-isolation-local.py` to test the committed SQL once per upgraded schema, retain its SHA-256 and PR/merge revisions, and race two moderator decisions. Extended `supabase/tests/ai_reporting_candidate.test.sql` with role, closed-case and missing-action checks.
- Updated `docs/store-compliance/README.md`, `docs/store-compliance/MODERATION_OPERATIONS.md`, `docs/PR_PROGRESS.md` and this record with evidence and rollout conditions.

## Evidence

Read-only catalog checks for project `cjsjmorqvuvvwbfyztiz` found seven missing AI reporting objects. Supabase advisors still flag leaked-password protection, policy-free RLS and callable definer functions. In public, 36 RLS tables without policies had zero matching client data grants in the checked operations. Seventeen definer functions were executable by authenticated users, all with explicit search paths, zero by anonymous users. This inventory does not prove authorization correctness. Review each function and enable leaked-password protection through authorized Auth administration.

Node 26.14.0, clean isolated checkout with the candidate files. Successful commands exited 0.

- `npm ci --offline --no-fund --no-audit` and `npm run build` passed, including 16 prebuild tests, typecheck and 2,467 Jest tests in 336 suites. Existing React act warnings remain.
- `CI=true npm test -- --runInBand src/lib/aiFallback.test.js src/lib/nasrinaiApi.test.js src/lib/nasrinaiTranscription.test.js src/components/NasrinAIChat.test.js` passed 111 tests, included above. Initially five failed across withdrawal, reporting eligibility and provenance. Two further failures covered wrong-owner consent and an array identifier.
- `npm test -- --runInBand --roots api --testMatch '**/*.test.js'` passed 43 tests in four suites. `node scripts/moderation.test.cjs` passed seven. `node scripts/check-store-compliance.cjs --lint` passed. `node scripts/check-store-compliance.test.cjs` passed eight in isolated scratch space after a sandbox subprocess issue in the first workspace.
- `python3 scripts/test-pr274-migration-plan.py` passed 11 and `python3 scripts/security/test_historical_migration_equivalence.py` passed five. Python compilation of the isolated runner passed.
- Disposable socket-only PostgreSQL 17.11 and 18.7 with the repository test bootstrap, sorted 67 migrations, the #481 reporting presence query and both `ai_reporting_candidate.test.sql` and `ai_financial_consent.test.sql` passed on each. Missing objects went from seven to zero locally. The original draft failed the resolved-case regression. The full container-only suite including the two-session decision race requires Actions. See PR checks for final results.

## Remaining gates and rollback

No hosted write, change of flags, deployment to production, signing or store submission. Review migration grants and lock impact, independently approve the exact SQL and verify staging recovery. Consent cannot recall provider traffic and withdrawal concurrent with a subsequent save remains a separate risk. See [operations](../../store-compliance/MODERATION_OPERATIONS.md) for legacy-message, escalation, account erasure, staffing, MFA and retention requirements. Require signed iOS and Android acceptance, legal and store evidence and independent review. Revert this branch before rollout. After an authorized rollout preserve all records, stop the feature and review corrective SQL separately.

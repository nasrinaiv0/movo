# Scheduled-log occurrence guard

Date 2026-12-07. Follow-up to the independent review of 2026-12-07 (financial findings #1–#3), owner-granted as local work; not approved for production.

`supabase/migrations/20261207090000_scheduled_log_occurrence_guard.sql` adds `public.movo_guard_scheduled_log()` (SECURITY INVOKER, empty search_path, no client EXECUTE) as a BEFORE INSERT trigger on `public.transactions`. It only acts on rows whose `external_reference` starts with `movo-schedule:` and that carry a `schedule_id`. It locks the owner's schedule row, then rejects: a second log of the same reference in any account (23505, finding #1: the app already reuses the existing log on this error); a schedule that is not `scheduled` (55000, finding #2); and a reference that is not the schedule's current occurrence (55000, stale replays). `src/lib/scheduledTransactions.js` now advances the schedule only where `scheduled_for` still equals the logged occurrence and accepts "already advanced" (finding #3: no rewind).

Compatibility: the guard sits under every insert path (hybrid sync RPC, queued offline writes, older app versions), so the sync contract is unchanged. Rejected direct writes carry SQL error codes, so the device rolls back its local copy. Finding #4 (no recurrence anchor) is unchanged and needs an owner backfill decision.

Tests: `supabase/tests/scheduled_log_occurrence_guard.test.sql` (registered in `scripts/test-finance-rpc-isolation-local.py`) with synthetic owners; `src/lib/scheduledLogAdvance.test.js`. Local PostgreSQL 16 cannot replay the PG17 chain, so the PR's PostgreSQL 17.11/18 isolated jobs are the test of record.

Rollback: `drop trigger movo_guard_scheduled_log on public.transactions; drop function public.movo_guard_scheduled_log();` and revert the client commit. Release gates: owner approval, green PG17/18 jobs, and a production migration window.

Fixture correction (same day): the first PostgreSQL 17/18 run applied the migration and then stopped in the test fixture (`sign_in_required` when creating synthetic accounts). The test now sets service-role claims and a manual Pro grant first, as `transaction_mutation_integrity.test.sql` does.

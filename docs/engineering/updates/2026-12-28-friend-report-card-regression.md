# Verify reported transaction cards by field

28 December 2026 · Codex · fix/report-card-checks-20261228 · base f9eca6d

The [PostgreSQL 18 isolation test](https://github.com/nasrinaiv0/movo/actions/runs/52401487956/job/162090803180) rejected a synthetic moderator response even though the message was null and no card details were present. The timestamp ended in .502123, so searching the entire JSON for the test amount 123 matched the timestamp. Random identifiers could trigger the same failure. The PostgreSQL 17.11 job passed on the same commit.

In `supabase/tests/friend_report_review.test.sql` use a fixed message timestamp containing the same digits. Compare the entire returned JSON and stored row with their expected fields, including null text, the correct recipients and the original send time. Exact equality rejects an unexpected field or nested card regardless of amount. A missing report fails the check too. The report creation time is the transaction timestamp, matching its database default.

Reviewed the fixture against the original table definition, workspace safety, review and copy migrations. Reproduced the old match on the logged timestamp and checked the diff for whitespace errors. The isolation runner requires disposable GitHub Actions databases. Both protected PostgreSQL jobs must verify the change before merge.

This follow-up only changes a test and documentation. No schema, deployment configuration, moderation behavior, grants, signing or real customer data changed. Revert the commit to restore the previous test. The publication and signed-device checks from [the application change](2026-12-28-tablet-menu-and-reporting.md) still apply.

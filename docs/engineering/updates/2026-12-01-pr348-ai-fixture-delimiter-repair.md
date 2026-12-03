# AI reporting test fixture repair

## 2026-12-01 — PR #348 AI reporting fixture syntax repair (before commit)

Baseline c11431d07a1c23a164e20b4d513b6d4d63c038f9. Finance isolation run 46551258649 fails identically on PostgreSQL 17.11 and 18: two newly added DO blocks in supabase/tests/ai_reporting_candidate.test.sql use invalid single-dollar delimiters. Replace both opening and closing delimiters with matching named $freeze$ tags. Preserve every role mismatch, frozen account, authorization, retention and rollback assertion, and all 18 release gates. No application SQL, migration, production data or deployment changes. Fresh PG17/18 acceptance required; native iPad query timeout remains a separate unresolved gate.


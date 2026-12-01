# Isolated report race role context

## 2026-12-01 — PR #348 isolated report race role context (before commit)

Baseline 4c9c54e6418b3466bc893cb529f632cb402a3ee2. Finance run 46565510002 on PG17/18 now passes AI reporting SQL fixture and reaches concurrent report race, then fails both connections with service_role_required. New authorization requires both current_user and auth.jwt role. Each psql child starts a separate session; the seed session's claims cannot propagate. Set transaction-local synthetic service_role claims alongside SET LOCAL ROLE in both independent report connections and freeze connection. Preserve mismatched-role denials, real concurrent receipt/debit checks, freeze interleaving, canonical erase assertions and all 18 compliance gates. No change to production RPC, auth policy, migration or data. Fresh exact-head PG17/18 CI required. Latest iOS failure is HTTP 618 fetching pinned frameworks, not proof of a code defect.


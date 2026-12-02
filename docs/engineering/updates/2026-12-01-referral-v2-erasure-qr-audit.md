# Referral v2 erasure and QR audit hardening — 2026-12-01

Documented before replacement of the draft commit. The original progress entry preceded implementation; CI requires a separate dated update in every code commit. Preserve the original implementation tree, including the shared erasure/withdrawal lock, audited QR reveals, error states, icon fixes and isolated SQL assertions. No production migration, configuration, or merge. Cryptography tests passed 3/3 previously; integrated database, device and review evidence remains pending.

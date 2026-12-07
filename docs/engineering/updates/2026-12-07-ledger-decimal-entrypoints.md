# Ledger amount validation through the forms

Date 2026-12-07. Contributor Codex. Follow-up to PR #387.

Scheduled-payment edits still used floating-point multiplication to round, and the transaction and budget forms could lose the original decimal before validation. The shared validator now rounds decimal text before conversion and rejects cents that cannot round-trip through the numeric record format. The transaction form preserves plain decimal text and the app validates it before either a device or cloud write. The budget and spending-limit forms and scheduled-payment edits apply the same rule. Calculator expressions still use the existing calculator.

Regression cases cover decimal ties, sub-cent values, the exact ledger bound, a cent that cannot be represented, and the scheduled-payment edit write path. The data format, access controls, database constraints and existing records are unchanged. Revert the commit to restore the previous validation. The updated PR head still needs hosted checks.

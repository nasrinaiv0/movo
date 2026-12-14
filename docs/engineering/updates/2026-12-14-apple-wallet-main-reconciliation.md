# Apple Wallet alerts: main reconciliation

- Purpose: resolve #441's shared progress-register insertion conflict against main `a21f15c122a7a0c648b90e138df2c444788f31ca` without rewriting financial or native functionality.
- Original PR head: `19e217c3af0e08e5e5084c416200edbf179fb952`; merge base: `f78364495a9dbfafaaea30ecad6f68587027d919`.
- Preserved all feature blobs, tests, and translations; integrated the exact main-only paths, including #433 and #439. The only overlapping path is `docs/PR_PROGRESS.md`, combined additively with both histories intact.
- Validation: source blob identities and additive merge preconditions checked. Fresh hosted CI, preview, and physical-device validation not yet performed on the new merge commit.
- Data/security: no new API, schema, credential, or authorization changes from this reconciliation. Original Wallet alert feature still requires issuer-specific and physical-device acceptance.
- Rollback: revert the reconciliation or retain the original PR head; do not force-push protected main. No release, migration, or promotion.

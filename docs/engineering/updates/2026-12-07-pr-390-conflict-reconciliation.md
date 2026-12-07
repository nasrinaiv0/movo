# PR #390 conflict reconciliation

Date 2026-12-07. Contributor Codex.

Merge `main` at `ee85506e` into the existing draft and keep all entries in `docs/PR_PROGRESS.md`. The application and migration files use the normal Git merge. The conflict resolution adds no runtime behavior, data changes, or new permissions.

The register retains 478 sections from the two parents. Eight focused suites passed on the merged tree, covering 165 tests for automation, the NasrinAI API and UI, Settings, cloud reset, and legal documents. The account consent change still requires compatible client and database rollout, including the migration before enforcement. No migration is applied by this branch update. The pre-merge branch state remains available at the first parent.

After PR #387 merged, the draft was reconciled again with `main` at `0e9f7601`. Git combined the independent finance repository changes. The sole conflict was the progress register, resolved by retaining both sides. The consent rollout conditions still apply.

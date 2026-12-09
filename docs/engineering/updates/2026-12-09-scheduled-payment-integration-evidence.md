# Scheduled-payment integration evidence

2026-12-09 · Codex

The December 7 local reconciliation of [PR #388](https://github.com/nasrinaiv0/movo/pull/388) combined the scheduled-payment guard with the ledger amount checks and iOS acceptance retry from `0e9f7601`. The final PR head omitted the local reconciliation note. This update preserves that evidence and adds its entry to `docs/PR_PROGRESS.md`.

## December 7 validation

The local record for `57e812d172c133b3845b6ec611b3040cc3ccc2c5` reports a successful production build and 2,059 passing Jest tests in 304 suites. Eight 390 px guest comparisons of Financial Planning and Money Flow matched the contemporary `main` pixel for pixel, covering light and dark themes with Glass enabled and disabled. The record also reports passing PostgreSQL 17.11 and 18 isolation checks on the previous branch head.

## December 9 verification

`git diff --exit-code 57e812d1 7dd4997b -- . ':(exclude)docs/PR_PROGRESS.md' ':(exclude)docs/engineering/updates/2026-12-07-pr-388-main-reconciliation.md'` exited 0. The local reconciliation matched the final PR tree apart from the two documentation files. `git merge-base --is-ancestor c4f593a5 HEAD` exited 0 on base `90bab2ba`, confirming that the merged PR is in the release history.

The December 7 results describe that historical candidate. The later atomic logging implementation has its [own engineering record](2026-12-08-atomic-scheduled-log.md). This update changes two Markdown files. It needs no migration, configuration change or deployment. Revert the documentation commit to remove this note and its progress entry.

## Reconciliation with the native release notes

Merging current `main` at `093767e3` into #413 found one conflict in `docs/PR_PROGRESS.md` because both branches added an entry before the integrated release record. The resolution keeps the native release entry and places this note next to the original #388 entry.

The staged diff against current `main` passed the whitespace check and changed only the two Markdown files in this PR. A three-way merge simulation with the Home background PR #414 completed without conflict. This reconciliation introduces no new application test results or release changes.

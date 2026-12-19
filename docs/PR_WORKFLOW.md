# MOVO PR Progress and Audit Trail

## Purpose

Every pull request must leave a durable record of intent, implementation progress, review, validation, blockers, and final disposition. The GitHub PR is the detailed timeline; `docs/PR_PROGRESS.md` is the repository-wide index.

## Local changes

Commit every task-related change to its corresponding PR branch and push it before handoff or merge. Keep changes for different PRs separate. Check `git status --short` for missed files and compare the local commit SHA with the PR head on GitHub. Keep unrelated local work, credentials and generated build output out of the commit. If a push fails, keep the commit and report its SHA and the blocker.

## Required lifecycle

1. **Open** — use the PR template; state scope, owner, acceptance criteria, risks, and initial plan.
2. **During implementation** — add dated progress notes to the PR description or timeline. Link meaningful commits, review decisions, CI runs, preview links, and blockers. Keep the central register aligned when status or scope materially changes.
3. **Validation** — report test and build outcomes for the current head SHA. Separate passing checks from skipped/canceled checks and manual review. A canceled Vercel build is not a successful deployment.
4. **Review / blocked** — document requested changes, the decision, who owns follow-up, and any linked issue. Do not silently drop unresolved findings.
5. **Merge / close** — record final disposition and date, merge commit if merged, final checks, and remaining follow-up issues in the historical section of the register. Closed-but-unmerged PRs must also be retained.
6. **Reconciliation** — when working on MOVO, inspect all open PRs and update the register; never rely on memory or a one-time snapshot.

## Required progress entry

Use a short dated entry in the PR timeline, for example:

`YYYY-MM-DD — Progress: <change>; Validation: <test/build and current head SHA>; Blocker: <none or detail>; Next: <specific next step>.`

## MOVO responsibility boundary

- Architecture, business rules, data model, API contracts, integrations, security, integrity, tests, and deployment correctness are engineering responsibilities.
- Codex and Claude have equal responsibility for design, frontend, native apps, backend, databases, security, accessibility, testing, documentation and release engineering. Either agent may implement and verify any task end to end. Coordinate overlapping work through the active PR. No handoff between agents is required. Preserve independent reviews and owner approvals. See the [MOVO 2.0 implementation plan](MOVO_2_PLAN.md). Preserve applicable store evidence, independent reviews, GitHub approvals and release safeguards.
- Sample finance records must remain clearly labeled as sample data. Never imply that mock notification settings deliver real push/email notifications.

## Recordkeeping standards

- Preserve links to PRs, commits, CI runs, and issues.
- Do not store secrets, credentials, or real financial data in the register.
- Do not claim a feature is complete merely because its code exists.
- Do not claim all checks passed based on an older SHA or a skipped/canceled job.
- Historical records are append-only in intent: correct mistakes transparently; do not erase completed PR history.

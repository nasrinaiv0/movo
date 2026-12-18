# AGENTS.md — MOVO implementation entry point

Codex owns remaining frontend, native, database, security, testing and release engineering. No additional Claude review or handoff is required. Review the change adversarially, separately from implementation. Preserve all protected checks and independent release attestations. A self-review never substitutes for required evidence.

Read CLAUDE.md, README.md, docs/PR_WORKFLOW.md, docs/PR_PROGRESS.md, relevant nested instructions, engineering updates and handovers before editing. Confirm the current owner brief, main SHA and open PRs. Branch instructions from completed work, including the [PR #347 brief](docs/engineering/handovers/MOVO_CODEX_HANDOVER.md), are historical.

- Use a task branch based on current main. Preserve contributor work, document any consolidation, never force push or commit directly to main.
- Quality, security, canonical accounting, privacy, owner-scoped state, entitlements, accessibility and functional behavior take precedence over decorative motion. Reuse shared tokens, navigation/back stack, icons and existing components. Use measured smooth transitions and reduced-motion variants. No imitation of Meta assets or branding.
- Commit and push all task changes to the corresponding PR branches before handoff or merge. Verify the remote PR heads and working tree as described in [the PR workflow](docs/PR_WORKFLOW.md).
- Document evidence, changes, contributor and tests in docs/PR_PROGRESS.md and a dated engineering update BEFORE every commit. Test isolated with fictional data and existing approved resources; inspect actual rendered screenshots; verify new exact-head CI. No fake tests, skipped required gates, blind dependency upgrades or duplicate implementation.
- No merge, remote migration, paid provisioning, rollout flag activation, production deployment, signing credential use, store submission or production changes without separate explicit owner authorization. Do not upload private code or user data to unapproved external services. Independent review is an explicit gate, not self-approval.

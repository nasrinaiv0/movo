# AGENTS.md — MOVO implementation entry point

The [mobile handoff](docs/engineering/handovers/2027-01-01-mobile.md) and [verification notes](docs/engineering/updates/2027-01-01-mobile-handoff.md) cover the January 2027 iOS, Android and launcher reviews.

Codex and Claude have equal responsibility for design, frontend, native apps, backend, databases, security, accessibility, testing, documentation and release engineering. Either agent may implement and verify any task end to end. Coordinate overlapping work through the active PR. No handoff between agents is required. Preserve independent reviews and owner approvals. See the [MOVO 2.0 implementation plan](docs/MOVO_2_PLAN.md). Review the change adversarially, separately from implementation. Preserve protected checks, platform signing, independent approvals and store requirements. Production downloads require no custom paperwork. [Store declarations and rights](docs/store-compliance/OWNER_RELEASE.md) are reminders before upload. Delivery and submission retain candidate-specific evidence checks. No custom review signature is required. Agents cannot approve or sign for the owner.

Read CLAUDE.md, README.md, docs/PR_WORKFLOW.md, docs/PR_PROGRESS.md, relevant nested instructions, engineering updates and handovers before editing. Confirm the current owner brief, main SHA and open PRs. Branch instructions from completed work, including the [PR #347 brief](docs/engineering/handovers/MOVO_CODEX_HANDOVER.md), are historical.

- Use a task branch based on current main. Preserve contributor work, document any consolidation, never force push or commit directly to main.
- Quality, security, canonical accounting, privacy, owner-scoped state, entitlements, accessibility and functional behavior take precedence over decorative motion. Reuse shared tokens, navigation/back stack, icons and existing components. Use measured smooth transitions and reduced-motion variants. No imitation of Meta assets or branding.
- Commit and push all task changes to the corresponding PR branches before handoff or merge. Verify the remote PR heads and working tree as described in [the PR workflow](docs/PR_WORKFLOW.md).
- Document evidence, changes, contributor and tests in docs/PR_PROGRESS.md and a dated engineering update BEFORE every commit. Test isolated with fictional data and existing approved resources; inspect actual rendered screenshots; verify new exact-head CI. No fake tests, skipped required gates, blind dependency upgrades or duplicate implementation.
- No merge, remote migration, paid provisioning, rollout flag activation, production deployment, signing credential use, store submission or production changes without separate explicit owner authorization. Do not upload private code or user data to unapproved external services. Keep all other independent review requirements, including configured GitHub approvals.

## Owner approval for the MOVO reporting rollout

On 28 December 2026 the owner explicitly approved all owner decisions for [PR #543](https://github.com/nasrinaiv0/movo/pull/543), including its merge, production deployment and activation of both AI response reporting and Friends message reporting. **No owner approval is pending for this rollout.** Do not ask again for those actions.

The owner will build the IPA and AAB. Verify technical checks, signed builds and store review results separately. The authorization requirements above continue to apply to unrelated changes.

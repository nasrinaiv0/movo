# PR #383 stabilization reconciliation — 2026-12-06

## Before-commit evidence and scope

Frozen topic head `8a469341d623e708ca60b1723521568040444244`; current main `ab1e3ba5fe11c0ab26c3925b75454e2061643f22`; common base `a285db7bd7353e9be32f00c449aaf6de41068611`. The owner requested final stabilization, reproducible fixes only, no PR merge into main, production changes, live signing, or publication. GitHub reports PR #383 conflicting. Complete recursive trees (not truncated) show six main-side changed paths and 21 topic-side changed paths relative to the common base, with exactly one overlap: `docs/PR_PROGRESS.md`. Both registers are byte-for-byte prepend-only in the retrieved text, preserving all 458 shared sections; main adds one section and the topic adds three. The resolution retains all four entries and adds this documented reconciliation for 463 sections total. Carry the five nonoverlapping main changes forward without editing their blobs. No new application logic, permission, dependency, schema or release-gate changes. Both histories retained on the topic branch only; no PR merge into main.

## Verification on previous heads (not new combined-head acceptance)

- GitHub reports 25/25 successful workflow runs across drafts #378, #379 and #383. #383's protected live signing job was intentionally skipped. Its documentation and dependency gates, disposable-key signing, iOS/iPad XCTest and PostgreSQL isolation CI passed.
- Downloaded all six native artifact ZIPs for the three drafts; inspected 30 native screenshot captures and verified their embedded merge checkout provenance against GitHub parent commits. Downloaded #383's owner-branding artifact; all 48 responsive preflight fixture cases passed with zero automated axe violations in the tested region. These are prior-head simulator and fixture records, not live Play or physical-device acceptance.
- No exact-head Vercel deployment found for the three drafts and no independent submitted reviews recorded. Preserve all release controls, historical Play baseline, MFA, reviewed SHA, reservation, compliance and protected signing. Physical-device acceptance, original branding import, historical migration provenance and separate owner authorization remain open.

## Acceptance and rollback

Verify the resulting tree against both parents, preserving every non-overlapping blob and all register entries, then request fresh exact-head CI. Keep #383 draft. Do not dispatch live signing or publish. If reconciliation is defective, stop, preserve the prior head, and correct on the topic branch without rewriting main. No production mutations or changes to the other PRs. An independent reviewer must assess the combined head; prior green CI is not evidence that the new combination has passed.

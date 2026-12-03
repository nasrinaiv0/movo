# PR #361 — latest main conflict resolution

Date: 2026-12-02. Prepared before commit.

- First parent: `6d0f7b5e87ffaaf5f0b3ff01251eb8d6bcecb9c2` (PR #361).
- Second parent: `1013c2af22f21605b7957fcea3b2c791d63fa47c` (main); merge base `38ae89298fffa2d64cff72bfbc6e4405cd24f26c`.
- Complete non-truncated Git trees compared by path, mode, type and object SHA: 35 PR changes and 49 main changes; three overlaps. Preserve all 32 PR-only paths and all 46 main-only paths by exact Git object identity.
- `.env.example`: preserve both stock and withdrawal configuration with both approval switches disabled and no credentials populated.
- `docs/PR_PROGRESS.md`: preserve main history and all nine PR-only entries.
- `ios/App/UITests/MOVOAcceptance.swift`: retain exact main blob. It contains the PR's stale URL-prompt handling, guest readiness and relaunch checks and adds bounded tap polling plus Back navigation assertions. No acceptance weakened.
- Previous PR head: four reported Actions workflows succeeded. Fresh exact-head CI, integrated browser/native screenshots, independent review, licensing and physical-device acceptance remain required. Local repository checkout unavailable due to DNS; no full local tests claimed.
- Branch-only merge commit; no PR merge, release publication, production writes, payout activation or historical migration replay.

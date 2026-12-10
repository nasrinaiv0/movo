# MOVO production release verification follow-up

2026-12-10 UTC · Codex · Candidate `cf3287a62913b3e9d046d60a178ada12a2af1e94` · Production staging blocked

The signed `main` SHA and [active ruleset](https://github.com/nasrinaiv0/movo/rules/29151264) match the [previous checkpoint](2026-12-10-movo-release-verification.md). The exact-main [web](https://github.com/nasrinaiv0/movo/actions/runs/48390841505), [finance](https://github.com/nasrinaiv0/movo/actions/runs/48390841416), [Android](https://github.com/nasrinaiv0/movo/actions/runs/48390841634), and [iOS](https://github.com/nasrinaiv0/movo/actions/runs/48390841472) release runs remain green. [PR #414](https://github.com/nasrinaiv0/movo/pull/414) merged this SHA.

## GitHub environment gates

- GitHub reports `nasrinaiv0` as the sole required reviewer for `movo-release-verification`, with self-review prevention enabled. The connected GitHub identity is also `nasrinaiv0`, so dispatching through this connection would leave the run without an eligible reviewer. Codex can review the technical evidence and has no separate GitHub reviewer identity for this repository. An independent dispatcher or another eligible reviewer is still needed for GitHub approval.
- Administrator bypass remains enabled. The deployment branch policy is null. GitHub REST rejected the requested main-only policy update with HTTP 403, `Resource not accessible by integration`. A repository administrator must disable administrator bypass and configure a custom branch rule matching only `main`, while preserving self-review prevention and the required reviewer. The workflow was held at the environment gate.

## Vercel Git import and production hold

- Vercel's GitHub installation lists the intended repository `nasrinaiv0/movo`, ID `1416421136`, with `main` as the default branch. The SHA-pinned import produced preview deployment `dpl_3iQ7h8B9p9V5vG37esFWzP7MUwiF` with an `ERROR` state and `git_info_fail`. No build events were available. [Failed Vercel deployment](https://vercel.com/nasrinai-inc/movo/3iQ7h8B9p9V5vG37esFWzP7MUwiF)
- An exact-commit-reference import and a redeploy of that failed preview following a cooldown both returned GitHub API HTTP 429. Vercel request IDs are `iad1:hnd1:iad1:sfo1::948pz-1796864093662-426092507e6a` and `iad1:hnd1:iad1:sfo1::7l55h-1796864319335-888fcd600595`. The linked installation needs investigation with the Vercel project owner or Vercel Support. This checkpoint has no READY deployment for the candidate SHA.
- MOVO Vercel Preview Verification still needs the READY canonical Git-sourced preview and working GitHub environment controls. Once that run and hosted browser acceptance pass, create an unassigned production-target build and independently verify its immutable deployment URL and SHA with production settings. Owner approval must name the tested production deployment ID before any promotion. This checkpoint did not produce a production-stage deployment ID.

## Exact-main local evidence

- Chromium exercised fourteen splash cases, including standard and tall artwork, first visit, a slow main bundle, returning sessions, opt-out and missing-artwork fallback. The wallet's fill animation ran with regular motion enabled and stayed static with reduced motion. Ten Home cases covered five phone, tablet and desktop viewports in light and dark, including the custom accent fade. Eight bonnet profiles from the previous checkpoint remain available. The loopback verifier checked eight startup files and the missing-static-file 404.
- The existing PWA Chromium fixture passed with notification permission denied. It covered the verified public cache, offline wallet, handling of host outages and authorization failures, a waiting worker, isolation of an open draft in a second tab, explicit refresh, scoped cache cleanup, and preservation of the encrypted pending workspace. SHA-256 checks confirmed the exact original local HTML and worker were restored after the second-revision fixture.
- All 52 focused Node checks passed. The production dependency audit reported zero advisories. The full audit reported eight known high-severity development dependency entries and passed the checked-in advisory regression gate. Local screenshot files cover the artwork, bonnets, Home layouts and PWA states using synthetic data.

## Live domain and rollback

The production alias [movo.nasrinai.com](https://movo.nasrinai.com/) still serves the READY deployment `dpl_AczcDEY3VscpK7k2Qmqtzka4i8Pf` at `ed65329d6b73a656552bd8a657b8a07c79b8a5eb`. Public reads returned HTTP 200 for the root, worker and purchase configuration endpoint, with Content Security Policy and HSTS headers present. Both Christmas artwork paths and the release manifest returned the same HTML body as the root.

Vercel marks the live deployment as a rollback candidate and its audit history records disabled custom production-domain auto-assignment. The rollback-specific API still denies this connection. The original artifact remains a candidate for restoring the current behavior. Owner rollback access and a rehearsal against non-production aliases are still pending. Preserve the verified Supabase migration ledger and check the known artwork limitation when assessing any rollback. Production routing, database state, and the app source were preserved throughout this checkpoint.

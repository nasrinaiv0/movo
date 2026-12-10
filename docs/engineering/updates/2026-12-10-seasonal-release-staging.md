# MOVO seasonal release staging

2026-12-10 UTC · Codex · Main candidate `cf3287a62913b3e9d046d60a178ada12a2af1e94`

`movo.nasrinai.com` still routes to `dpl_AczcDEY3VscpK7k2Qmqtzka4i8Pf` at `ed65329d6b73a656552bd8a657b8a07c79b8a5eb`. Public reads returned the HTML shell at the two Christmas artwork paths and at the release manifest path. Vercel still marks the older deployment as a rollback candidate. Rollback access and rehearsal remain pending.

## Candidate and protected verification

- The GitHub connection was restored on Vercel. Vercel accepted the exact-main canonical Git request and completed READY preview `dpl_7KdppKXmKxvVCavLdzgV8pUHaHZm` with target `null`. This attempt cleared the previous Git import failure. The provider reports the candidate SHA. The protected preview workflow remains due to verify the Git provenance and HTTP startup assets.
- Vercel also lists the READY production-target deployment `dpl_At1my6nMWPQ1Gmgd5pmxf1ZSEB4n` for the same SHA. Vercel's build logs show that both deployments generated the eight-file release manifest. The production target's immutable hostname redirected an unauthenticated read to Vercel protection. Independent authenticated verification of the bytes served by that production artifact is outstanding. The public production alias still points to the rollback deployment.
- GitHub's active MOVO ruleset protects `main`. The [web](https://github.com/nasrinaiv0/movo/actions/runs/48390841505), [finance](https://github.com/nasrinaiv0/movo/actions/runs/48390841416), [Android](https://github.com/nasrinaiv0/movo/actions/runs/48390841634), and [iOS](https://github.com/nasrinaiv0/movo/actions/runs/48390841472) workflows passed for this SHA when run. GitHub still reports administrator bypass enabled and no deployment branch policy for `movo-release-verification`. The sole reviewer `nasrinaiv0` has self-review prevention enabled and is also the connected dispatch identity. Correct the environment controls and arrange an independent eligible reviewer or dispatcher before running the protected workflow.
- A fresh production dependency audit found zero advisories. A fresh full audit of the same lockfile reproduced the development advisory gate failure at `css-minimizer-webpack-plugin`, via the CSS optimization chain and SVGO. [PR #415 Phase 1](https://github.com/nasrinaiv0/movo/actions/runs/48454159621) recorded the same failure. The review draft is separate from the seasonal features already present on `main`. Address the development advisory through the existing reviewed dependency process and keep the gate in force.

## Seasonal and database evidence

The exact-main local build passed the loopback verifier for eight startup files, including both approved WebPs and a missing-asset 404. Chromium verified the standard and tall loading artwork, the wallet animation, reduced motion, fallback states, and responsive light and dark profiles. The existing bonnet fixture passed eight profiles, including the synthetic Owner Console enable and disable flow. Hosted behavior on the immutable targets is still pending.

Read-only production catalog checks found the owner studio migration `20261204090000` and the four verified release migration aliases. The custom loading screen is enabled with holiday decorations for December 3–26, and Christmas is selected. The bonnet setting is absent, which resolves to off. An authorized owner can publish **Christmas bonnets on mascots** via App Experience once the verified owner build is available. No settings or migration changes were applied during this checkpoint.

The release requires the protected preview check, independent verification of the staged production artifact, resolution of the security gate, rollback readiness, and owner approval naming that exact deployment before promotion. No production promotion was requested.

# Show the scheduled community artwork at startup

2026-12-12 UTC · Codex · base `8a6d90c8c14211244f4557fde28d8adf54a819b8`

The requested illustration shows people around the wallet. Read-only inspection found that the domain still served the older `ed65329d` build. Both Christmas WebP paths and the release manifest returned the same 3,845 bytes of HTML. The scheduled launch screen had decorations enabled from December 3 through 26 while Home was off. The old code required Home to be on and waited 1.2 seconds to request public settings. A quick session could finish behind the static shell before it ever saw the selected screen.

## Change and boundaries

- `src/lib/loadingScreen.js` uses the selected holiday calendar for an enabled, explicitly dated and decorated launch screen when Home is off. Active themes still follow their own dates. Opt-out, empty selections, invalid settings and end dates remain effective. The preview and cached snapshot use the same rule. `src/owner/OwnerExperience.js` identifies the active decoration and labels preview-only changes.
- `src/lib/appConfig.js`, `src/App.js` and `src/lib/useLaunchSplash.js` start the existing public read promptly. An uncached online launch allows 650 ms for settings before releasing a ready app. Late replies update the cache without reopening a dismissed screen. The session and vault gates remain in place. Christmas gets one second plus up to 600 ms for image decoding. Other branded launches get 450 ms. The standard shell has no minimum hold.
- `public/splash.js` redraws the existing shell with the same text, shape and palette validation. Both approved WebP files and the single SVG wallet are unchanged. No new storage key, API permission, schema change, external image source, financial data use or live setting change.

## Evidence and remaining checks

The initial tests in `src/lib/loadingScreen.test.js` reproduced both the absent season and the unchanging first frame. A timing test in `src/lib/useLaunchSplash.test.js` also reproduced a fade before delayed artwork got a full visible interval. The fixes passed these scenarios.

All 2,118 tests in 310 Jest suites, Node 26 typecheck, optimized build, offline shell (273 resources), eight-file local release evidence and 20 release/offline contract tests passed. The browser build used fictional configuration credentials and intercepted requests. On loopback Chromium, fresh 320×568, 390×844, 768×1024 and 1440×900 launches showed one wallet and the illustration in both light and dark modes, with reduced motion in dark. Each pair had identical screenshot bytes. One parallel screenshot attempt caught the next screen after the fade. The complete sequential rerun confirmed visibility and dismissal, including cached launches with failed refresh, disabled settings, network failure, a 1.65 s settings delay and a 500 ms image delay. The delayed image case started fading after 1.54 s. First visits without a timely response use the shell and can show the saved settings on the next launch.

Claude Opus 5.5 review request — independently check launch timing, saved opt-out, focus during handoff, visual fidelity, reduced motion and safe areas. Review the owner preview labels, padding, typography, buttons, responsive layout and performance. Preserve the exact assets. Independent approval and physical native acceptance remain open.

Check the PR commit in CI and Vercel. Before release, verify the reviewed main artifact via the protected release flow and obtain owner approval. After promotion, confirm that the domain serves the matching manifest and image/webp hashes, then test fresh and updated installed apps. Existing native packages need updated bundles. Roll back by reverting this change and using the prior approved release. No production deployment or store action was taken.

Codex integrated main for PR #418 and preserved the #415 update dialog and both progress entries. All 89 focused tests passed across five suites.

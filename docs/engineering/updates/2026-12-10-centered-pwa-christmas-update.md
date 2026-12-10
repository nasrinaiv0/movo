# Center the PWA update with the MOVO mascot

2026-12-10 UTC · Codex · Base `cf3287a62913b3e9d046d60a178ada12a2af1e94`

A waiting browser update previously used an inline notice at the top of the screen. `src/components/WebUpdateDialog.js` and `src/App.css` center MOVO’s Aries mascot, the update message, and the controls over a blurred backdrop. The browser keeps the background inactive while the dialog is open. **Not now** and Escape dismiss the notice, and the pending update remains available in Settings. `src/lib/webAppUpdate.js` includes the worker revision so dismissing one update does not dismiss a newer one. The existing guard for drafts, in-flight work, other dialogs, and other tabs still controls activation.

The production bundle includes the approved standard and tall Christmas loading artworks from `main`. Aries uses the same owner-controlled bonnet shown on Home and respects the user’s seasonal decoration preference. The change does not modify the artwork files or hosted holiday configuration. No API contract, database migration, financial record format, or permission change is required. Reverting the commit restores the inline notice and existing worker behavior.

The local Node 26 build passed 2,110 Jest tests and the 13 prebuild Node tests. The final dialog bundle compiled, and the focused update and offline suites passed 12 tests. Isolated Chromium validated the standard and tall splash images, WebP responses, the bonnet on Home and the update dialog, blur and centering at 320, 390 and 1280 px, light and dark rendering, focus restoration, offline startup, and guarded refresh that preserves a draft in another tab. The test uses fictional data and public settings on loopback. The seasonal PR workflow captures the screenshots in `movo-pwa-christmas-rendered` and keeps the existing all-mascot bonnet artifact.

Exact-head PR checks, independent review, and hosted acceptance are required before release. This change was prepared without assigning or promoting a production deployment.

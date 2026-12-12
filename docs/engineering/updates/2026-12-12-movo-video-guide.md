# MOVO welcome and video guide

Codex worked locally on `ui/movo-video-guide`, based on `8a6d90c`. The owner requested a gentler welcome and a cursor-led tutorial in place of the Home completion checklist.

## User flow

The welcome page offers the optional video, sign-in, registration and local setup. Opening or closing the video leaves onboarding unfinished. Import preview and confirmation, plan access, the legal gate and owner boundaries are unchanged. Home no longer renders the checklist, regardless of any previously stored progress. Settings and Help Center replay the same guide. Keep the Skip button accessible for native onboarding.

## Media

The original silent video was a 780 × 840 H.264 MP4 at 20 frames per second. It runs for 459.85 seconds and contains 16 chapters with 112 timed instructions. The app mounts the video only when requested. The English captions and readable steps use the video clock and stay available if the MP4 cannot load. Playback starts paused for reduced motion. The interface strings use the existing language catalogs.

The recording uses isolated browser renders of MOVO with original-only artwork and invented records. The sample debit card shares Sample Bank’s balance. The recorded lunch expense changes the example balance from PHP 5,000 to PHP 4,750. All network requests were intercepted during capture. The schedule, scanner and automation sheets used local fixtures. No live registration, payment, transfer, bank connection or AI scan occurred. The external phone setup diagrams illustrate the choices in MOVO’s automation recipes. Platform labels may vary. See [Apple’s Shortcuts guide](https://support.apple.com/guide/shortcuts/add-automations-apdfbdbd7123/ios).

For future edits, capture each target’s bounds and screen at the same time. Crop around the target, animate the pointer to the interior and check both the control and resulting state. Re-encode the MP4 and regenerate `src/components/guideTimeline.json` from the same frame counts. Review the setup instructions against `src/lib/autoLog.js`. Version the media URL when replacing the file.

## Validation

- Local Jest suite with UTC time zone passed 2,111 tests across 309 suites. An initial New York run of App.test.js placed the fixture’s October 1 tuition payment in September. The fixture uses UTC+8 and the date-dependent assertion passed in UTC. No financial logic or expected amounts changed.
- Verified type checking and the production build locally. Tested playback and seeking through the local MOVO HTTP server with range requests enabled. Reviewed browser renders from 320 to 1290 CSS pixels, including dark mode and a returning guest with checklist hiding disabled.
- Physical iOS and Android playback, real phone automation, hosted CI and independent review remain unverified. No publishing, signing or deployment was performed.

## Frontend motion and audit

Codex reviewed the welcome, chapter player, Home, Wallet, transaction entry and history, Menu, Settings and empty Cards state in isolated Chrome. The 12 before-and-after comparisons include light and dark views at 320, 390, 768 and 1280 CSS pixels. These local review artifacts use fictional records and are separate from the shipped tutorial.

- `src/components/JadeCards.js` and `src/lib/jadeScene.js` render original beveled cards for Walkthrough and Wallet with the existing Three.js dependency. The scene starts on visibility, follows pointer movement without intercepting scroll, and settles to idle. It uses only its own decorative shapes and MOVO mark. It receives no account data. Data saver, motion preferences, missing WebGL and graphics loss leave the still available. The separate renderer and scene chunks total about 129 kB gzip. The offline shell can cache chunks separately from runtime execution.
- `src/App.css`, `src/components/Onboarding.css`, `BalanceEngraving.js`, `MovoGuide.js` and Home and Wallet refine motion, chart decoration, chapter position, control hierarchy and narrow labels. The video shows the earlier styling with the same controls. `CardDeck.js` cleans up outgoing cards even after a list refresh. `ui.js` and `src/lib/motion.js` display the actual amount on entry and ease subsequent changes.
- `src/screens/Transactions.js` still uses the existing initial cycle, while the device date now determines relative labels, current-cycle status and day marker. Historical records had appeared as Today. No balance calculation, ledger write, auth, API, database, entitlement or sharing behavior was added.
- The final UTC run passed 2,116 tests across 310 suites, including reduced motion, artwork fallback, changed calendar labels and rapid card switching. Type checking, the strict optimized web build, offline worker generation and whitespace checks passed. A translation extraction failure in an intermediate run was fixed by using the standard media query call.
- Using Chrome software WebGL, pointer input changed the canvas and the idle scene produced zero drawArrays calls over a 370 ms sample. Simulated context loss, missing WebGL, data saver and motion preference changes preserved the still. Verified the last chapter and paused reduced-motion start. This does not measure hardware frame rates. Check native keyboards, screen readers, device playback, narrow receipt layout and scheduled launch coexistence before release.

## Review and rollback

The branch is intended for a separate draft PR. #415 concerns the PWA update dialog and #418 concerns scheduled launch artwork. Both also touch App.js and the PR register, so review their integration against the current base before merging. Hosted validation and independent review are pending at commit time. For rollback, revert the welcome and motion commit together with its MP4, generated translations and tests. No migration or user data cleanup is needed.

## 2026-12-12 · PR #419 packaging follow-up

Both container and unsigned iOS builds at 851fc81 rejected the new root MP4. Codex updated `scripts/check-app-store-rights.cjs` to require this exact first-party recording by SHA-256. The identity check is independent of rights and store approval. Legacy tutorial assets remain excluded. No additional file extensions, arbitrary uploads, exemptions or remote content are allowed. The review packet records the provenance and remaining owner review.

All three checks in `scripts/check-app-store-rights.test.cjs` passed, including missing and altered video, unexpected artwork and unchanged submission safeguards. The local unsigned original-only build completed with 98 offline shell resources and passed its bundle audit. The MP4 remains an on-demand resource for the browser. No code for processing financial data changed in this follow-up. Revert both PR commits together to roll back the guide. Hosted checks must run again on the new revision.

## Narration for PR #419

Codex added an English female voice to all 112 cues using [Kokoro v1.0](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) locally with the af_heart voice at 1.06 speed. The narration follows the timeline with shorter wording for tight cues. The captions retain the full instructions and exact field names. The quiet keyboard accompaniment and two-note chapter chimes use synthesized tones with no external samples. The app downloads no speech model and sends no text to a speech service.

The v2 MP4 keeps the original video stream. Its embedded AAC track follows pause, replay and seeking. Chapter selection now starts at the cue boundary even when paused. Reduced motion starts paused at zero. If the browser blocks audible autoplay, use Play. The speaker button mutes both music and speech. Revert the audio commit including the file and package digest together to restore the silent edition.

Codex verified all cue lengths against their windows. FFprobe reported 459.85 seconds for both tracks. The H.264 stream hashes matched before and after muxing. The optimized player compiled and the five guide tests and three packaging checks passed. Chromium decoded audio at 320 and 900 CSS pixels. Tested mute, unmute, final chapter selection and reduced-motion startup. Physical device testing and independent review remain pending.

Codex integrated main for PR #419. Settings retains the update prompt and narrated guide. The centered dialog still locks page scrolling. All 87 focused tests passed across four suites.

Codex tested the combined #418 and #419 changes with the #415 update dialog. All 105 focused tests and three packaging checks passed locally. GitHub checks are pending.

## Shared accent background

Codex extended the Home accent fade to the shared app shell for #419. The optimized build passed. Chromium at 390 × 844 showed the custom purple accent on Home, Wallet, Transactions, Menu and NasrinAI Chat in both light and dark modes. The fade retains the existing scenery exception and uses 26% opacity in light mode and 18% in dark mode.

## Compact tutorial player

Codex updated [PR #420](https://github.com/nasrinaiv0/movo/pull/420) with a compact phone frame, smaller captions and theme-aware controls. The media clock triggers a brief zoom at chapter boundaries and marked page changes. Reduced motion suppresses zoom. The recording and narration remain unchanged. The optimized build and 75 guide and App tests passed. Chromium verified playback, mute, seeking and reading at 320, 430 and 900 pixels. Physical iOS verification is pending.

# A smaller panel for the MOVO guide

16 December 2026 · Codex · `fix/movo-guide-polish-20261216` · [base 76f94a97](https://github.com/nasrinaiv0/movo/commit/76f94a970f1ec745b360322290e6c398eb096c45)

The owner asked to keep the existing MOVO guide and reduce the height of its controls. Open the guide from Welcome, Settings or Help Center. The opening chapter should leave more room for the recorded phone and keep the caption, timeline, Play and Steps immediately available.

## Before and after

These are CSS pixels from the English opening frame at default text size in Chromium with reduced motion. Longer captions and larger text can use more space. The screenshots use the bundled sample recording.

| Viewport | Original panel | Compact panel | Original video | New video |
| --- | ---: | ---: | ---: | ---: |
| 390 × 844 | 270 | 188 | 221 × 472 | 271 × 578 |
| 320 × 568 | 255 | 184 | 105 × 225 | 146 × 312 |
| 1280 × 800 | 304 | 198 | 332 × 708 | 332 × 708 |

| Original | Compact | Expanded |
| --- | --- | --- |
| ![Original controls and recording](evidence/2026-12-16-compact-guide/before-390.png) | ![One row of playback controls below the caption and timeline](evidence/2026-12-16-compact-guide/after-390.png) | ![Enlarged recording with caption, play and timeline](evidence/2026-12-16-compact-guide/expanded-390.png) |

[Small phone](evidence/2026-12-16-compact-guide/small-320.png) · [Short landscape screen with keyboard focus on Steps](evidence/2026-12-16-compact-guide/landscape-568.png)

## Behavior and files

- `src/components/MovoGuide.js`, `Onboarding.css` and `Icon.js` put the sample and language label under the guide title, the chapter count next to the chapter name, and playback speed, Previous, Play, Next and Steps on one row. Touch targets remain at least 44 × 44 px. Long button labels can switch to icons with accessible names.
- The size button enlarges the same video in place. Back or Escape restores its controls first. The caption's replay button plays from that step. The speed menu offers 0.5× to 2×. Opening Steps pauses playback. A selection made before metadata loads or while the video is unavailable survives loading or retry. Reopening starts a fresh visit.
- `src/i18n/catalog/zzzz-guide-controls-20261216.js` and the generated files in `src/i18n/locales/` supply 5 controls and 14 missing chapter names in the 11 other complete languages. English narration and written instructions are unchanged.
- `src/components/MovoGuide.test.js` and `scripts/ui-qa/launch-guide.cjs` cover the added behavior. A separate code review caught keyboard search by chapter title, Play falling below the fold on a short landscape screen, and a tall, narrow phone where expanding did not increase the video width. The picker now starts with each title. Short screens use two columns and a narrow expanded video can use the side margins. All three cases have regression checks.

## Verification

- `CI=true GENERATE_SOURCEMAP=false npm run build` passed the 15 prebuild checks, translation generation, type checks, all 2,392 tests in 331 suites and the optimized build. A focused rerun passed 44 guide, welcome, setup and translation tests. The existing React test warnings were nonfatal. ESLint on the edited components and translation source and `git diff --check` passed.
- `node scripts/ui-qa/launch-guide.cjs` ran on the local production build using Playwright, Chromium and axe-core. All 12 sizes passed in light and dark themes. Coverage includes every chapter and all 112 transcript entries, target sizes and hit testing, chapter search, keyboard focus, expansion, playback, retry and reduced motion. The 390 and 1280 px samples had no axe WCAG 2.0/2.1 A or AA violations in the player, expanded view, reader or video error state.
- Additional local checks exercised the largest app text setting in 12 complete languages at five sizes in each of Chromium and WebKit. Settings and Help Center both returned focus to the invoking control after closing at 320, 390 and 1280 px. These checks included the Shortcuts and Google Pay chapters. Browser checks used loopback, sample data and blocked external writes.
- `CI=true npm run build:app-store` and `node scripts/check-ios-release-readiness.cjs` passed. The unsigned assets also passed the WebKit Settings and Help Center checks. All 25 App Store asset, iOS readiness and release evidence tests passed. The source, web and unsigned bundles have the same `movo-guide-v3.mp4` SHA-256, `003305e91fe7551068d5771594851dfd193c806e9c80b499256cf4f03bcdd13d`.

## Short landscape

16 December 2026 · Codex · [PR #456](https://github.com/nasrinaiv0/movo/pull/456) · follow-up to [91244eb9](https://github.com/nasrinaiv0/movo/commit/91244eb9b5bed7fc0422562b9bb96feb7b87287d)

The opening frame fit, but on a 568 × 320 screen the longest English instruction at the largest text setting in Arabic placed the bottom of the panel at 337 px. In `src/components/Onboarding.css`, short landscape screens now give the caption some of the spare width beside the portrait recording. The panel ends at 300 px in that case. The video retains its aspect ratio. `src/components/MovoGuide.js` replaces the duplicate final time with a checkmark and a screen reader status so the controls stay put when playback ends. Only the Play triangle gets a solid fill, leaving the Replay arrows distinct.

[Longest caption](evidence/2026-12-16-compact-guide/landscape-caption.png) · [Completion](evidence/2026-12-16-compact-guide/landscape-end.png)

The regression in `scripts/ui-qa/launch-guide.cjs` failed before the fix and passed in both themes afterward. Capture names include width and height so that the two 320 px profiles keep separate evidence. The completion assertion in `src/components/MovoGuide.test.js` also failed before the fix and passed afterward. Additional Chromium checks covered 44 combinations of rotation, simulated safe areas, caption length and text size. Chromium and WebKit each passed 60 landscape layout checks at maximum text size across the 12 complete languages. Those checks measured all 112 caption strings with their localized headings at five widths and checked the final playback state. All 11 generated language files changed only the intended 19 strings. A separate loopback test reloaded the installed web shell offline, retried without a connection, then recovered the selected Google Pay instruction at 310.35 seconds after reconnecting. These checks did not use an account or a live service.

The follow-up touches only the guide, tests and evidence. Revert this follow-up alone to restore the initial compact layout or revert both commits in reverse order to restore the old guide. Fresh checks and independent GitHub approval are still required.

## Safety, rollback and release

The existing video and `src/components/guideTimeline.json` are unchanged. The guide uses component state only. There is no new tour, storage, permission, bank connection, API, authentication, database, RLS, entitlement or migration change. The included screenshots contain fictional records. Reverting the two guide commits in reverse order restores the previous player and translations without data repair.

The PR tracks hosted checks for its current commit and independent approval. Browser emulation does not establish physical device behavior. Device and assistive technology checks, signing, privacy review and release approval remain separate release gates. No production deployment, signing or submission was performed.

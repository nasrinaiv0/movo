# Responsive launch screens and a chapter-aware MOVO guide

**UX-01 / UX-02 · P1 · TESTED locally** on `ui/launch-and-guide`, based on `6febd31f317e8cf504d2fee2f434811f31258c22`. The owner's request to improve launch and the optional guide is the only design-scope exception. No account workflow, required legal acknowledgement, plan, revenue control or release gate changed.

## Findings and implementation

- **UX-01**. The initial branded screen could paint a dark device palette over a saved light preference. The first frame consulted only the old copy, while the app prefers the device key. `public/splash.js:15` now honors that same bounded device preference first, then the compatible copy. The existing color and shape allowlists still apply. The new test reproduces a stale dark copy disagreeing with a current light preference and checks the exact public keys read. No account-specific records are opened. `public/index.html:30–166` and `src/components/LoadingScreen.js` share a restrained accent fade, safe-area spacing, wrapping for long names and taglines and three decorative activity dots for brand mode. The dots move for a bounded interval only when motion is allowed. The anonymous shell uses static Home shapes and a wide navigation rail from 768 pixels. No amounts, fabricated progress, personal labels or looping skeleton effect. Existing launch, sync and decode deadlines are unchanged.
- Christmas keeps the two pinned WebPs, CSS `::after`, aspect-ratio selection and independently positioned MOVO SVG. Wide margins carry a soft extension of the same local image. The standard text fallback remains readable under a failed request. No extra holiday, owner override or new image URL.
- **UX-02**. The reader previously appeared under the full video and needed another scroll on small phones. Retry discarded the selected chapter. The dialog lacked keyboard containment and return focus. `src/components/MovoGuide.js:35–203` and `src/components/Onboarding.css:65–185` now offer a dedicated phone reader, side-by-side wide view, wrapping chapter title, current step, seekable timestamps, previous/next even when offline, buffering state and chapter-preserving retry after metadata. The keyboard stays inside the dialog and returns to the opener on close. Completion offers Replay and Done. It never completes onboarding, checks off a financial task, persists viewing history, or auto-advances the user. The original recording, 16 chapters, 112 English cues and sample-data label are unchanged. The former Home checklist remains retired.
- Regression tests live in `src/components/{LoadingScreen,MovoGuide}.test.js`, `src/lib/loadingScreen.test.js` and `scripts/ui-qa/launch-guide.cjs`. No schema, backend, permission, secret, transaction or production configuration changes.

## Actual validation

Node 26.14.0. Local browser runs used loopback with a synthetic public configuration and blocked all external requests. Cold-frame captures held the React bundle to inspect the actual HTML and CSS. Guide captures used the full local React production build and recorded MP4. The before build used the prior owner workspace revision with launch and guide files identical to base. These screenshots do not show a production session.

| Command or observation | Result |
| --- | --- |
| Initial focused Jest and appearance mismatch tests | Exit 1 as expected for five absent behaviors and, separately, the old preference taking precedence. |
| First full build | Exit 1. The translation extractor treated a CSS selector as display text. The focus guard now covers inert and hidden ancestors. No catalog suppression. |
| Focused Jest on launch, guide, Welcome, preferences, security guide and i18n | Exit 0, 70/70 across 8 suites. |
| `CI=true GENERATE_SOURCEMAP=false npm run build` | Exit 0. TypeScript passed. 14 prebuild checks, 2,138 Jest tests in 312 suites, 3,525 strings, 12 complete and 85 limited catalogs. Initial JS 514.87 kB gzip and CSS 122.64 kB. 283 offline resources. Existing React act and timer warnings remain. Local evidence was unstamped and is ineligible for promotion. |
| `OWNER_QA_CHROME=/usr/bin/chromium node scripts/ui-qa/launch-guide.cjs` with Playwright available via NODE_PATH | Exit 0. 20 profiles, 134 captures. Both themes at 320×568, 375×812, 390×844, 430×932, 768×1024, 1024×768, 1280×800, 1440×900, 844×390 and 360×960. Reduced motion, different OS and saved themes, long owner copy, both artwork ratios, blocked image, keyboard containment and focus return, transcript of all 112 cues, pause, seek, end/replay and missing media retry. Arabic and largest text at four widths. Axe 4.14 WCAG 2.0/2.1 A and AA reported no violations across player, reader and offline at 390 and 1280, both themes. Manual assistive-technology testing remains. |
| Browser regression while iterating | A 320 px screenshot showed wrapped time labels. A new one-line constraint failed before CSS adjustment and passed in every final profile. |
| `node scripts/ui-qa/pwa-lifecycle.cjs` | Exit 0. Real offline wallet, launch and bonnet states, update guard, focus restoration, cross-tab drafts and sealed pending sync. |
| `npm run build:app-store`, `node scripts/check-ios-release-readiness.cjs` | Exit 0 for asset packaging and source contracts. 107 bundled resources. No native signing or store approval. |
| `node --test scripts/check-app-store-rights.test.cjs scripts/check-ios-release-readiness.test.cjs scripts/movo-release-evidence.test.cjs` | Exit 0, 19/19. ESLint with React App config reported no errors and one CommonJS strict directive warning. `git diff --check` passed. |

## Visual evidence

| Surface | Before | After |
| --- | --- | --- |
| Anonymous shell | [Dark](evidence/2026-12-13-launch/before-320-dark-shell.png) | [Dark](evidence/2026-12-13-launch/320-dark-shell.png) |
| Branded startup | [Light](evidence/2026-12-13-launch/before-390-light-brand.png) | [Light](evidence/2026-12-13-launch/390-light-brand.png) |
| Christmas | Existing composition retained | [Phone](evidence/2026-12-13-launch/390-dark-christmas.png) · [Very tall](evidence/2026-12-13-launch/360-dark-christmas.png) · [Wide](evidence/2026-12-13-launch/1280-light-christmas.png) · [Missing artwork](evidence/2026-12-13-launch/390-light-missing-art.png) |
| Player | [Original](evidence/2026-12-13-launch/before-320-dark-guide.png) · [Time wrap during iteration](evidence/2026-12-13-launch/initial-time-wrap.png) | [Small phone](evidence/2026-12-13-launch/320-dark-guide.png) · [Desktop](evidence/2026-12-13-launch/1280-light-guide.png) · [Replay](evidence/2026-12-13-launch/390-dark-complete.png) |
| Reading | [Original](evidence/2026-12-13-launch/before-390-light-reader.png) | [Phone](evidence/2026-12-13-launch/390-light-reader.png) · [Tablet](evidence/2026-12-13-launch/768-dark-reader.png) · [Landscape](evidence/2026-12-13-launch/844-dark-reader.png) · [Large text and RTL](evidence/2026-12-13-launch/320-light-arabic.png) |
| Media failure | Retry previously reset to the start | [Offline](evidence/2026-12-13-launch/390-dark-offline.png) · [Same cue after retry](evidence/2026-12-13-launch/390-dark-resumed.png) |

Require hosted checks, physical iOS and Android playback and screen-reader acceptance, review and owner-approved release. Where MP4 bytes are unavailable the bundled transcript remains the fallback. Revert this commit and restore the prior tested artifact through the protected process. No data cleanup or migration is required.

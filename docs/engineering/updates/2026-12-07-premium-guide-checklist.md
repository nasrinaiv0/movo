# 2026-12-07 — Premium MOVO guide and Get started checklist

Owner request: replace the tutorial with a more premium one that teaches how to add a bank account, add a card, log transactions and explore every feature. The owner chose both: welcome slides, then a hands-on checklist.

## What changed

- **MOVO guide** (`src/components/MovoGuide.js`). A full-screen deck of original slides drawn in code (`GuideArt.js`), using MOVO's icon set, card shapes, the MOVO mark and Aries. It uses no screenshots, narration or third-party art.
  - `welcome` deck (5 slides) on first run, ending in **Get started**.
  - `features` deck (18 slides) from Settings → MOVO guide, Help Center and the checklist, ending in **Done**.
  - Next/Back, swipe, arrow keys, Escape and device Back (`pushBackLayer`) all work. **Skip** keeps its name, so the native first-run test still finds it.
  - Motion: a 24px ease-out slide in the travel direction, then parts settle in turn (50ms stagger, under 520ms in all). It uses transform and opacity only, and is off with reduced motion or in tests.
- **Get started checklist** (`src/components/GettingStarted.js`) on Home, after setup is finished. It has four steps:
  - Add a bank account: opens the account form as a bank.
  - Add a card: opens the account form as a card.
  - Log a transaction: opens the expense form.
  - Explore features: opens the `features` deck.

  Steps tick off from the person's own records (active bank or card accounts, any transaction). Only `guideExplored` and `gettingStartedHidden` are stored, and both are added to `DEFAULTS`. The checklist hides itself when every step is done, or when the person closes it. It is not shown while Home is being customised.
- **Welcome choices.** `Walkthrough` now receives no spotlight steps, and "Continue with local" finishes the welcome. The sign-in, sign-up and import choices are unchanged.

## Kept

- `FeatureTour.js`, `public/tutorial/` and `tourManifest` are retained but no longer loaded.
- Slide copy reuses the earlier guide's reviewed translations wherever it still holds. The 13 new strings are in `src/i18n/catalog/zzzz-guide-checklist-20261207.js` (11 languages). Locales were regenerated with `npm run i18n`.
- Illustration class lists are arrays, so the string extractor never treats them as copy.

## Validation

- New `src/components/MovoGuide.test.js` covers both decks, Skip/Escape/arrows, code-drawn art with no images, checklist derivation, step actions, hide and auto-hide.
- `Walkthrough.test.js` adds a check that an empty step list finishes the welcome.
- Full Jest suite, `tsc --noEmit` and the strict CI build were run on this branch. Screenshots were taken in light and dark (430×932).

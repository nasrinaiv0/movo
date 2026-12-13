# MOVO Shadow HD and branch integration

The owner requested importing the supplied Shadow HD archive and merging the seven open MOVO PRs. Codex is combining their original commits on #421. This lets GitHub verify the resulting tree before it reaches main. The new assets, automated checks and any remaining device checks are recorded below. No change to payment, seasonal controls, signing or store publication.

- [#422](https://github.com/nasrinaiv0/movo/pull/422) at 625a2333 — Preserved file routing and app deep links. Retained both progress logs.
- [#423](https://github.com/nasrinaiv0/movo/pull/423) at 7dc2ed5a — Retained the owner workspace, accessible sign-in, MFA and plan controls.
- [#425](https://github.com/nasrinaiv0/movo/pull/425) at 5919ddff — Combined mascot scenes and accents with the adaptive layout, glass dock and accessible labels. Rebuilt the dictionaries from both catalogues.
- [#426](https://github.com/nasrinaiv0/movo/pull/426) at 24f5790e — Preserved outfit opt-out and the owner holiday selector alongside the new Zodiac artwork.
- [#427](https://github.com/nasrinaiv0/movo/pull/427) at 01098d7a — Preserved theme-aware startup, guide position and recovery controls.
- [#424](https://github.com/nasrinaiv0/movo/pull/424) at 47a666ea — Preserved the independent iPhone and iPad jobs, prior URL dismissal, native assertions and separate opt-in Duo check. The last strict Duo run opened folded at 466 points. An expanded simulator or hardware run is still required to verify its right menu.

## In-app artwork and combined validation

The main app, themed startup, account cards, plans, owner workspace and icon picker now use the supplied transparent wallet or the corresponding 192px tile. Ink-light cards select the white mark. The QR renderer retains its original paths for contrast. The owner palette can tint the loading logo, and the vector is retained as a fallback for a failed image. Browser testing showed the startup shadow reached its lower bounding box, so SVG overflow now permits the shadow to extend beyond it. The Google Play store PNG adds opaque alpha without changing RGB pixels. Independent review caught this requirement and the stale SVG that conflicted with iOS packaging.

On the integrated tree the production build passed TypeScript, translation checks, 15 prebuild checks and 2,212 tests across 319 suites. Unsigned App Store packaging passed. Another 46 Node tests and 56 Python checks covered artwork, native acceptance scripts and release validation. The browser selected the 32px PNG and all five 192px tiles decoded. Inspected standard and seasonal startup and the picker with synthetic data. Rechecking the minor shadow adjustment and hosted results on the submitted revision. No signed store release, live account changes or separate deployment requested.

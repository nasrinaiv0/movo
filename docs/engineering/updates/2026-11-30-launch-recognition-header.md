# Launch recognition — remove redundant sheet title

Date: 2026-11-30 PHT. Contributor: ChatGPT. Parent `eda7fa668c505594ef56ea4cf36ab560c3ca0a5a`.

Owner requested removal of the visible “Launch Contributors” heading above the existing recognition card. Reuse the shared Sheet label prop to preserve the translated dialog accessible name and close-button label without rendering a visible title. Keep the Settings entry, roster heading, all 11 existing names, trophies, original four mascots, MOVO mark, theme and reduced-motion behavior unchanged. Reserve scoped 48px block-start content clearance for the existing absolute close control. No new dependencies, shared component changes, data, legal policy or entitlement changes.

Before commit: inspected shared Sheet implementation and app close-control CSS; exact parent reported seven successful Actions workflows including recognition visual acceptance and iOS. Open PRs #348, #349, #352, #355, #358, #359 and #360 inspected; only #358 is changed. Local full checkout unavailable (GitHub DNS failure). Added regression checks for absent top title, retained accessible label, card text, and non-overlap of close button and card in eight viewport/theme browser cases. Full exact-head tests, actual screenshots, native verification and independent Claude review are pending. Preserve public contributor-consent release hold and no merge or production changes.

Independent Claude review: verify scoped clearance at small and wide widths, RTL, dark mode, close/focus/back behavior and motion; inspect actual exact-head screenshots before approval. Do not redesign or alter unrelated code.

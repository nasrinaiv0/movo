# 2026-12-08 — Cashback screen layout and controls

Owner request: "fix the overall ux and layout of movo in cashbacks" (iPhone screenshot, dark mode, yellow accent).

## What was wrong
- `Icon` falls back to the spark glyph for unknown names. Cashback, the preset directory and Financial planning asked for `chevron-down` / `chevron-up`, which did not exist, so every disclosure control showed a sparkle.
- `.rewards-filter-chip.selected` coloured its text with `var(--background, #fff)`. MOVO defines `--bg`, not `--background`, so the selected chip was white on white in dark mode.
- Estimates sat at the bottom, below a long reference directory; rule rows opened only from a 32px button; fields used 11–14px text (iOS zooms on focus) and showed an accent outline on focus, against the CLAUDE.md input rule.

## Change
- `Icon.js`: adds `chevron-down` and `chevron-up` glyphs.
- `Cashback.js`: order is summary → Manual cashback → Estimated cashback → Estimated points → Earning rules (cashback and membership groups) → Philippine reward presets. Each rule row is one toggle (icon, name, chevron) with the Auto checkbox outside it. The preset success text now points to Earning rules.
- `RewardsPresetDirectory.js`: one rotating chevron, translated `{count} programs`, and readable type labels ("Offers · p. 1").
- `RewardsPresetDirectory.css`: fixed chip colours, 36px chips, 44px search and hit areas, 16px fields, an accent tint on focus instead of a ring, larger small type, a quiet Expand all, a rotating chevron and a short reveal (transform/opacity only, off with reduced motion).
- i18n: `zzzz-cashback-layout-20261208.js` adds "Earning rules" and "{count} programs" in 11 languages.

No cashback rule, estimate calculation, stored preference shape or preset data changed.

## Validation
- `src/screens/CashbackLayout.test.js`: the chevrons are not the spark fallback; the section order; presets follow rules; a whole-row toggle with Auto outside it.
- `RewardsPresetDirectory.test.js` still passes unchanged.
- Full suite, typecheck, strict build and the documentation gate are recorded in the PR.
- Screenshots (430×932, light and dark) were checked before and after.

## Data, security and rollback
- Data/security: none. Presentation and copy only; no storage key, preference shape, Supabase table, RLS, API or network call changed.
- Rollback: revert the squash commit. Saved rules and entries are unaffected either way.

## Remaining release gates
- CI on the PR head, including `build-ios`.
- The owner checks it on a real iPhone (yellow accent, dark mode, larger text). This has not been verified on a live device.

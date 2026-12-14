# 2026-12-14 — Plans comparison table, livelier plans sheet, smaller close buttons

## Requests (owner screenshots, 2026-12-14)

1. "For all circle button or exit make it smaller and remove this ring accent." The screenshot showed a 44px close circle on the plans sheet, outlined with a green accent ring.
2. "Make this a table presentation for free, gold, and platinum. Then add more life like a background." The screenshot showed one plan's feature list and a large empty area above the action.

## Changes

| Area | Before | Now |
| --- | --- | --- |
| Close / exit circles (`.sheet-close`, `.tx-close-compact`, `.account-qr-close`) | 44px circle, 15px icon | 32px circle, 13px icon. The 44px touch target is kept by an invisible ring (`::after`, inset −6px). |
| Accent ring | A sheet moved focus to its first control (usually Close) on open, and focus drew a 2px accent outline | `Sheet` now opens with focus on the dialog itself, so screen readers announce the sheet by name and no control is outlined. Tab and Shift+Tab from the dialog go to the first and last control, and focus stays trapped inside. Circular buttons no longer draw an accent outline; keyboard focus on Close shows as a slightly deeper fill. |
| Plans | One feature list per plan, visible only for the selected plan | One `<table>` with a row per feature and a column per plan (Free, Gold, Platinum), each column checked in its plan's colour. Dashes mark features a plan lacks, with "Included" / "Not included" announced to screen readers. The selected plan's column is tinted and follows the tiles. Rows come from `PLANS`, so the table cannot drift from the plan definitions. |
| Plans backdrop | Plain sheet | `PlanSky`: three soft light shapes in the selected plan's colours (green, gold, or iridescent for Platinum) and four still sparkles, fading out before the table. They drift slowly (transform only, 18–26 s), stop with reduced motion, and are dimmer in dark mode. Generated in code, with no images. |

## Tests

- `SheetFocus.test.js` (new): a sheet opens focused on itself, and Tab and Shift+Tab stay inside.
- `PlanOffer.test.js`: the table's headers and rows; Free/Gold/Platinum inclusion for a Free, a Gold and a Platinum feature; the highlighted column following the tile choice; the old feature lists removed; the backdrop present.

## Visual check

The built app was checked at 402×874 in light and dark (Gold selected, then Platinum scrolled to the end of the table): the table, tinted column, backdrop, 32px close button with no ring, and the price and fine print below.

## Rollback

Revert the commit. No data, storage, purchase or API change. Prices, the store flow and the free-month claim are unchanged.

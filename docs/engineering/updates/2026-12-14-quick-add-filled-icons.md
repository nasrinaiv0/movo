# 2026-12-14 — Solid Quick add icons

## Request

The owner asked for the new Quick add icons to be filled.

## Change

- `Icon.js` gains solid (`FILLED`) versions of the two glyphs added with the dock's Quick add sheet:
  - `chat`: two speech bubbles, the front one separated from the back one by a 1.4px gap;
  - `receiptAdd`: a receipt with cut-out lines and a solid plus badge, with the same gap.
  Both are original vector paths drawn on the 24-unit grid. The outline versions stay for any other caller.
- `QuickAddSheet` renders both icons with `filled`.
- `App.test.js` checks that both Quick add glyphs render solid, with no outline strokes.

## Validation

See the PR for results on the current head.

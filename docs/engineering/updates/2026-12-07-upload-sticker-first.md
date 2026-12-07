# 2026-12-07 — Upload yours comes first in Card Style

Owner request (with a screenshot of the Card Style sheet): put the **Upload yours** tile first.

- `src/components/CardStyleSheet.js`: the upload tile now comes before Classic, the finishes and the sticker collections, in every collection and search. Its behaviour is unchanged: Gold and Platinum upload directly, Free sees the plans offer.
- `src/components/CardStyleSheet.test.js` (new) checks that Upload comes first and Classic second.
- No styling, data or plan rules changed.

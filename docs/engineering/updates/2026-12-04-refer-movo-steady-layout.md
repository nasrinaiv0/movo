# 2026-12-04 — Refer MOVO opens with its final layout

## Purpose

Owner request, with a screen recording: "I want the buttons and UI shown already and only the value will load while fetching."

The Refer MOVO sheet opened with only the code card and the download QR codes. The points row (Points, Friends joined, Friends subscribed), **Redeem points** and the points rules then appeared once `/api/referrals/status` answered, pushing the QR codes down.

## Change (`src/components/ReferralSheet.js`, `src/App.css`)

- **Layout before the first answer.** For a signed-in person, the sheet is laid out as it will be with points on: points row, Redeem button, rules text, code and Copy/Share. Only the values are placeholders: static blocks the size of the number (`.referral-value-pending`, no shimmer, matching the other loading placeholders). The row has `aria-busy`.
- **Controls while loading.**
  - Redeem stays disabled until the numbers arrive.
  - If the code is not known yet, Copy/Share are disabled and the code is a placeholder. Before, the sheet showed "Your code appears when you are online."
- **Reopening the sheet.** The last status is kept in memory for this app session, per account id. Reopening the sheet shows those numbers at once and refreshes them in the background. Another account never sees them, and nothing is written to storage.
- **Unchanged:**
  - If the server says points are off, or the request fails, the placeholders go away and the existing "temporarily unavailable" message (with Try again on failure) shows, as before.
  - Signed-out view: unchanged.

Before/after screenshot of the scratch fixture (left: loading, right: loaded), at 390 px: `2026-12-04-refer-movo-steady-layout.png`. The Redeem button and the Download section are at the same position before and after (top 504/624 px both times).

## Tests

`src/components/ReferralSheet.test.js`: 21 tests, 4 new:
- The final layout is in place while the request is pending, then the values fill in.
- The code and its buttons wait in place.
- Cached numbers show on reopen, while a refresh is still made, and never for another account.
- A failed load still explains it.

Also run: the full Jest suite, `tsc --noEmit` and the strict build.

## Data and security

The cache is in memory only and keyed by the signed-in account id. Nothing is stored or sent. There are no API changes.

## Rollback

Revert the commit.

## Remaining release gates

The preview has not been checked on a device.

# 2026-12-15 — Gliding lens: no straight edge

## Change

- **Report.** The owner saw a vertical line cutting the chip lens beside Transfers.
- **Cause.** CSS applies the independent `scale` property around `transform-origin`, on top of the highlight's `translateX`. A pivot of `right center` therefore scaled the slide distance too, so the lens overshot the chosen chip. The chip row (`overflow: hidden`) then clipped it into a straight edge. The bottom bar's glide (#449) used the same pivot.
- **Fix.**
  - `glidePivot` (`src/lib/dockGlide.js`) sets the pivot in px at the destination's leading edge:
    - chips use the chosen chip's `offsetLeft` and `offsetWidth`;
    - the bottom bar uses `±index × width`.
  - The lens stays between its start and its destination.
  - The chip lens is also clipped to its pill shape (`clip-path: inset(0 round 999px)`).

## Data and security

- None. This is presentation only.

## Validation

- `dockGlide.test.js` checks that the pivoted stretch never passes the destination.
- Playwright check of the Transactions chip row, moving last → first and back:
  - the lens box stays within the row (18–364 px) at every sampled frame;
  - before the fix it reached 398 px.

## Rollback

- Revert the commit.

## Remaining gates

- Hosted CI.
- Production deploy after merge.

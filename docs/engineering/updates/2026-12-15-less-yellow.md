# 2026-12-15 — Bottom bar: less yellow in the refraction

## Change

- **Request.** The owner said "the yellow in refraction is too much … lessen the yellowing".
- **`src/App.css`** (final "drop catches colour" block):
  - The warm inset edge drops from .75 to .28 in light and from .6 to .22 in dark, in a softer gold.
  - The inner wash is neutral white (.3 light, .18 dark) instead of pale yellow.
  - The blue edge is unchanged.
- **`src/components/DockRefraction.js`.** Moving drops use `lensChannels(DROP_SPLIT, 0.25)` instead of 0.6. Less green follows red, so bent edges fringe faintly gold rather than yellow.

## Data and security

- None. This is presentation only.

## Validation

- Full suite: 326 suites, 2,283 tests.
- `tsc --noEmit` and the strict build pass.
- Playwright frames mid-glide, light and dark: the yellow edge is now a faint hint.

## Rollback

- Revert the commit.

## Remaining gates

- Hosted CI and review.
- Production deploy after merge.
- Android shows the change after its next build. The iPhone app keeps its native tab bar.

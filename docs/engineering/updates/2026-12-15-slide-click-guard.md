# 2026-12-15 — Fix: a bottom-bar tap right after the page opens is never ignored

## Purpose

- **Failure.** Hosted CI on PR #454 failed: `Automated verification`, run 49554618661, head dd0dfcf4. The failing test was `src/AppOfflineFirst.test.js` with "Quick add Chat not found". Main passes the same test.
- **Cause.** The hold-and-slide wiring ignores a tab's click within 400 ms of a released slide, so that one gesture never counts twice.
  - The last slide time started at 0, so a click in the first 400 ms after the page opened was treated as the end of a slide and swallowed.
  - That happens whenever `performance.now()` is still below 400, which a fast runner reaches.
  - Quick add then never opened.

## Change

- `src/lib/dockGlide.js`: new `clickEndsSlide(now, slidAt)` and `SLIDE_CLICK_MS`. It is true only after a recorded slide (finite `slidAt`) and within 400 ms after it.
- `src/App.js`:
  - `navSlidAtRef` starts at `null` (no slide yet);
  - `clickNav` uses `clickEndsSlide`.

## Tests

- **Reproduced.** With `performance.now()` pinned to 100, `src/AppOfflineFirst.test.js` failed 10 of 10 with the CI error. After the fix, the same pinned run passes 10 of 10.
- **New test.** `src/lib/dockHold.test.js` covers `clickEndsSlide`: no slide, within the window, after it, and a slide time in the future.
- Full Jest suite (328 suites, 2,292 tests), `tsc --noEmit` and the strict build pass.

## Data and security

- None: input handling only.

## Rollback

- Revert the commit.

## Remaining gates

- Hosted CI and review.
- Production deploy after merge.

# 2026-12-15 — Bottom bar: hold and slide the glass drop; no blue edge

## Change

- **Request.** The owner asked to "remove that bluish effect on the glass effect of nav bar, then add that glass effect when i hold it to hover to the next icon".
- **No blue.**
  - `src/App.css`: the drop's blue inset glow is removed; only the white sheen remains, faded by `--glide`.
  - `src/components/DockRefraction.js`: `LensFilter` takes `clear`, and `PillRefraction` uses unsplit channels, so the bar's drop bends the icons without colour fringes. The header capsule and the chips keep their Clarity dispersion.
- **Hold and slide** (`src/lib/dockGlide.js`):
  - `holdDockPill` lifts the drop at the touch point. It uses the `is-held` swell (1.3 × 1.45, `--glide` 1) and records each tab's centre.
  - `trackDockPill` moves it under the finger with `translate`, kept between the first and last tab, and returns the tab under the finger (`dockIndexAt`).
  - `releaseDockPill` re-anchors on the destination with no visible jump: `--idx`, pivot and offset change in one frame with transitions off. It then deflates and glides the rest of the way (`is-settling`, 440 ms on the glide curve), and clears its state after `LIFT_MS`.
  - `glideHighlight` cancels any hold or settle in progress.
- **Bar wiring** (`src/App.js`):
  - Each tab captures the pointer on press.
  - `slideNav` marks the icon under the finger.
  - `releaseNav` opens that tab after a slide of more than 6 px. Released over the Plus, it opens Quick add and the drop returns.
  - A plain tap still opens the tab through its click. Clicks within 400 ms of a slide are ignored.
  - `pointercancel` puts the bar back in step.
- **CSS details.**
  - `touch-action: none` on the bar's tabs, plus no long-press callout or text selection.
  - While a drop is held, the pressed tab's hover pill and hover colour are hidden.
- **Unchanged.** Reduced motion and the iPhone app (`glideAllowed`) keep the plain tap. Motion is transform, opacity and `--glide` only, ease-out, with no overshoot.

## Data and security

- None. This is presentation and navigation input only.

## Validation

- Full suite: 327 suites, 2,288 tests, including the new `src/lib/dockHold.test.js`.
- `tsc --noEmit` and the strict build pass.
- Playwright (built app, light and dark):
  - Hold: the drop lifts to 102×67 px.
  - Slide: the drop follows the finger, and the icon under it turns active.
  - Release over Transactions: Transactions opens, and the drop settles to 78×46 px with its classes cleared.
  - A plain tap on Wallet works.
  - Sliding to the Plus opens Quick add, and the drop returns to Wallet.
  - No blue edge appears.

## Rollback

- Revert the commit.

## Remaining gates

- Hosted CI and review.
- Production deploy after merge.
- Android shows the change after its next build. The iPhone app keeps its native tab bar.
- Real-finger feel on a phone has not been checked.

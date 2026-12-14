# 2026-12-14 — Seasonal scenery: rendering cost

## What happened

The first CI run of the seasonal scenery PR (#437, head a02faa95) failed `build-ios (iPhone)`. `main`, #434 and #435
pass that job. The first-run loop in `testGuestPlanningAndDeepLinkEntitlementGate` used up its 180 s budget behind
the plans sheet, and each accessibility query took 3–10 s.

## Cause

A visible background adds `.has-scenery`, and with it every card and chip gets a real backdrop blur. "Smoothness on
every phone" (2026-11-17) turns that blur off when nothing shows through, because each blurred card is its own GPU
layer, about 10–15 per screen. Before this PR only people who picked a background paid that cost. The seasonal scene
is the new default, so everyone would pay it, and the CI simulator renders it in software.

## Change

- While the automatic seasonal scene is painted, the root gets `.scenery-seasonal`, and cards and chips skip the blur.
  - In light and dark, with and without the blur, the screenshots are practically identical. The scene is soft and
    sits behind a page-coloured veil, so the blur shows nothing.
  - A background picked by hand keeps its real glass, as do the dock, the scrolled header and sheets.
- The seasonal scene waits until first-run setup is done (`setupDone`). Until then the dashboard is covered, so the
  scene would only add work behind the welcome, plans and agreement sheets.
- An `App.test.js` setup-gate test checks both: no `.scenery` before acceptance, then `.scenery` and
  `.scenery-seasonal` after.

## Validation

See the PR for results on the current head, including the iOS jobs.

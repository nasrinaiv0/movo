# Frosted header while scrolling (2026-12-14)

## Owner request
"Remove this cheap line here instead, all content passing through will be blur frosted." The screenshot showed the
pinned Home header over the winter scenery, with a pale band under it once the page was scrolled.

## Cause
Every scrolled page header drew a 24px `::after` strip that faded from the page colour (`var(--bg)`) to clear. Over a
plain background it blended in; over a scenery picture it read as a pale band.

## Change (`src/App.css`, appended block "Frosted header while scrolling")
- The strip is removed on every page (including the shorter legal-page version).
- A scrolled header is frosted glass on every page: `blur(20px) saturate(160%)` behind a 74% tint of the page colour, or
  52% over scenery, so the scenery still shows through. No border, line or shadow below it.
- The frost thins out over the header's last 14px (`mask-image`), so it never ends on a hard edge.
- Home's picture header (`home-hero`) keeps its own background; nothing changes before the page scrolls.

## Validation
- Playwright on the strict build, 402×874: Home with the grey winter scenery scrolled 260px, light and dark. The pale
  band is gone. At 1× scale, the Financial planning heading and cards scrolled under the header are frosted out.
- Sandbox limitation: this headless Chromium skipped the app's header blur at 2× (a minimal 2× page did blur), so the
  frost on iPhone (3×, WebKit) still needs checking on the preview or a device.
- Tests, typecheck, strict build and the documentation gate: see the PR.

## Performance
One blurred layer (the pinned header), and only while scrolled. Card blur stays off as before.

# Holiday 2.5D decorations and owner-controlled snow

Date 2026-12-07. Owner request: livelier, 2.5D holiday vectors and snow on Home and other pages, switchable in the owner console.

`src/lib/seasonalThemes.js` gains `seasonScene(id)`: the same original vector picture, with each shape tagged `far`, `mid` or `near` and hanging ornaments/lanterns tagged with their swing point. `seasonShapes(id)` is now derived from it and returns exactly the previous flat list, so the launch-screen snapshot and `public/splash.js` allowlist are unchanged. `src/components/SeasonalDecor.js` renders the scene with shade and gloss radial gradients on large round shapes, slow opposite drift for far and mid layers, a few degrees of swing for hanging groups and twinkling sparkles (`SeasonalDecor.css`). The launch screen and owner thumbnails pass `flat`.

`src/components/SnowLayer.js` draws 37 seeded flakes in three depths (size, opacity and speed by depth), each falling and swaying independently with transform-only CSS animation. It sits behind page content: `.app-shell.has-snow` uses `isolation: isolate` so the layer's `z-index: -1` paints above the shell background and below its content. Light themes use a cool grey-blue flake. Motion pauses while the page is hidden (`src/lib/useDocumentVisible.js`); with reduced motion snow is not drawn and decorations stay still.

`seasonal_theme.snow` is an optional boolean validated in `src/lib/appConfigRules.js` (shared by the owner API), set from a new checkbox in `/owner` → App Experience, and applied by `snowEnabled()` together with the person's holiday-theme switch. No schema, RLS or API route change: the value lives in the existing public `seasonal_theme` row.

Tests: `seasonalThemes.test.js`, `appConfigRules.test.js`, `SeasonalDecor.test.js`, `SnowLayer.test.js`; full Jest, typecheck and strict build; Playwright at 390px in light and dark (37 flakes, two swinging ornaments, no horizontal overflow). Rollback: revert the commit; saved `snow` values are ignored by older clients.

## Follow-up

The owner snow checkbox uses its own `occ-snow-toggle` class (same 44px styling) so the Christmas bonnet visual acceptance check still finds exactly one bonnet switch.

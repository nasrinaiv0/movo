# 2026-12-14 — Seasonal scenery

## Request

The owner asked for the grey snow scenery to be the default background in winter, and for the background to change
with the seasons automatically. People can turn this on and off in Settings. It must work on the web, iOS and Android.

## What changed

- `src/lib/seasonalScenery.js` works out the season for a date and the person's country.
  - Seasons are meteorological (whole months).
  - Countries mostly south of the equator get the opposite season. All other countries follow the northern calendar,
    including the tropics, so December is winter in the Philippines.
- In winter the background is the existing grey snow scene (`assets/snow-gray.webp`).
- Spring, summer and autumn are new original scenes drawn in code. Each is a deterministic SVG data URL: misty ranges,
  a treeline that mixes conifers and seasonal broadleaf trees, a meadow and two framing pines, in the same composition
  as the winter scene. They have no external references, no images and no scripts. A test checks this.
- `effectiveScenery(prefs)` decides what the scenery layer in `App.js` paints. The background uses the same veil and
  visibility slider as before. The drawn scenes fade into the page like the grey snow (`.season-scenery`).
- New preference `seasonalScenery`. Like `fallingSnow`, it is left out of `DEFAULTS`, and while unset it is derived:
  - on for people with no background (this includes everyone new);
  - off for people who had already picked a background, so their choice is kept.
  Picking a background by hand sets it to off (`appearancePatch`). The new switch turns it back on. The key is synced
  and restored like the other appearance settings (`backupPreferences.js`).
- Settings → Appearance → Background has:
  - a new **Seasonal scenery** switch;
  - a quiet preview of the four seasons with the current one marked **Now**.
  While the seasons are on, the hand-picked tiles show as unselected. The three drawn scenes also appear in **All**,
  so they can be picked by hand.
- Falling snow: only a winter scene picked by hand still turns falling snow on by default. The automatic winter scene
  leaves snow to its own switch and to the owner's App Experience setting, so the default adds no motion for anyone.
- The scenery is part of the web layer, so the same code runs on the web, in the iOS app and in the Android app.

## Validation

See the PR for results on the current head: tests, typecheck, strict build and the documentation gate.

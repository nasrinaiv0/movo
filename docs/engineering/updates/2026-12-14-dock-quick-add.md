# 2026-12-14 — Dock: Quick add Plus, and the iPhone dock's selection

## Requests (owner, 2026-12-13/14)

1. Screenshot of the iPhone dock: "fix this nav bar in ios". The selection highlight was a pointed lens, and the NasrinAI sphere showed as bare black dots.
2. Reference for the active tab: "it should be like this or better". It shows a neutral glass capsule with a bright rim, a filled accent icon, and a red badge with a white ring.
3. "Make this sphere into plus icon for log transactions faster." Tapping it lets the person choose Chat (NasrinAI, shown with a two-bubble chat icon) or Log transaction (a receipt with a small Plus). This applies to the web, iOS and Android.

## Changes

| Area | Before | Now |
| --- | --- | --- |
| Dock centre (web, Android, iOS) | NasrinAI sphere opening the chat screen | An accent orb with a Plus (`aria-label` "Quick add", `aria-haspopup="dialog"`). It opens `QuickAddSheet` with two tiles: **Log transaction** (opens the transaction sheet, expense) first, and **Chat** ("Ask NasrinAI", opens NasrinAI). |
| New icons (`Icon.js`) | — | `chat` (two overlapping bubbles) and `receiptAdd` (receipt with a Plus), both drawn in the existing stroke style. |
| iOS selection shape (`GlassChrome.swift`) | Fixed 25pt continuous radius on a 42pt-tall view: a pointed lens | Radius set to half the shorter side on every placement (circular curve). A 4pt inset on every side gives an even 10pt gap to the dock, so the 21pt capsule is concentric with the dock's 31pt corners. |
| iOS selection look | Accent tint at 16% | A neutral lens: grey fill (light: 45% grey at 13%; dark: white at 14%), a 1pt bright rim and a faint shadow in light mode. The accent stays on the icon. |
| iOS active icon | Outline glyph tinted accent | The filled glyph from the web dock (`svg.nav-glyph-on`), sent as `iconActive` and tinted accent. |
| iOS badge | 8pt red dot | 10pt red dot with a 2pt ring in the system background colour. |
| iOS centre icon | Mark rendered with `currentColor` → black | `iconMarkup` draws the orb (40-unit accent circle) with the Plus in on-accent at 27 units, keeping its stroke paint. It is rendered at 120px (40pt at 3x). |

The iPad/desktop side rail keeps its labelled NasrinAI item; the request was about the phone dock's centre sphere.

## Tests

- `App.test.js`: the centre Plus is labelled "Quick add", lists Log transaction then Chat, and Log transaction opens the transaction sheet. The shared `nav(…, 'NasrinAI')` helper now goes through Quick add → Chat in both `App.test.js` and `AppOfflineFirst.test.js`, so every NasrinAI test exercises the new route.
- `nativeChrome.test.js`: orb markup (size, fill, ink, mark placement, per-dot opacity, no `currentColor`) and the unchanged 72px black template for other tabs.
- The Swift changes are checked by the MOVO iOS build workflow.

## Not verified here

On-device appearance: this container cannot build Swift. The small grey dot above the dock in the first screenshot does not come from the native dock, which has no element there.

## Rollback

Revert the commit. No data, storage or API change.

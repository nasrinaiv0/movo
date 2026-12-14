# 2026-12-13 — HD clarity audit

Owner request: audit the frontend UI and make MOVO content "super HD clear".

## Summary

Most of MOVO was already sharp at iPhone 3x density. Text, icons, charts, card faces and Aries are vector (DOM/SVG), and the card wallpapers are stored at 3x. This change fixes the three soft spots that code can fix:

1. **Welcome cards (visible).** The 3D cards on the welcome screen rendered at most 2x and 640 device px, about 2.5x at their 258 px maximum width. They now follow the screen density up to 3x and 800 device px. Measured: a 258×194 box now has a 774×581 buffer (3.00x).
2. **Portrait card-type label (iPhone WebKit).** The label in the centre of portrait cards was centred with `translate(-50%, -50%)`. That can put text on a fractional device pixel, which iPhone WebKit renders soft. It is now centred with `inset: 0; margin: auto`. Measured in Chromium: the label centre equals the card centre and its transform is `none`. The softness itself is WebKit-specific and could not be reproduced in Chromium.
3. **Logos fetched by name at 16, 32, 48 or 64 px.** `BrandLogo` passed the on-screen size as the favicon fetch size, so these requested `sz=16`…`sz=64`. They now always request `sz=128`. Card-network fallback logos also move from 64 px to 128 px. Most logos were unaffected: other display sizes and institution URLs already requested 128 px.

## Method

Production build (`CI=true npx react-scripts build`) served locally and opened in Chromium at 430×932 with `deviceScaleFactor: 3`, in light and dark themes, with synthetic accounts and transactions only.

Screens checked: first-run welcome, Home, Wallet, Transactions, Menu, Subscriptions, Cashback, and Settings (opened from the gear).

On each screen a script checked:
- every visible `<img>`'s natural size against its on-screen size × 3;
- every `<canvas>` backing store against its CSS size × 3;
- `blur()` filters above text;
- text whose ancestors keep a scale/rotate transform, a fractional translate at 3x, or `will-change: transform` at rest.

The 3x screenshots were also reviewed by eye, and the assets in `public/` were measured.

## Findings

| Area | Result |
| --- | --- |
| Text, icons, card faces, charts, Aries | Vector. Sharp at any density. No blur filter above text. No text on a transformed layer at rest. (Aries's closed speech bubble is scaled but invisible; it opens with `transform: none`.) |
| Card wallpapers (`public/wallpapers/img`) | 629 full images at 1284×810, which is 3x of the 428 px card. |
| Card Style picker thumbnails (`*-t.webp`) | 428 px wide, about 2.2x in the roughly 193 px picker tiles. **Left as is:** loading full images there would raise the picker's download from 7.6 MB to about 40 MB. |
| Live wallpapers | 856×540 video, about 2.35x on a card. Needs higher-resolution source video. |
| Uploaded card art / scenery photos | 1712×1080 / up to 1440 px. Sufficient. |
| Welcome 3D cards (`jadeScene`) | **Fixed** (see summary). |
| Portrait card-type label | **Fixed** (see summary). |
| `BrandLogo` name-derived and card-network favicons | **Fixed** (see summary). |
| 83 bundled bank logos at 15–91 px (`public/brands/offline`), e.g. BDO at 48 px; Netflix (Google serves 64 px) | **Not fixable in code.** Fetching each domain from Google at `sz=128` returned the same or smaller images: these are the largest icons the brands publish there. Sharper logos need official artwork cleared under `assetRights.js`. |
| Guide video `movo-guide-v3.mp4` | 828×1768 H.264 at about 0.64 Mbit/s: 2.5x of its 332 px maximum width, but the low bitrate softens UI text. Needs a re-export from the source edit at a higher bitrate. Re-encoding the shipped file cannot add detail. |
| Ambient weather canvas (`mascotWeather`) | Left at 2x on purpose. It redraws full-screen at 30 fps, and its soft particles gain nothing visible from 3x on budget phones. |
| Dock refraction map | Already follows density up to 4x. |

## Changes

- `src/lib/jadeScene.js`: `jadeRenderWidth()` caps the drawing buffer at 3x and 800 px (was 2x and 640 px).
- `src/App.css` (appended "HD clarity" block): portrait `.ccx-type` is centred with `inset`/auto margins, `transform: none`.
- `src/components/BrandLogo.js`: the name-derived favicon is always requested at 128 px. `size` still sets only the displayed width and height.
- `src/lib/institutions.js`, `src/components/AccountBrandMark.js`: `cardNetworkLogoUrl` defaults to, and is called with, 128 px.
- Tests:
  - `BrandLogo.test.js`: fails on the old code, which requested `sz=16` and `sz=64`;
  - `institutions.test.js`;
  - new `jadeScene.test.js`.

## Validation

320 suites / 2,214 Jest tests, `npx tsc --noEmit`, the strict `CI=true` build and the documentation gate passed locally on the first commit. They were re-run after the CSS and doc changes (see the PR).

## Data, security and compatibility

No financial data, schema, RLS, grants, API or preference changes. Logo hosts and the curated domain lists are unchanged: Google S2 is used for curated entries only, never for a domain derived from user text. The installed iOS / App Store build still obeys `thirdPartyArtworkAllowed()`. The welcome scene's buffer grows from at most 640×480 to 800×600, only while the welcome screen is open.

## Rollback

Revert the commit. There are no stored formats or migrations.

## Remaining (owner)

Sharper bank icons, Live wallpapers and guide video need new source artwork or a new video export, as listed above.

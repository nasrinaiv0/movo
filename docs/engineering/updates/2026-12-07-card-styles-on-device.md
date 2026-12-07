# 2026-12-07 — Chosen card styles are kept on the device

Owner request: once a person selects a card style, keep it in local app storage so it does not load again.

## What changed

- `src/lib/cardStyleCache.js` (new) is an IndexedDB store (`movo-card-styles-v1`) of style files, with object URLs kept in memory.
  - A small index in `localStorage` (`movo.cardStyleFiles.v1`) lets the first paint wait for the kept copy instead of fetching the network copy and swapping it.
  - Only same-origin `/wallpapers/(img|live)/*.webp|mp4` files and `storage:*.webp` premium sticker ids can be kept.
  - Each download is checked: at most 4 MB, WebP `RIFF…WEBP` or MP4 `ftyp` signature, credentials omitted.
  - Calls are queued, so quick style changes never race.
  - Unused files are removed oldest first, and only once more than 60 are kept. A preference that is still loading (sign-in, another device) therefore never wipes what is kept.
- `src/lib/cardStyleDownloads.js` (new) maps style ids to files:
  - picture styles: picture and thumbnail;
  - Live styles: the video as well;
  - premium stickers: fetched with a 5-minute signed URL (`signedPremiumStickerUrl`), only with the premium-stickers feature.
  - Drawn styles, finishes and uploads need nothing.
- `App.js` runs `keepChosenCardStyles(prefs.cardStyles)` whenever the chosen styles change, including when they sync from another device.
- `CardArt.js`:
  - `StickerArt` shows the kept picture, poster and Live video when present.
  - Premium stickers use the kept copy first. They fall back to the signed URL only when nothing is kept or the store cannot be read.
- `premiumStickers.js`: `resolvePremiumStickerUrl` checks the kept copy first. The existing 24-item display cache is unchanged.

## Not changed

- App Store builds still draw generated artwork (`assetRights.js`), so nothing is downloaded there.
- Uploaded stickers remain in their owner snapshot.
- No financial data, preferences schema, CSP or server behaviour changed. The CSP already allows `blob:` for images and media and `connect-src` to Supabase.

## Validation

- New `src/lib/cardStyleCache.test.js` uses `fake-indexeddb` and covers:
  - file mapping, including premium stickers only with the feature;
  - key allowlist;
  - download once, then read back next session with no network call;
  - wrong file type rejected;
  - offline fallback;
  - premium signed-URL download.
- Full Jest suite, `tsc --noEmit` and the strict CI build were run on this branch.

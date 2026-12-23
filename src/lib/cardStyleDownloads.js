import { findSticker } from './stickers';
import { isStorageStickerId, storageStickerPath, signedPremiumStickerUrl } from './premiumStickers';
import { isStyleFileKey, keepCardStyleFiles } from './cardStyleCache';
import { isNativeApp } from './platform';

/*
 * Which files a chosen card style needs on the device (owner, 2026-12-07): a picture style keeps its picture and
 * thumbnail, a Live style also its video, and a premium sticker its picture (fetched with a short-lived signed URL).
 * Drawn styles, finishes and uploads need nothing: they are generated in code or already stored on the device.
 */
export function cardStyleFiles(styleIds = [], { premium = false } = {}) {
  const files = new Map();
  for (const id of new Set(styleIds.filter(Boolean))) {
    if (isStorageStickerId(id)) {
      if (premium && isStyleFileKey(id)) files.set(id, { key: id, resolve: () => signedPremiumStickerUrl(storageStickerPath(id)) });
      continue;
    }
    const theme = findSticker(id, []);
    if (!theme?.wallpaper) continue;
    // MOVO's own art ships inside the phone apps, so a second copy would only use up space.
    if (theme.original && (isNativeApp() || (theme.premium && !premium))) continue;
    for (const url of [theme.src, theme.thumb, theme.video]) if (isStyleFileKey(url)) files.set(url, { key: url, url });
  }
  return [...files.values()];
}

/** Downloads the files of every style in use. */
export function keepChosenCardStyles(cardStyles = {}, options) {
  return keepCardStyleFiles(cardStyleFiles(Object.values(cardStyles || {}), options));
}

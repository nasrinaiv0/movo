/*
 * Updates people should hear about: a message the owner writes in the owner console, and an app icon this phone does
 * not show yet (owner, 2026-12-23). Each one opens once in the middle of the screen (components/UpdateSheet.js), stays
 * in Notifications while it applies, and goes out as a device alert when the person allows those. Never a card on Home.
 */
const SEEN = 'movo.updateNotices.seenAt.v1';
const KEEP = 12;

/** When this device first heard of an update. Kept on the device, so one update is new once and never again. */
export function firstSeenAt(id, now = new Date(), storage = globalThis.localStorage) {
  let seen = {};
  try { seen = JSON.parse(storage.getItem(SEEN) || '{}') || {}; } catch { /* unreadable: start again */ }
  if (Number.isFinite(Date.parse(seen[id]))) return seen[id];
  const at = now.toISOString();
  const kept = Object.entries({ ...seen, [id]: at }).slice(-KEEP);
  try { storage.setItem(SEEN, JSON.stringify(Object.fromEntries(kept))); } catch { /* private mode: new again next time */ }
  return at;
}

/** Aries' pose beside the owner's message, by the style the owner picked. */
export const ANNOUNCEMENT_POSE = { info: 'waving', celebrate: 'celebrate', notice: 'reminder' };
const TONES = { info: ['spark', 'green'], celebrate: ['gift', 'orange'], notice: ['info', 'blue'] };

/** Notices for the feed. `plain` says the text holds no amounts, so hiding balances leaves it readable. */
export function updateNotices({ announcement = null, appIcon = '' }, now, storage) {
  const notices = [];
  if (announcement) {
    const id = `announcement-${announcement.version}`;
    const [icon, tone] = TONES[announcement.tone] || TONES.info;
    notices.push({ id, kind: 'System', cat: 'catAi', plain: true, icon, tone, at: firstSeenAt(id, now, storage),
      title: announcement.title || 'Announcement', body: announcement.body });
  }
  if (appIcon) {
    const id = `app-icon-${appIcon}`;
    notices.push({ id, kind: 'System', cat: 'catAi', plain: true, icon: 'spark', tone: 'green', action: 'appIcon',
      at: firstSeenAt(id, now, storage), title: 'New app icon', body: 'Show it on your home screen?' });
  }
  return notices;
}

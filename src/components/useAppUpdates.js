import { useCallback, useEffect, useMemo, useState } from 'react';
import { ANNOUNCEMENT_DISMISSED, activeAnnouncement } from '../lib/appConfig';
import { appIconById, nativeIconName } from '../lib/appIcons';
import { getNativeAppIconState, setNativeAppIcon } from '../lib/native';
import { isNativeApp } from '../lib/platform';
import { updateNotices } from '../lib/updateNotices';

const ICON_DISMISSED = 'movo.appIconOffer.dismissed.v1';
const read = key => { try { return localStorage.getItem(key) || ''; } catch { return ''; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private mode: asked again next time */ } };

/*
 * The owner can turn the fireworks behind the app icon on or off at any time (owner, 2026-12-23). An app may not change
 * its own home screen icon silently, so a phone that still shows the other look is asked. A look the person turned down
 * is not offered by itself again; it stays in Notifications for as long as the phone shows the other one.
 */
export function useAppIconOffer({ appIcon, fireworks = true, check }) {
  const icon = appIconById(appIcon);
  const wanted = nativeIconName(icon, fireworks);
  const other = nativeIconName(icon, !fireworks);
  const [installed, setInstalled] = useState('');
  const [dismissed, setDismissed] = useState(() => read(ICON_DISMISSED));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!isNativeApp()) return undefined;
    let alive = true;
    // Read again on every screen: the icon can also be changed in Settings.
    getNativeAppIconState().then(state => { if (alive) setInstalled(state?.supported === true ? state.name || '' : ''); });
    return () => { alive = false; };
  }, [wanted, check]);
  useEffect(() => { setFailed(false); }, [wanted]);
  // The default and AppIcon-Plain identifiers now ship identical glass artwork.
  // Keep the installed identifier and avoid prompting to switch between them.
  const available = icon.id !== 'default' && installed === other;
  const change = async () => {
    setBusy(true);
    const changed = await setNativeAppIcon(wanted);
    setBusy(false);
    setFailed(!changed);
    if (changed) setInstalled(wanted);
    return changed;
  };
  const keep = () => { write(ICON_DISMISSED, wanted); setDismissed(wanted); setFailed(false); };
  return { icon, fireworks, wanted, available, offered: available && dismissed !== wanted, busy, failed, change, keep };
}

/** Everything App.js needs: the notices for the feed, and what UpdateSheet shows. One update at a time. */
export function useAppUpdates({ appConfig, todayKey, appIcon, fireworks, check }) {
  const [dismissed, setDismissed] = useState(() => read(ANNOUNCEMENT_DISMISSED));
  const [asked, setAsked] = useState(false);
  const live = useMemo(() => activeAnnouncement(appConfig, todayKey), [appConfig, todayKey]);
  const offer = useAppIconOffer({ appIcon, fireworks, check });
  const iconNotice = offer.available ? offer.wanted : '';
  const notices = useMemo(() => updateNotices({ announcement: live, appIcon: iconNotice }), [live, iconNotice]);
  const closeAnnouncement = useCallback(version => { write(ANNOUNCEMENT_DISMISSED, version); setDismissed(version); }, []);
  const openIcon = useCallback(() => setAsked(true), []);
  const closeIcon = useCallback(() => setAsked(false), []);
  const iconAsked = asked && offer.available;
  const announcement = live && live.version !== dismissed ? live : null;
  const kind = iconAsked ? 'icon' : announcement ? 'announcement' : offer.offered ? 'icon' : '';
  return { notices, kind, iconAsked, announcement, offer, closeAnnouncement, openIcon, closeIcon };
}

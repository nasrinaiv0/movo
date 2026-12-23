import React, { useEffect, useState } from 'react';
import Icon from './Icon';
import { AppIconPreview } from './AppIconPicker';
import { appIconById, nativeIconName } from '../lib/appIcons';
import { getNativeAppIconState, setNativeAppIcon } from '../lib/native';
import { isNativeApp } from '../lib/platform';
import { t as tr } from '../lib/i18n';

const DISMISSED = 'movo.appIconOffer.dismissed.v1';
const dismissedLook = () => { try { return localStorage.getItem(DISMISSED); } catch { return null; } };

/*
 * The owner can turn the fireworks behind the app icon on or off at any time (owner, 2026-12-23). An app may not
 * change its own home screen icon silently, so a phone that still shows the other look gets this card on Home. Closing
 * the card keeps the icon, and it returns only when the owner changes the look again.
 */
export default function AppIconOffer({ appIcon, fireworks = true }) {
  const icon = appIconById(appIcon);
  const wanted = nativeIconName(icon, fireworks);
  const other = nativeIconName(icon, !fireworks);
  const [offered, setOffered] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    setOffered(false);
    setFailed(false);
    if (!isNativeApp()) return undefined;
    getNativeAppIconState().then(state => {
      if (alive) setOffered(state?.supported === true && state.name === other && dismissedLook() !== wanted);
    });
    return () => { alive = false; };
  }, [wanted, other]);
  if (!offered) return null;
  const change = async () => {
    setBusy(true);
    const changed = await setNativeAppIcon(wanted);
    setBusy(false);
    setFailed(!changed);
    if (changed) setOffered(false);
  };
  const keep = () => {
    try { localStorage.setItem(DISMISSED, wanted); } catch { /* private mode: asked again next time */ }
    setOffered(false);
  };
  return <section className="card home-announcement app-icon-offer" aria-label={tr('New app icon')}>
    <AppIconPreview icon={icon} size={44} fireworks={fireworks} />
    <div className="home-announcement-text">
      <strong>{tr('New app icon')}</strong>
      <p role="status">{failed ? tr('This device could not change the app icon.') : tr('Show it on your home screen?')}</p>
      <button type="button" className="app-icon-offer-use" disabled={busy} onClick={change}>{tr('Use new icon')}</button>
    </div>
    <button type="button" className="home-announcement-close" aria-label={tr('Not now')} onClick={keep}><Icon name="close" size={18} /></button>
  </section>;
}

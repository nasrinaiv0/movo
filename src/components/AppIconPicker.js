import React, { useRef, useState } from 'react';
import Icon from './Icon';
import { MovoMark } from './MovoLogo';
import { APP_ICONS, appIconById, appIconLockReason, appIconsAvailable } from '../lib/appIcons';
import { setNativeAppIcon } from '../lib/native';
import { isNativeApp } from '../lib/platform';
import { t as tr } from '../lib/i18n';

/** The MOVO mark in an icon's colours on its tile, as it appears on the home screen. */
export function AppIconPreview({ icon, size = 60 }) {
  return <span className={`app-icon-preview icon-${icon.id}`} style={{ '--app-icon': `${size}px`, background: icon.bg }} aria-hidden="true">
    {icon.id === 'default' && process.env.REACT_APP_MOVO_SEASONAL_BRANDING === 'true'
      ? <img src={process.env.PUBLIC_URL + '/icon-192.png'} alt="" style={{width:'100%',height:'100%',objectFit:'contain',borderRadius:'inherit'}} />
      : <MovoMark size={Math.round(size * 0.62)} tone={icon.tone} depth />}
  </span>;
}

/*
 * Home-screen icon from MOVO badges: a subscriber uses any badge they have unlocked as the app icon (Gold: Bronze,
 * Silver and Gold right away; Platinum: Platinum too; a longer streak can unlock a higher badge). The native app switches
 * its launcher icon; the browser only saves the preference.
 */
export default function AppIconPicker({ c }) {
  const { prefs, setPref } = c;
  const plan = c.subscriptionPlan || c.plan;
  const [message, setMessage] = useState('');
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const current = appIconById(prefs.appIcon).id;
  const native = isNativeApp();
  const choose = async icon => {
    if (pending.current) return;
    const lock = appIconLockReason(icon, prefs.streak, plan);
    if (lock?.kind === 'plan') { c.openPlans?.(); return; }
    if (lock) { setMessage(tr('Keep a {n}-day streak to unlock this icon.', { n: lock.days })); return; }
    if (!isNativeApp()) { setPref('appIcon', icon.id); setMessage(tr('Saved')); return; }
    pending.current = true;
    setBusy(true);
    setMessage('');
    try {
      const changed = await setNativeAppIcon(icon.native);
      if (changed) setPref('appIcon', icon.id);
      else setMessage(tr('This device could not change the app icon.'));
    } catch {
      setMessage(tr('This device could not change the app icon.'));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  return <section className="card pad app-icon-picker" aria-label={tr('App icon')}>
    <div className="app-icon-grid" role="radiogroup" aria-label={tr('App icon')} aria-busy={busy}>
      {APP_ICONS.map(icon => {
        const lock = appIconLockReason(icon, prefs.streak, plan);
        return <button type="button" role="radio" aria-checked={current === icon.id} disabled={busy} key={icon.id}
          className={`app-icon-option${current === icon.id ? ' selected' : ''}${lock ? ' locked' : ''}`} onClick={() => choose(icon)}>
          <span className="app-icon-frame"><AppIconPreview icon={icon} />{lock && <span className="app-icon-lock"><Icon name="lock" size={12} strokeWidth={2.4} /></span>}</span>
          <strong>{tr(icon.name)}</strong>
          <small>{current === icon.id ? tr(native ? 'In use' : 'Saved') : !lock ? tr('Unlocked') : lock.kind === 'plan' ? tr('Gold or Platinum') : tr('{n}-day streak', { n: lock.days })}</small>
        </button>;
      })}
    </div>
    <p className="form-note">{appIconsAvailable(plan)
      ? tr('Badges you unlock become app icons. Gold unlocks up to Gold right away; Platinum unlocks Platinum.')
      : tr('Subscribe to Gold or Platinum to use your badges as the app icon, unlocked right after payment.')}</p>
    {!native && <p className="form-note">{tr('Browser: saves your preference only. Use the native MOVO app to change the home screen icon.')}</p>}
    {native && <p className="form-note">{tr('Your launcher may take time to refresh. If needed, reopen MOVO and select the icon again.')}</p>}
    {message && <p className="form-note" role="status">{message}</p>}
  </section>;
}

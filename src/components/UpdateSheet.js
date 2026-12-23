import React, { useEffect, useState } from 'react';
import AriesMascot from './AriesMascot';
import { AppIconPreview } from './AppIconPicker';
import { Sheet } from './ui';
import { t as tr } from '../lib/i18n';
import { ANNOUNCEMENT_POSE } from '../lib/updateNotices';

// Home settles first, and a bill reminder that is still loading gets to open before an update does.
const SETTLE_MS = 900;

function Update({ art, title, children, action, busy = false, onAction, onLater, onClose }) {
  return <Sheet title="" label={title} onClose={onClose} center hideClose className="update-sheet">
    <div className="update-sheet-art" aria-hidden="true">{art}</div>
    <h2 className="update-sheet-title" dir="auto">{title}</h2>
    {children}
    <div className="update-sheet-actions">
      <button type="button" className="primary-button" disabled={busy} onClick={onAction}>{action}</button>
      {onLater && <button type="button" className="link-button update-sheet-later" onClick={onLater}>{tr('Not now')}</button>}
    </div>
  </Sheet>;
}

/*
 * An update in the middle of the screen (owner, 2026-12-23: never adjust the header for updates). `clear` is false
 * while anything else is open or still to be answered; the sheet then steps aside without counting as seen.
 */
export default function UpdateSheet({ updates, clear, onHome }) {
  const { kind, iconAsked, announcement, offer, closeAnnouncement, closeIcon } = updates;
  const allowed = Boolean(clear && kind && (onHome || iconAsked));
  const shown = kind === 'announcement' ? `message-${announcement.version}` : kind && `icon-${offer.wanted}`;
  const [settled, setSettled] = useState('');
  useEffect(() => {
    if (!allowed) { setSettled(''); return undefined; }
    const timer = setTimeout(() => setSettled(shown), iconAsked ? 0 : SETTLE_MS);
    return () => clearTimeout(timer);
  }, [allowed, shown, iconAsked]);
  if (!allowed || settled !== shown) return null;
  if (kind === 'announcement') {
    const close = () => closeAnnouncement(announcement.version);
    return <Update key={shown} art={<AriesMascot state={ANNOUNCEMENT_POSE[announcement.tone] || ANNOUNCEMENT_POSE.info} size={112} />}
      title={announcement.title || tr('Announcement')} action={tr('Got it')} onAction={close} onClose={close}>
      <p className="update-sheet-text" dir="auto">{announcement.body}</p>
    </Update>;
  }
  const keep = () => { offer.keep(); closeIcon(); };
  const change = async () => { if (await offer.change()) closeIcon(); };
  return <Update key={shown} art={<AppIconPreview icon={offer.icon} size={96} fireworks={offer.fireworks} />}
    title={tr('New app icon')} action={tr('Use new icon')} busy={offer.busy} onAction={change} onLater={keep} onClose={keep}>
    <p className="update-sheet-text" role="status">{offer.failed ? tr('This device could not change the app icon.') : tr('Show it on your home screen?')}</p>
  </Update>;
}

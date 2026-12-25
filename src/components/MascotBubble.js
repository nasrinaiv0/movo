import React from 'react';
import { t as tr } from '../lib/i18n';

/** What a Home mascot says when it is tapped, with the way to change it. One pop-up for the ram and the Galaxy characters. */
export default function MascotBubble({ open, message, onChange }) {
  return <div className={`ram-bubble${open ? ' is-open' : ''}`} aria-hidden={!open}>
    <p>{message}</p>
    {onChange && <button type="button" className="ram-bubble-link" tabIndex={open ? 0 : -1} onClick={onChange}>{tr('Change mascot')}</button>}
  </div>;
}

import React from 'react';
import Icon from './Icon';
import AriesMascot from './AriesMascot';
import { MovoMark } from './MovoLogo';

/*
 * Illustrations for the MOVO guide (owner, 2026-12-07): original, generated in code from MOVO's own icon set, card
 * shapes and Aries. No screenshots, third-party art or logos (assetRights.js). Each part carries --i for a short
 * staggered entrance (transform/opacity only, see the "MOVO guide" block in App.css); nothing loops.
 * Figures are illustrative shapes, not anyone's records.
 */
// Class lists are arrays of single class names so the string extractor (scripts/i18n-extract.js) never mistakes them for copy.
const classes = (list) => [].concat(list).join(' ');
const part = (i, className, children = null, style) => <span className={`ga-part ${classes(className)}`} style={{ '--i': i, ...style }}>{children}</span>;
const tile = (i, icon, className = []) => part(i, ['ga-tile', ...[].concat(className)], <Icon name={icon} size={22} strokeWidth={2} />);

const SCENES = {
  aries: () => <span className="ga-part ga-aries" style={{ '--i': 0 }}><AriesMascot pose="hello" size={168} /></span>,
  'aries-happy': () => <span className="ga-part ga-aries" style={{ '--i': 0 }}><AriesMascot pose="happy" size={168} /></span>,
  cards: () => <>
    {part(0, ['ga-card', 'ga-card-3'])}
    {part(1, ['ga-card', 'ga-card-2'])}
    {part(2, ['ga-card', 'ga-card-1'], <><i className="ga-chip" /><i className="ga-mask" /><MovoMark size={26} className="ga-card-mark" /></>)}
    {tile(3, 'wallet', ['ga-float', 'ga-float-tl'])}
  </>,
  loyalty: () => <>
    {part(0, ['ga-card', 'ga-card-2'])}
    {part(1, ['ga-card', 'ga-card-1', 'ga-card-loyalty'], <><i className="ga-chip" /><span className="ga-points"><Icon name="star" size={16} strokeWidth={2.2} /><b>1,250</b></span></>)}
    {tile(2, 'tag', ['ga-float', 'ga-float-br'])}
  </>,
  amount: () => <>
    {part(0, 'ga-panel', <><b className="ga-amount">₱250.00</b><span className="ga-pills"><i className="is-on"><Icon name="food" size={16} /></i><i><Icon name="cart" size={16} /></i><i><Icon name="car" size={16} /></i></span></>)}
    {tile(1, 'plus', ['ga-float', 'ga-float-tr', 'ga-accent'])}
    {tile(2, 'receipt', ['ga-float', 'ga-float-bl'])}
  </>,
  chat: () => <>
    {part(0, ['ga-bubble', 'ga-bubble-me'], <b>Mang Inasal 250</b>)}
    {part(1, ['ga-bubble', 'ga-bubble-ai'], <><Icon name="check" size={16} strokeWidth={2.6} /><b>₱250.00</b></>)}
    {tile(2, 'message', ['ga-float', 'ga-float-tl', 'ga-accent'])}
  </>,
  scan: () => <>
    {part(0, 'ga-receipt', <><i /><i /><i /><i className="is-total" /></>)}
    {part(1, 'ga-brackets')}
    {tile(2, 'scan', ['ga-float', 'ga-float-br', 'ga-accent'])}
  </>,
  automation: () => <>
    {part(0, 'ga-phone', <><i /><i /><i /></>)}
    {tile(1, 'spark', ['ga-float', 'ga-float-tr', 'ga-accent'])}
    {tile(2, 'check', ['ga-float', 'ga-float-bl'])}
  </>,
  rows: () => <>
    {part(0, ['ga-panel', 'ga-rows'], [0, 1, 2].map(n => <span key={n} className="ga-row"><i className="ga-dot" /><i className="ga-line" /><i className="ga-line short" /></span>))}
    {tile(1, 'search', ['ga-float', 'ga-float-tr'])}
  </>,
  balance: () => <>
    {part(0, 'ga-hero', <><i className="ga-line light" /><b className="ga-amount">₱24,850</b></>)}
    {part(1, 'ga-stats', <><i /><i /><i /></>)}
  </>,
  bars: () => <>
    {part(0, ['ga-panel', 'ga-bars'], [42, 70, 34, 88, 56, 76, 48].map((h, n) => <i key={n} style={{ '--h': h + '%', '--b': n }} className={n % 2 ? 'is-out' : ''} />))}
    {tile(1, 'chart', ['ga-float', 'ga-float-tl', 'ga-accent'])}
  </>,
  budgets: () => <>
    {part(0, ['ga-panel', 'ga-progress'], [72, 45, 90].map((w, n) => <span key={n}><i className="ga-line short" /><i className="ga-track"><i style={{ '--w': w + '%' }} /></i></span>))}
    {tile(1, 'target', ['ga-float', 'ga-float-tr', 'ga-accent'])}
  </>,
  planning: () => <>
    {part(0, ['ga-panel', 'ga-net'], <><i className="ga-bar-accent" /><span><i className="ga-line short" /><b className="ga-amount">₱24,850</b></span></>)}
    {tile(1, 'calendar', ['ga-float', 'ga-float-bl'])}
    {tile(2, 'bank', ['ga-float', 'ga-float-br'])}
    {tile(3, 'layers', ['ga-float', 'ga-float-tl', 'ga-accent'])}
  </>,
  renewals: () => <>
    {part(0, ['ga-panel', 'ga-rows'], ['12', '18', '29'].map(d => <span key={d} className="ga-row"><b className="ga-date">{d}</b><i className="ga-line" /><i className="ga-line short" /></span>))}
    {tile(1, 'renew', ['ga-float', 'ga-float-tr', 'ga-accent'])}
  </>,
  grid: () => part(0, 'ga-grid', ['cashback', 'calendar', 'exchange', 'crypto', 'stocks', 'archive'].map(icon => <i key={icon}><Icon name={icon} size={22} strokeWidth={2} /></i>)),
  swatches: () => <>
    {part(0, ['ga-panel', 'ga-swatches'], ['#086b3a', '#2f6bff', '#7c4dff', '#ff8a1f', '#d32f2f', '#f4d81c'].map(c => <i key={c} style={{ background: c }} />))}
    {tile(1, 'palette', ['ga-float', 'ga-float-tl', 'ga-accent'])}
  </>,
  lock: () => <>
    {part(0, 'ga-badge', <Icon name="lock" size={54} strokeWidth={1.8} />)}
    {tile(1, 'shield', ['ga-float', 'ga-float-br', 'ga-accent'])}
  </>,
  sync: () => <>
    {part(0, ['ga-device', 'ga-device-phone'])}
    {part(1, ['ga-device', 'ga-device-tablet'])}
    {tile(2, 'cloud', ['ga-float', 'ga-float-top', 'ga-accent'])}
  </>,
  logos: () => <>
    {part(0, ['ga-grid', 'ga-grid-small'], [0, 1, 2, 3].map(n => <i key={n}><MovoMark size={26} /></i>))}
    {tile(1, 'info', ['ga-float', 'ga-float-br'])}
  </>,
  checklist: () => <>
    {part(0, ['ga-panel', 'ga-checks'], ['bank', 'card', 'plus', 'grid'].map((icon, n) => <span key={icon} className={n < 2 ? 'is-done' : ''}><i><Icon name={n < 2 ? 'check' : icon} size={16} strokeWidth={2.4} /></i><i className="ga-line" /></span>))}
    {tile(1, 'spark', ['ga-float', 'ga-float-tr', 'ga-accent'])}
  </>,
};

export default function GuideArt({ art }) {
  const Scene = SCENES[art] || SCENES.aries;
  return <div className={`guide-art guide-art-${art}`} aria-hidden="true"><Scene /></div>;
}

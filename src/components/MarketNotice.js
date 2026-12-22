import React from 'react';
import AriesMascot from './AriesMascot';

/** One calm explanation in place of empty prices. `children` holds at most one action. */
export default function MarketNotice({ title, text, state = 'sleeping', children }) {
  return <div className="card mk-notice" role="status">
    <AriesMascot state={state} size={92} />
    <div className="mk-notice-copy"><h2>{title}</h2><p>{text}</p>{children}</div>
  </div>;
}

export function moveTone(change) {
  return !Number.isFinite(change) || change === 0 ? 'flat' : change > 0 ? 'up' : 'down';
}

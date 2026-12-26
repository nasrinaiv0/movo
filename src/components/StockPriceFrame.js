import React, { useEffect, useState } from 'react';
import { t as tr } from '../lib/i18n';
import './StockPriceFrame.css';

// TradingView's code runs in its own frame: it cannot read MOVO's page, storage or records.
const SANDBOX = `allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox`;

function Placeholder({ rows }) {
  if (!rows) return <span className="stock-frame-wait is-chart" aria-hidden="true" />;
  return <span className="stock-frame-wait" aria-hidden="true">
    {Array.from({ length: rows }, (_, index) => <span key={index}><i /><i /><i /></span>)}
  </span>;
}

function Frame({ src, title, height, rows }) {
  const [state, setState] = useState(() => (navigator.onLine === false ? 'offline' : 'loading'));
  useEffect(() => {
    if (state !== 'offline') return undefined;
    const retry = () => setState('loading');
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [state]);
  if (state === 'offline') return <p className="stock-muted" role="status">{tr('Connect to the internet to see stock prices.')}</p>;
  return <div className={'stock-frame is-' + state} style={{ height }}>
    {state === 'loading' && <Placeholder rows={rows} />}
    <iframe src={src} title={title} sandbox={SANDBOX} referrerPolicy="origin"
      onLoad={() => setState('ready')} />
  </div>;
}

/** Prices drawn by TradingView, with the credit its terms ask for. A new address always gets a new frame, so changing
 * company or theme never adds a step to the browser's Back history. */
export default function StockPriceFrame({ src, title, height, rows = 0, page }) {
  return <>
    <Frame key={src} src={src} title={title} height={height} rows={rows} />
    <a className="stock-frame-credit" href={page} target="_blank" rel="noopener nofollow">{tr('Prices and charts by TradingView')}</a>
  </>;
}

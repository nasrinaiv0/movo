import React, { useId, useMemo, useRef, useState } from 'react';
import { t as tr } from '../lib/i18n';
import { chartDate, chartGeometry, nearestIndex, steppedIndex } from '../lib/marketChart';

/** Matches the plot's own side padding in MarketScreens.css, so the end marks stay inside it. */
const INSET = 6;
const at = percent => `calc(${INSET}px + (100% - ${INSET * 2}px) * ${percent / 100})`;

/**
 * One reference series over time, shared by Exchange rates, Crypto and Stocks. Dragging, hovering or the arrow keys
 * read any day into the line above the plot. Give it a `key` per data set, so a new pair or range starts clean.
 */
export default function MarketChart({ points, label, formatValue, locale, className = '', message = '', busy = false }) {
  const gradient = `mk${useId().replace(/\W/g, '')}`;
  const geometry = useMemo(() => chartGeometry(points), [points]);
  const [active, setActive] = useState(null);
  const pressed = useRef(false);

  if (busy || message || !geometry) {
    return <div className={`mk-chart is-blank${busy ? ' is-busy' : ''}`}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 72 C14 58 22 78 36 60 S58 40 70 52 88 30 100 24" /></svg>
      <p role="status">{message}</p>
    </div>;
  }

  const { marks, line, area } = geometry;
  const last = marks.length - 1;
  const index = active === null ? last : Math.min(active, last);
  const shown = marks[index];
  const read = event => setActive(nearestIndex(event.clientX, event.currentTarget.getBoundingClientRect(), marks.length, INSET));
  const release = () => { pressed.current = false; setActive(null); };

  return <div className={`mk-chart ${className}`} dir="ltr">
    <p className="mk-readout"><strong>{formatValue(shown.value)}</strong><time dir="auto" dateTime={shown.date}>{chartDate(shown.date, locale)}</time></p>
    <div className="mk-plot">
      <svg className="mk-drawing" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={label}>
        <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity=".2" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
        <polygon points={area} fill={`url(#${gradient})`} />
        <polyline points={line} fill="none" stroke="currentColor" vectorEffect="non-scaling-stroke" />
      </svg>
      {active !== null && <i className="mk-crosshair" style={{ left: at(shown.x) }} />}
      <i className="mk-dot" style={{ left: at(shown.x), top: `${shown.y}%` }} />
      <div className="mk-scrub" role="slider" tabIndex={0} data-no-edge-swipe="" aria-label={tr('Choose a date on the chart')}
        aria-valuemin={0} aria-valuemax={last} aria-valuenow={index} aria-valuetext={`${chartDate(shown.date, locale)}: ${formatValue(shown.value)}`}
        onPointerDown={event => { pressed.current = true; event.currentTarget.setPointerCapture?.(event.pointerId); read(event); }}
        onPointerMove={event => { if (pressed.current || event.pointerType === 'mouse') read(event); }}
        onPointerUp={event => { pressed.current = false; if (event.pointerType !== 'mouse') setActive(null); }}
        onPointerCancel={release} onPointerLeave={() => { if (!pressed.current) setActive(null); }} onBlur={release}
        onKeyDown={event => {
          const next = steppedIndex(event.key, index, marks.length);
          if (next === null) return;
          event.preventDefault();
          setActive(next);
        }} />
    </div>
    <div className="mk-axis"><span dir="auto">{chartDate(marks[0].date, locale)}</span><span dir="auto">{chartDate(marks[last].date, locale)}</span></div>
  </div>;
}

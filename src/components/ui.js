import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { tileFor, smoothPath, BUCKETS, chipTone, chipLabel, shown, money, relativeDay, timeLabel, signed, HIDDEN } from '../lib/format';
import { canAnimate, useCountUp } from '../lib/motion';
import { t as tr } from '../lib/i18n';
import { percentLabel } from '../lib/trend';
import { isFresh } from '../lib/freshRecords';
import BrandLogo from './BrandLogo';
import { isTopBackLayer, pushBackLayer } from '../lib/backNavigation';
import { openSheetGlass, sheetGlassSupported } from '../lib/nativeSheetGlass';
import { lockPageScroll } from '../lib/scrollLock';
import { categoryOf } from '../lib/categories';
import { merchantLogoUrl } from '../lib/merchantFavicons';
import { useLiquidLens, DROP_ZOOM } from './DockRefraction';
import { glideHighlight } from '../lib/dockGlide';
import { rubberBand, watchSheetPull } from '../lib/sheetPull';
import { nativePlatform } from '../lib/platform';

/**
 * Placeholder shaped like the content it stands for, shown only while cloud data is genuinely loading, so a screen
 * never shows ₱0.00 or "nothing here" before its records arrive. No fake progress and no looping shimmer.
 */
export function Skeleton({ lines = 3, figure = false, className = '', label }) {
  return <div className={`skeleton${figure ? ' has-figure' : ''} ${className}`.trim()} role="status" aria-live="polite" aria-busy="true" aria-label={label || tr('Loading your records…')}>
    {figure && <span className="skeleton-figure" />}
    {Array.from({ length: lines }, (_, i) => <span key={i} className="skeleton-line" style={{ '--w': `${[92, 68, 84, 56][i % 4]}%` }} />)}
  </div>;
}

/** Animated currency amount: starts at the exact value and eases between changes. Always two decimals (lib/format.js). */
export function Money({ value, show, currency }) {
  const v = useCountUp(Number(value) || 0);
  // --len (characters of the final figure) lets small boxes shrink the amount to fit instead of cutting it off.
  const len = show ? money(Number(value) || 0, currency).length : HIDDEN.length;
  return <span key={show ? 'on' : 'off'} className="money" style={{ '--len': len }}>{show ? money(v, currency) : HIDDEN}</span>;
}

export { default as Toggle, ToggleRow } from './Toggle';

export const BellActivity = React.createContext(null);

function NotificationBell({ label, onClick, dot, size, className }) {
  const activity = React.useContext(BellActivity);
  const previous = useRef(activity);
  const [pulse, setPulse] = useState(0);
  useEffect(() => {
    const before = previous.current;
    previous.current = activity;
    if (document.hidden || !before || !activity || before.owner !== activity.owner) return;
    if (activity.fresh.some(n => !before.ids.has(n.id))) setPulse(count => count + 1);
  }, [activity]);
  // The sequence contains no notification data. Native chrome mirrors it, including consecutive arrivals.
  return <button type="button" className={`round-button notification-bell ${className}`.trim()} aria-label={label}
    data-bell-pulse={dot && pulse ? pulse : undefined} onClick={onClick}>
    <Icon key={pulse} name="bell" strokeWidth={1.9} size={size} />
    {!!dot && <i className="red-dot" />}
  </button>;
}

export function IconButton({ icon, label, onClick, dot, size = 20, className = '' }) {
  if (icon === 'bell') return <NotificationBell {...{ label, onClick, dot, size, className }} />;
  return <button type="button" className={`round-button ${className}`.trim()} aria-label={label} onClick={onClick}><Icon name={icon} size={size} />{!!dot && <i className="red-dot" />}</button>;
}

/** Group the bare utility icons for assistive technology. Add stays separate. */
export function UtilityGroup({ className = '', children }) {
  return <div className={`header-utility-group ${className}`.trim()} role="group" aria-label={tr('Utilities')}>{children}</div>;
}

export function HeaderActions({ items }) {
  const utilities = items.filter(item => item && item.icon !== 'plus');
  const additions = items.filter(item => item && item.icon === 'plus');
  const button = item => <IconButton key={item.label} {...item} size={23}
    className={`${item.className || ''}${item.icon === 'plus' ? ' header-add-action' : ''}`.trim()} />;
  return <>
    {utilities.length > 0 && <UtilityGroup>{utilities.map(button)}</UtilityGroup>}
    {additions.map(button)}
  </>;
}

/** Progressive blur under a scrolled header, like UIKit's soft scroll edge: five backdrop
    layers blur more strongly toward the top under a fading tint, so no edge line is drawn. */
export function ScrollEdge() {
  return <span className="scroll-edge" aria-hidden="true"><i /><i /><i /><i /><i /><i /></span>;
}

/** Large-title header used by the five root screens. */
export function RootHeader({ title, subtitle, onBack, onSearch, onBell, onSettings, unread, hideSearch, hideBell, action, headerActions, className = '' }) {
  const items = headerActions || [
    action || (!hideSearch && { icon: 'search', label: tr('Search'), onClick: onSearch }),
    !hideBell && onBell && { icon: 'bell', label: tr('Notifications'), onClick: onBell, dot: unread },
    onSettings && { icon: 'gearSolid', className: 'header-settings-action', label: tr('Settings'), onClick: onSettings },
  ];
  return <header className={`screen-header root ${onBack ? 'has-back ' : ''}${className}`.trim()}>
    <ScrollEdge />
    {onBack && <button type="button" className="back-button" aria-label={tr('Back')} onClick={onBack}><Icon name="back" size={22} /></button>}
    <div className="title-block"><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
    <div className="header-actions"><HeaderActions items={items} /></div>
  </header>;
}

/** An empty list that says what is missing and offers the one action that fills it (instead of pointing elsewhere). */
export function EmptyAction({ text, action, onAction }) {
  return <div className="empty-action">
    <p>{text}</p>
    {action && onAction && <button type="button" className="link-button" onClick={onAction}><Icon name="plus" size={15} /> {action}</button>}
  </div>;
}

/** Back-arrow header used by sub-screens. */
export function SubHeader({ title, onBack, right, className = '' }) {
  return <header className={('screen-header sub ' + className).trim()}>
    <ScrollEdge />
    <button type="button" className="back-button" aria-label={tr('Back')} onClick={onBack}><Icon name="back" size={22} /></button>
    <h1>{title}</h1>
    <div className="header-actions">{right}</div>
  </header>;
}

export function Tile({ name, size = 44, icon, tone, radius }) {
  if (icon) return <span className={`tile tone-${tone || 'blue'}`} style={{ width: size, height: size, borderRadius: radius }}><Icon name={icon} size={Math.round(size * 0.5)} /></span>;
  const { background, initials } = tileFor(name);
  return <span className="tile mono" style={{ width: size, height: size, background, borderRadius: radius, fontSize: Math.round(size * 0.34) }}>{initials}</span>;
}

export function Chips({ items, value, onChange, trailing, label, grid = false, adaptive = false }) {
  const row = useRef(null);
  const [ind, setInd] = useState(null);
  const [ready, setReady] = useState(false);
  // The highlight copies the selected chip's box exactly (position and size), and follows it when the row resizes.
  useLayoutEffect(() => {
    // A grid can reflow between rows as translated text wraps. Paint its selection on the button itself.
    if (grid) return undefined;
    const rowEl = row.current;
    const labels = adaptive ? [...rowEl.querySelectorAll('.chip-label')] : [];
    const measure = () => {
      if (adaptive && rowEl.clientWidth && labels.length) {
        const gap = parseFloat(getComputedStyle(rowEl).columnGap) || 0;
        // Measure the text, excluding the extra space flex gives its parent.
        const width = labels.reduce((total, span) => {
          const range = document.createRange();
          range.selectNodeContents(span);
          const text = Array.from(range.getClientRects()).reduce((sum, line) => sum + line.width, 0);
          const css = getComputedStyle(span.parentElement);
          return total + Math.max(44, Math.ceil(text) + parseFloat(css.paddingLeft) + parseFloat(css.paddingRight));
        }, gap * (labels.length - 1));
        rowEl.toggleAttribute('data-wrapped', width > rowEl.clientWidth);
      }
      const el = rowEl?.querySelector('button[data-chip][aria-pressed="true"]');
      if (!el) return;
      const next = { left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight };
      // Keep the same state when nothing moved (the first ResizeObserver call always repeats the measurement), so
      // opening a screen does not render and lay out the row twice.
      setInd(cur => (cur && cur.left === next.left && cur.top === next.top && cur.width === next.width && cur.height === next.height ? cur : next));
    };
    measure();
    if (!rowEl || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(measure); ro.observe(rowEl);
    for (const label of labels) ro.observe(label);
    return () => ro.disconnect();
  }, [value, items.length, grid, adaptive]);
  useEffect(() => {
    if (grid) return undefined;
    const t = setTimeout(() => setReady(true), 60);
    return () => clearTimeout(t);
  }, [grid]);
  // With Liquid Glass on (web and Android), the selection glides like the bottom bar's highlight: it stretches,
  // lifts over the labels as a clear lens while it moves, then settles behind the new chip.
  const indEl = useRef(null);
  // The lens rides an unscaled core beside the highlight (lib/dockGlide.js `playCore`): the highlight itself stretches.
  const coreEl = useRef(null);
  const lens = useLiquidLens(coreEl, { enabled: !grid && Boolean(ind), size: ind && { width: ind.width, height: ind.height }, zoom: DROP_ZOOM });
  const keys = items.map(item => (typeof item === 'string' ? item : item.key));
  const lastValue = useRef(value);
  useLayoutEffect(() => {
    // Only a change of the chosen chip starts a glide.
    const from = keys.indexOf(lastValue.current), to = keys.indexOf(value);
    lastValue.current = value;
    if (grid || !ready || !lens || from < 0 || to < 0 || row.current?.hasAttribute('data-wrapped')) return;
    // The highlight's new box is not rendered yet; the chosen chip already holds the place it lands on.
    const chip = row.current?.querySelector('button[data-chip][aria-pressed="true"]');
    glideHighlight(indEl.current, from, to, chip && { x: chip.offsetLeft, width: chip.offsetWidth });
  }, [value]);
  return <div className={grid ? 'chip-row chip-grid' : 'chip-row'} role="group" aria-label={label} ref={row}
    style={adaptive ? { '--chip-columns': Math.ceil(items.length / 2) } : undefined}>
    {!grid && ind && <span ref={indEl} className={`chip-ind${ready ? ' ready' : ''}`} aria-hidden="true" style={{ transform: `translateX(${ind.left}px)`, top: ind.top, width: ind.width, height: ind.height }} />}
    {!grid && ind && <span ref={coreEl} className="chip-ind-core" data-glide-core="" aria-hidden="true" />}
    {lens}
    {items.map(item => {
      const key = typeof item === 'string' ? item : item.key; const text = typeof item === 'string' ? item : item.label;
      return <button key={key} data-chip data-guide-tab={item.guideTab} type="button" className={value === key ? 'selected' : ''} aria-pressed={value === key} onClick={() => onChange(key)}>{adaptive ? <span className="chip-label">{text}</span> : text}{item.dot && <i className="red-dot inline" />}</button>;
    })}
    {trailing}
  </div>;
}

export function SectionTitle({ children, action, onAction, icon }) {
  return <div className="section-title"><h2>{icon && <span className="section-title-icon" aria-hidden="true"><Icon name={icon} size={18} strokeWidth={2.1} /></span>}{children}</h2>{action && <button type="button" className="link-button" onClick={onAction}>{action}{' '}<Icon name="chevron" size={14} /></button>}</div>;
}

// Swipe-down dismissal: a long drag, or a short quick flick (as in UIKit sheets).
const SHEET_DISMISS_DISTANCE = 110;
const SHEET_FLICK_DISTANCE = 32;
const SHEET_FLICK_SPEED = 0.55; // px per ms, measured over the last pointer moves
const SHEET_FLICK_WINDOW_MS = 100;
const SHEET_STRETCH = 18; // the most a sheet gives when pulled up past its place
const SHEET_FORM_STRETCH = 64; // the most a form gives when its content is pulled down
const FORM_FIELDS = 'input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]), textarea, select';
const SHEET_SETTLE = { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' };

export function Sheet({ title, subtitle, onClose, children, label, className = '', hideClose = false, center = false, size = 'regular', inline = false, floating = false, column = false }) {
  const [closing, setClosing] = useState(false);
  const [dy, setDy] = useState(0);
  const drag = useRef(null);
  const dialogRef = useRef(null);
  const previousFocusRef = useRef(typeof document === 'undefined' ? null : document.activeElement);
  const closeRef = useRef(null);
  const closeTimer = useRef(null);
  const backdropRef = useRef(null);
  const glassRef = useRef(null);
  // iOS app: the sheet stays invisible for a frame or two while the page behind it is captured for the native glass.
  const [capturing, setCapturing] = useState(() => !floating && !column && sheetGlassSupported());
  // Screen entrances create stacking contexts. Mount over the app shell so every
  // sheet can cover navigation while still inheriting MOVO's theme and direction.
  const [host] = useState(() => inline || typeof document === 'undefined' ? null : document.querySelector('.movo-app'));

  const settleAnim = useRef(null);
  const [settling, setSettling] = useState(false);
  // Stops a glide-back where it is and returns the sheet's current offset, so a re-grab or close starts from there.
  const stopSettle = () => {
    const anim = settleAnim.current;
    const node = dialogRef.current;
    if (!anim || !node) return null;
    let offset = 0;
    try { offset = Math.max(0, new DOMMatrixReadOnly(getComputedStyle(node).transform).m42 || 0); } catch { /* no DOMMatrix */ }
    settleAnim.current = null;
    anim.cancel();
    setSettling(false);
    return offset;
  };

  const close = () => {
    if (closing || closeTimer.current !== null) return;
    const offset = stopSettle();
    if (offset) setDy(offset);
    if (column || !canAnimate()) { onClose(); return; }
    setClosing(true);
    closeTimer.current = setTimeout(onClose, 230);
  };
  // As a column (iPhone Duo, open) the same element sits beside its list: not modal, so it takes no focus, keyboard
  // trap, Back layer or scroll lock. Folding the phone turns it back into a sheet without losing its state.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || column) return undefined;
    const controls = scope => Array.from(scope.querySelectorAll(
      'a[href],button,input,select,textarea,summary,[tabindex]'
    )).filter(element => element.tabIndex >= 0 && !element.matches(':disabled, input[type="hidden"]') &&
      !element.closest('[hidden], [inert], [aria-hidden="true"]') &&
      (element.checkVisibility ? element.checkVisibility({ visibilityProperty: true }) : getComputedStyle(element).display !== 'none'));
    // Focus the dialog itself, not its first control: screen readers announce the sheet by name, and the Close
    // button no longer opens with a focus ring around it (owner, 2026-12-14). Tab then moves to the first control.
    if (!dialog.contains(document.activeElement)) dialog.focus({ preventScroll: true });
    const handleKey = event => {
      if (!isTopBackLayer(leaveBackLayer) || event.defaultPrevented || event.isComposing) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!event.repeat) closeRef.current?.();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = controls(dialog);
      // A guided sheet owns its floating instructions. Bridge the two DOM
      // regions explicitly so keyboard users can inspect or leave a lesson.
      if (dialog.getAttribute('aria-owns') === 'live-guide-panel') {
        const panel = document.getElementById('live-guide-panel');
        const guideControls = panel ? controls(panel) : [];
        if (guideControls.length) {
          const all = focusable.concat(guideControls);
          const from = all.indexOf(document.activeElement);
          const to = from < 0 ? (event.shiftKey ? all.length - 1 : 0) : (from + (event.shiftKey ? -1 : 1) + all.length) % all.length;
          event.preventDefault(); all[to].focus(); return;
        }
      }
      if (!focusable.length) { event.preventDefault(); dialog.focus(); return; }
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (document.activeElement === dialog) { event.preventDefault(); (event.shiftKey ? last : first).focus(); return; }
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    };
    // The device's Back button closes this sheet before it changes screen (lib/backNavigation.js).
    const leaveBackLayer = pushBackLayer(() => closeRef.current?.());
    document.addEventListener('keydown', handleKey);
    return () => {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
      const restoreFocus = isTopBackLayer(leaveBackLayer);
      leaveBackLayer();
      document.removeEventListener('keydown', handleKey);
      if (!restoreFocus) return;
      const previous = previousFocusRef.current;
      if (previous && previous !== document.body && previous.isConnected && typeof previous.focus === 'function') previous.focus({ preventScroll: true });
    };
  }, [column]);
  // The page behind a modal sheet stays still; inline sheets are part of the page.
  useEffect(() => (inline || column ? undefined : lockPageScroll()), [column]); // a sheet never switches between inline and modal
  useEffect(() => {
    // Floating Quick Add has separate native button surfaces and no sheet panel.
    if (floating || column) return undefined;
    const glass = openSheetGlass({ sheet: dialogRef.current, backdrop: backdropRef.current, reveal: () => setCapturing(false) });
    glassRef.current = glass;
    return () => { glassRef.current = null; glass.release(); };
  }, [column]); // the sheet and backdrop nodes live as long as this component
  // While the sheet moves (drag or close) it returns to its opaque look: the glass panel stays put natively.
  useEffect(() => { glassRef.current?.setSuspended(closing || dy > 0 || settling); }, [closing, dy, settling]);
  closeRef.current = close;
  // A pull is the same from the grabber (pointer events) and from the sheet's own content (touches, lib/sheetPull.js).
  // A form gives a little and returns when its content is pulled, so a stray pull cannot lose what was typed; its
  // grabber and Close still dismiss it. The iPhone app keeps its own sheets.
  const uikitPull = nativePlatform() !== 'ios';
  const grab = (y, time, byContent = false) => {
    const offset = stopSettle() || 0;
    if (offset) setDy(offset);
    const held = byContent && Boolean(dialogRef.current?.querySelector(FORM_FIELDS));
    drag.current = { held, y: y - offset, dy: offset, samples: [{ dy: offset, t: time }] };
  };
  const pull = (y, time) => {
    const state = drag.current;
    if (!state) return;
    const moved = y - state.y;
    if (moved > 0) state.dy = state.held ? rubberBand(moved, SHEET_FORM_STRETCH) : moved;
    else state.dy = uikitPull && moved < 0 ? -rubberBand(-moved, SHEET_STRETCH) : 0;
    state.samples = state.samples.filter(s => time - s.t <= SHEET_FLICK_WINDOW_MS).concat({ dy: state.dy, t: time });
    setDy(state.dy);
  };
  const down = (e) => {
    grab(e.clientY, e.timeStamp);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not supported */ }
  };
  // A sheet let go short of dismissal glides back instead of jumping: the entrance animation's fill would
  // otherwise hide the transform transition, so the return runs as its own short animation.
  const settle = (from = dy) => {
    const node = dialogRef.current;
    if (from !== 0 && node && typeof node.animate === 'function' && canAnimate()) {
      const anim = node.animate([{ transform: `translateY(${from}px)` }, { transform: 'translateY(0)' }], SHEET_SETTLE);
      settleAnim.current = anim;
      setSettling(true);
      // The iOS glass panel stays suspended until the sheet is back in place.
      anim.onfinish = () => { if (settleAnim.current === anim) { settleAnim.current = null; setSettling(false); } };
    }
    setDy(0);
  };
  const drop = time => {
    if (!drag.current) return;
    const { samples, held, dy: at } = drag.current;
    drag.current = null;
    const elapsed = time - samples[0].t;
    const speed = elapsed > 0 ? (at - samples[0].dy) / elapsed : 0;
    if (!held && (at > SHEET_DISMISS_DISTANCE || (at > SHEET_FLICK_DISTANCE && speed > SHEET_FLICK_SPEED))) close(); else settle(at);
  };
  const pullRef = useRef(null);
  pullRef.current = { grab, pull, drop };
  const pullable = !center && !floating && !column && !inline && uikitPull;
  useEffect(() => (pullable && dialogRef.current ? watchSheetPull(dialogRef.current, {
    grab: (y, time) => pullRef.current.grab(y, time, true),
    pull: (y, time) => pullRef.current.pull(y, time),
    drop: time => pullRef.current.drop(time),
  }) : undefined), [pullable]);
  const sheet = <div ref={backdropRef} data-glass-capture={capturing && !column ? '' : undefined} className={column ? 'detail-column' : `sheet-backdrop${floating ? ' floating' : ''}${center ? ' center' : ''}${closing ? ' closing' : ''}`} onMouseDown={e => { if (!column && e.target === e.currentTarget) close(); }}>
    <section ref={dialogRef} className={`${floating ? 'floating-actions' : 'sheet'}${center && !column ? ' sheet-center' : ''}${className ? ` ${className}` : ''}${closing ? ' closing' : ''}${drag.current ? ' dragging' : ''}`} data-size={size} role={column ? 'region' : 'dialog'} aria-modal={column ? undefined : 'true'} aria-label={label || title} tabIndex={-1} style={dy ? { transform: `translateY(${dy}px)` } : undefined}>
      {!center && !floating && !column && <div className="sheet-handle" onPointerDown={down} onPointerMove={e => pull(e.clientY, e.timeStamp)} onPointerUp={e => drop(e.timeStamp)} onPointerCancel={() => { drag.current = null; settle(); }}><span className="sheet-grabber" /></div>}
      {!hideClose && !column && <button type="button" className="sheet-close" aria-label={tr('Close {name}', { name: label || title })} onClick={close}><Icon name="close" size={18} /></button>}
      {title && <h2 className="sheet-title">{title}</h2>}
      {subtitle && <p className="sheet-sub">{subtitle}</p>}
      {typeof children === 'function' ? children(close) : children}
    </section>
  </div>;
  return host ? createPortal(sheet, host) : sheet;
}

export function Sparkline({ values, width = 170, height = 70 }) {
  // A balance that never moved has no shape to show: the line would only lie along the card's bottom edge.
  if (!values?.length || values.every(v => v === values[0])) return null;
  // Edge to edge: the line and its fill run to the card's right and bottom edges, leaving no gap.
  const d = smoothPath(values, width, height, 0, 10);
  return <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
    {d && <><path d={`${d}L${width} ${height}L0 ${height}Z`} fill="var(--accent)" fillOpacity=".08" stroke="none" /><path d={d} className="spark-line" /></>}
  </svg>;
}

/** Month-over-month indicator: arrow shows the direction, colour shows whether that is good (see lib/trend). */
export function Trend({ value, chip = false, size = 12 }) {
  if (!value) return null;
  const pct = percentLabel(value.percent);
  const spoken = value.direction === 'flat' ? tr('No change vs last month') : tr(value.direction === 'up' ? 'Up {n} vs last month' : 'Down {n} vs last month', { n: pct });
  return <span className={chip ? `chip-${value.tone}` : `delta ${value.tone}`}>
    <span aria-hidden="true" className="trend-vis"><Icon name={value.direction === 'up' ? 'arrowUp' : value.direction === 'down' ? 'arrowDown' : 'minus'} size={size} strokeWidth={2.4} />{pct}{chip ? ` ${tr('vs last month')}` : ''}</span>
    <span className="sr-only">{spoken}</span>
  </span>;
}

/** Balance history as slim bars, edge to edge like the sparkline; long histories are averaged down to 24 bars. */
export function MiniBars({ values, width = 170, height = 70 }) {
  const n = Math.min(24, values.length);
  if (!n) return null;
  const per = values.length / n;
  const pts = Array.from({ length: n }, (_, i) => { const part = values.slice(Math.floor(i * per), Math.max(Math.floor(i * per) + 1, Math.floor((i + 1) * per))); return part.reduce((a, v) => a + v, 0) / part.length; });
  const min = Math.min(...pts); const span = Math.max(...pts) - min || 1;
  const slot = width / n; const bar = Math.max(2, slot * 0.58);
  return <svg className="sparkline mini-bars" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
    {pts.map((v, i) => { const h = height * (0.14 + 0.78 * ((v - min) / span)); return <rect key={i} x={i * slot + (slot - bar) / 2} y={height - h} width={bar} height={h} rx={Math.min(3, bar / 2)} style={{ '--i': i }} />; })}
  </svg>;
}

export function Bars({ values, startLabel, endLabel }) {
  const max = Math.max(...values, 1); const last = values.map((v, i) => (v > 0 ? i : -1)).reduce((a, b) => Math.max(a, b), -1);
  return <div className="bars" aria-hidden="true">
    <div className="bars-plot">{values.map((v, i) => <span key={i} className={`${v > 0 ? '' : 'empty'}${i === last ? ' hot' : ''}`.trim()} style={{ height: `${Math.max(8, (v / max) * 100)}%`, '--i': i }} />)}</div>
    <div className="bars-axis"><span>{startLabel}</span><span>{endLabel}</span></div>
  </div>;
}

export function Donut({ data, total, caption, show, size = 132 }) {
  let acc = 0;
  const stops = data.length ? data.map(d => { const from = acc; acc += d.percent; return `${d.color} ${from}% ${acc}%`; }).join(',') : '#d7dbe6 0 100%';
  return <div className="donut" style={{ width: size, height: size }}>
    <i className="donut-ring" style={{ background: `conic-gradient(${stops})` }} />
    <div className="donut-hole"><strong><Money value={total} show={show} /></strong><span>{caption}</span></div>
  </div>;
}

export function Legend({ data }) {
  return <ul className="legend">{data.map((d, i) => <li key={d.key} style={{ '--i': i }}><i style={{ background: d.color }} /><span>{tr(d.key)}</span><b>{d.percent}%</b></li>)}</ul>;
}

export function TransactionRow({ t, show, selected = false, refDate, chip, onOpen, accountLabel, timeOnly, afterBalances, tag = '' }) {
  const meta = `${timeOnly ? '' : `${relativeDay(t.date, refDate)}, `}${timeLabel(t.date)} • ${accountLabel || t.method || t.accountName}`;
  const cls = t.type === 'income' ? 'pos' : '';
  // A record with no exchange rate to the home currency shows its own amount and currency.
  const amountText = t.unconvertible ? signed(t.type, t.origAmount, t.origCurrency) : signed(t.type, t.amount, t.currency);
  const afterAccessible = show && Array.isArray(afterBalances) ? afterBalances.map(entry =>
    tr(entry.label) + ' ' + entry.accountName + ': ' + money(entry.value, entry.currency)).join('; ') : '';
  return <button type="button" className={`tx-row${isFresh(t.id) ? ' tx-fresh' : ''}`} aria-label={show ? `${t.merchant}, ${amountText}` : t.merchant} aria-description={afterAccessible || undefined} aria-current={selected || undefined} onClick={() => onOpen?.(t)}>
    <span className="tx-logo">
      <BrandLogo src={t.type === 'transfer' ? null : merchantLogoUrl(t.merchant)} className="tile tile-logo" size={44} />
      {(() => { const c = categoryOf(t.type === 'income' || t.type === 'transfer' ? t.type : t.categoryId || t.category); return <span className={`tx-cat-badge tone-${c.tone}`} title={tr(c.label)} aria-hidden="true"><Icon name={c.icon} size={11} strokeWidth={2.4} /></span>; })()}
    </span>
    <span className="tx-main"><strong dir="auto">{t.merchant}</strong><small>{tag && <em className="tx-auto-tag">{tag}</em>}{meta}</small></span>
    <span className="tx-side">
      <b className={cls}>{shown(show, amountText)}</b>
      {Array.isArray(afterBalances) && afterBalances.length > 0 && <span className="tx-after-balances">
        {afterBalances.map((entry, i) => <span key={i} className="tx-after-balance" title={tr(entry.label) + ' · ' + entry.accountName}>
          <span>{afterBalances.length > 1 ? entry.accountName : tr(entry.label)}:</span>
          <span className="tx-after-amount">{shown(show, money(entry.value, entry.currency))}</span>
        </span>)}
      </span>}
      {chip && <em className={'pill tone-' + chipTone(t)}>{tr(chipLabel(t))}</em>}
    </span>
  </button>;
}

/**
 * The account balance just before and just after one transaction (transaction details). `entries` come from
 * lib/transactionRunningBalances: one per affected account (both sides of a transfer; a linked debit card shows its
 * bank). Unknown results are absent, so nothing is shown for them. With balances hidden, values are masked and kept
 * out of the accessible text too.
 */
export function TransactionBalanceChange({ entries, show }) {
  const list = Array.isArray(entries) ? entries.filter(entry => Number.isFinite(entry?.before) && Number.isFinite(entry?.value)) : [];
  if (!list.length) return null;
  return <section className="tx-balance-change" aria-label={tr('Balance change')}>
    {list.map(entry => {
      const before = shown(show, money(entry.before, entry.currency));
      const after = shown(show, money(entry.value, entry.currency));
      const spoken = show ? `${entry.accountName}: ${tr(entry.beforeLabel || 'Balance before')} ${before}, ${tr(entry.label)} ${after}` : entry.accountName;
      return <div key={entry.accountId || entry.accountName} className="tx-balance-pair" role="group" aria-label={spoken}>
        <span className="tx-balance-account" aria-hidden="true">{entry.accountName}</span>
        <span className="tx-balance-values" aria-hidden="true">
          <span className="tx-balance-cell"><small>{tr(entry.beforeLabel || 'Balance before')}</small><b>{before}</b></span>
          <Icon name="arrow" size={14} className="tx-balance-arrow" />
          <span className="tx-balance-cell"><small>{tr(entry.label)}</small><b>{after}</b></span>
        </span>
      </div>;
    })}
  </section>;
}

export { BUCKETS };

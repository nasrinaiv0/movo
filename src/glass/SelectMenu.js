import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../components/Icon';
import { isTopBackLayer, pushBackLayer } from '../lib/backNavigation';
import { canAnimate } from '../lib/motion';
import { choose, hasAppleMenus, menuItems, nextItem, placeMenu, selectFor } from './menuModel';
import './SelectMenu.css';

const LEAVE_MS = 150;
const nameOf = select => select.getAttribute('aria-label') || [...(select.labels || [])].map(l => l.firstChild?.textContent?.trim()).find(Boolean) || undefined;

/** Mounted once in the app shell: a pointer press on any plain <select> opens this menu instead of the system's. */
export default function SelectMenus() {
  const mark = useRef(null);
  const [select, setSelect] = useState(null);
  useEffect(() => {
    const root = mark.current?.closest('.movo-app');
    if (!root || hasAppleMenus()) return undefined;
    const press = event => {
      const target = selectFor(event);
      if (!target) return;
      event.preventDefault(); // the system menu opens on this event
      target.focus({ preventScroll: true });
      setSelect(target);
    };
    root.addEventListener('mousedown', press);
    return () => root.removeEventListener('mousedown', press);
  }, []);
  const done = useCallback(() => setSelect(null), []);
  return <><span ref={mark} hidden />{select && <Menu key={select.id || nameOf(select)} select={select} onDone={done} />}</>;
}

function Menu({ select, onDone }) {
  const id = useId(), list = useRef(null), leaving = useRef(null);
  const [items] = useState(() => menuItems(select));
  const [at, setAt] = useState(() => items.findIndex(item => item.selected));
  const [place, setPlace] = useState(null);
  const [closing, setClosing] = useState(false);

  const close = useCallback(() => {
    if (leaving.current !== null) return;
    if (select.isConnected) select.focus({ preventScroll: true });
    if (!canAnimate()) { onDone(); return; }
    setClosing(true);
    leaving.current = setTimeout(onDone, LEAVE_MS);
  }, [select, onDone]);
  const pick = item => { if (leaving.current !== null || item.disabled) return; close(); if (select.isConnected) choose(select, item.index); };

  useLayoutEffect(() => {
    const view = window.visualViewport;
    setPlace(placeMenu(select.getBoundingClientRect(), list.current.scrollHeight, { top: view?.offsetTop || 0, width: view?.width || window.innerWidth, height: view?.height || window.innerHeight }));
    list.current.focus({ preventScroll: true });
  }, [select]);
  useLayoutEffect(() => { if (place) list.current.querySelector('[data-active]')?.scrollIntoView?.({ block: 'nearest' }); }, [place, at]);
  useEffect(() => {
    const release = pushBackLayer(close);
    const key = event => {
      if (!isTopBackLayer(release) || event.isComposing) return;
      const item = items[at];
      if (event.key === 'Escape' || event.key === 'Tab') close();
      else if ((event.key === 'Enter' || event.key === ' ') && item) pick(item);
      else {
        const next = event.metaKey || event.ctrlKey || event.altKey ? null : nextItem(items, at, event.key);
        if (next === null) return;
        setAt(next);
      }
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener('keydown', key, true);
    window.addEventListener('resize', close);
    return () => { release(); document.removeEventListener('keydown', key, true); window.removeEventListener('resize', close); };
  });
  useEffect(() => () => clearTimeout(leaving.current), []);

  return createPortal(<div className={`select-menu-layer${closing ? ' closing' : ''}`} data-no-edge-swipe="" onMouseDown={event => { event.stopPropagation(); if (event.target === event.currentTarget) { event.preventDefault(); close(); } }}>
    <div ref={list} className={`select-menu${closing ? ' closing' : ''}`} role="listbox" tabIndex={-1} aria-label={nameOf(select)} aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined}
      style={place ? { left: place.left, top: place.top, width: place.width, height: place.height, transformOrigin: place.origin } : { visibility: 'hidden' }}>
      {items.map((item, i) => (item.heading !== undefined
        ? <div key={i} className="select-menu-heading" role="presentation">{item.heading}</div>
        : <div key={i} id={`${id}-${i}`} className="select-menu-item" role="option" tabIndex={-1} aria-selected={item.selected} aria-disabled={item.disabled || undefined} data-active={i === at || undefined}
          onPointerMove={() => { if (i !== at && !item.disabled) setAt(i); }} onClick={() => pick(item)}>
          <span className="select-menu-check" aria-hidden="true">{item.selected && <Icon name="check" size={16} />}</span><span>{item.label}</span>
        </div>))}
    </div>
  </div>, select.closest('.movo-app') || document.body);
}

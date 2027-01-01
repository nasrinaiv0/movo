import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon';
import { MovoMark } from './MovoLogo';
import { categoryOf } from '../lib/categories';
import { relativeDay, shown, signed } from '../lib/format';
import { t as tr } from '../lib/i18n';
import { isTopBackLayer, pushBackLayer } from '../lib/backNavigation';
import { canAnimate } from '../lib/motion';
import { openSearchGlass } from '../lib/nativeSheetGlass';
import { lockPageScroll } from '../lib/scrollLock';
import { nativePlatform } from '../lib/platform';

const LIMIT = 40;
/* Amounts are only searchable while balances are visible, so a hidden balance can't be probed by typing numbers. */
const haystack = (t, show) => [t.merchant, t.category, t.subcategory, t.accountName, t.type, t.note, show ? String(t.amount) : ''].filter(Boolean).join(' ').toLowerCase();

/** Wraps each matched term in <mark> so people see why a row matched. */
function SearchResultIcon({ transaction }) {
  const category = categoryOf(transaction.type === 'income' || transaction.type === 'transfer' ? transaction.type : transaction.categoryId || transaction.category);
  return <span className={`search-result-icon tone-${category.tone}`} aria-hidden="true">
    <MovoMark size={21} />
    <span className={`search-result-category tone-${category.tone}`}><Icon name={category.icon} size={11} strokeWidth={2.2} /></span>
  </span>;
}

function Highlight({ text = '', terms }) {
  if (!terms.length) return text;
  const lower = text.toLowerCase(); const marks = new Array(text.length).fill(false);
  terms.forEach((term) => { let at = lower.indexOf(term); while (at !== -1) { marks.fill(true, at, at + term.length); at = lower.indexOf(term, at + term.length); } });
  const out = []; let start = 0;
  for (let i = 1; i <= text.length; i += 1) {
    if (i === text.length || marks[i] !== marks[start]) {
      const part = text.slice(start, i);
      out.push(marks[start] ? <mark key={start}>{part}</mark> : part);
      start = i;
    }
  }
  return out;
}

/** Search bar that grows out of the header's search icon; results update on every keystroke. */
export default function SearchOverlay({ txs, show, refDate, opener, onOpen, onClose }) {
  // Full-screen overlay: the page underneath stays still while it is open.
  useEffect(() => lockPageScroll(), []);
  const [query, setQuery] = useState('');
  const [closing, setClosing] = useState(false);
  const dialogRef = useRef(null);
  const inputRef = useRef(null);
  const closeTimer = useRef(null);
  useEffect(() => {
    if (closing) return;
    const overlay = dialogRef.current;
    return openSearchGlass({ overlay, bar: overlay.querySelector('.search-bar') });
  }, [closing]);
  // Filtering follows the typed text a beat behind, so typing stays instant even over thousands of records.
  const deferredQuery = useDeferredValue(query);
  const terms = useMemo(() => deferredQuery.trim().toLowerCase().split(/\s+/).filter(Boolean), [deferredQuery]);
  const results = useMemo(() => {
    if (!terms.length) return txs.slice(0, 6);
    return txs.filter((t) => { const h = haystack(t, show); return terms.every((term) => h.includes(term)); });
  }, [txs, terms, show]);

  const close = (after) => {
    if (closeTimer.current !== null) return;
    const finish = () => {
      // The result details sheet captures the focused element when it opens.
      if (opener?.isConnected) opener.focus({ preventScroll: true });
      onClose();
      after?.();
    };
    if (!canAnimate()) { finish(); return; }
    setClosing(true);
    closeTimer.current = setTimeout(finish, 180);
  };
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const dialog = dialogRef.current;
    const input = inputRef.current;
    input.focus({ preventScroll: true });
    const onKey = (event) => {
      if (!isTopBackLayer(leaveBackLayer) || event.defaultPrevented || event.isComposing) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
      }
      if (event.key !== 'Tab') return;
      const controls = Array.from(dialog.querySelectorAll('input[type="search"], button:not([disabled])')).filter(control => control.tabIndex >= 0);
      const active = document.activeElement;
      const last = controls[controls.length - 1];
      const outside = !controls.includes(active);
      if (outside || active === (event.shiftKey ? input : last)) {
        event.preventDefault();
        (event.shiftKey ? last : input).focus();
      }
    };
    const leaveBackLayer = pushBackLayer(() => closeRef.current());
    document.addEventListener('keydown', onKey);
    return () => {
      leaveBackLayer();
      document.removeEventListener('keydown', onKey);
      clearTimeout(closeTimer.current);
    };
  }, []);

  return <div ref={dialogRef} className={`search-overlay${closing ? ' closing' : ''}`} role="dialog" aria-modal="true" aria-label={tr('Search transactions')}>
    <button type="button" className="search-scrim" data-lg-ignore="" aria-label={tr('Close search')} tabIndex={-1} onClick={() => close()} />
    <div className="search-panel">
      <div className="search-top">
        {nativePlatform() === 'android' && <svg className="search-arc" viewBox="-48 -48 396 96" preserveAspectRatio="none"
          aria-hidden="true" focusable="false" data-lg-ignore="">
          <path d="M-48 48 C150 72 150 -38.4 348 -48" fill="none" stroke="currentColor" strokeWidth="28.8" />
        </svg>}
        <div className="search-bar">
          <label>
            <Icon name="search" size={18} />
            <input ref={inputRef} type="search" enterKeyHint="search" autoComplete="off" spellCheck="false" aria-label={tr('Filter transactions')} placeholder={tr('Search transactions')} value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          {query && <button type="button" className="search-clear" aria-label={tr('Clear search')} onClick={() => { setQuery(''); inputRef.current?.focus(); }}><span><Icon name="close" size={13} strokeWidth={2.4} /></span></button>}
        </div>
        <button type="button" className="search-cancel" onClick={() => close()}>{tr('Cancel')}</button>
      </div>
      <div className="search-results" aria-live="polite">
        <p className="search-caption">{terms.length ? (results.length === 1 ? tr('1 result') : tr('{n} results', { n: results.length })) : tr('Recent')}</p>
        {terms.length > 0 && !results.length && <div className="search-empty"><Icon name="search" size={22} /><p>{tr('No transactions match “{query}”', { query: query.trim() })}</p></div>}
        {results.slice(0, LIMIT).map((t, i) => <button type="button" key={t.id} className="search-row" style={{ '--i': Math.min(i, 8) }} onClick={() => close(() => onOpen(t))}>
          <SearchResultIcon transaction={t} />
          <span className="search-main"><strong><Highlight text={t.merchant} terms={terms} /></strong><small><Highlight text={`${tr(t.category || 'Other')} · ${t.accountName || t.method || ''}`} terms={terms} /> · {relativeDay(t.date, refDate)}</small></span>
          <b className={t.type === 'income' ? 'pos' : ''}>{shown(show, signed(t.type, t.amount, t.currency))}</b>
        </button>)}
        {results.length > LIMIT && <p className="search-caption">{tr('Keep typing to narrow {n} more', { n: results.length - LIMIT })}</p>}
      </div>
    </div>
  </div>;
}

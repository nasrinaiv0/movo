import './MarketLayout.css';
import { quoteDigits } from './quotePrecision';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import Icon from '../components/Icon';
import MarketChart from '../components/MarketChart';
import { SubHeader } from '../components/ui';
import { periodChange } from '../lib/marketChart';
import { useMarketEntrance } from '../lib/useMarketEntrance';
import { CURRENCIES, currencyName, formatCurrency, rateBetween, isRateStale, fetchRateHistory } from '../lib/fx';
import { t as tr } from '../lib/i18n';
import { canAnimate } from '../lib/motion';
import './ExchangeRates.css';
import './MarketScreens.css';
import { getFormatLocale } from '../lib/format';

function positiveRate(from, to, rates) {
  const rate = rateBetween(from, to, rates);
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}

function referenceAmount(value, code, locale) {
  if (!Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 1 || value === 0) return formatCurrency(value, code, locale);
  return new Intl.NumberFormat(locale, { style: 'currency', currency: code, ...quoteDigits(value) }).format(value);
}

/** Four decimals are enough for a rate above one; smaller rates keep every digit that matters. */
function listRate(value, locale) {
  return new Intl.NumberFormat(locale, value >= 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 4 } : quoteDigits(value)).format(value);
}

function currencySymbol(code, locale) {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' })
      .formatToParts(0).find(part => part.type === 'currency').value.replace(/^.{3,}$/u, text => text.match(/\p{Sc}/u)?.[0] || text);
  } catch { return code; }
}

/** The phone's own currency list behind a compact label, so the code stays readable at any width. */
function CurrencyPicker({ caption, label, value, onChange, options, locale }) {
  return <label className="fx-pick">
    <span className="fx-coin" aria-hidden="true">{currencySymbol(value, locale)}</span>
    <span className="fx-pick-copy"><small>{caption}</small><strong dir="ltr">{value}<Icon name="chevron" size={13} /></strong><small aria-hidden="true">{currencyName(value, locale)}</small></span>
    <select dir="ltr" aria-label={label} value={value} onChange={event => onChange(event.target.value)}>{options}</select>
  </label>;
}

const DEFAULT_PAIRS = ['USD:PHP', 'EUR:PHP', 'SGD:PHP', 'JPY:PHP', 'GBP:PHP', 'AUD:PHP'];
const HISTORY_RANGES = ['1W', '1M', '3M', '1Y'];
const stamp = (value) => {
  if (!value) return tr('Not available');
  try { return new Intl.DateTimeFormat(getFormatLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)); } catch { return new Date(value).toLocaleString(getFormatLocale()); }
};

export default function ExchangeRates({ c }) {
  const base = c.base || c.prefs?.currency || 'PHP';
  const locale = c.lang?.locale || 'en-PH';
  const inputId = useId();
  const converterHeading = useRef(null);
  const fx = c.fx || { rates: { USD: 1 }, live: false, at: 0, fetched: 0 };
  const [amount, setAmount] = useState('1');
  const [from, setFrom] = useState(base === 'USD' ? 'PHP' : 'USD');
  const [to, setTo] = useState(base);
  const [pairSearch, setPairSearch] = useState('');
  const [currencySearch, setCurrencySearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pairNotice, setPairNotice] = useState('');
  const [finding, setFinding] = useState(false);
  const [turns, setTurns] = useState(0);
  const enter = useMarketEntrance();
  const [historyRange, setHistoryRange] = useState('1M');
  const [historyResult, setHistoryResult] = useState(null);

  useEffect(() => { setTo(base); setFrom(current => current === base ? (base === 'USD' ? 'PHP' : 'USD') : current); }, [base]);
  useEffect(() => {
    let active = true;
    const checkRates = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      c.refreshFx?.(false).catch(() => { if (active) setError(tr('Could not refresh exchange rates. Showing the last saved rates.')); });
    };
    checkRates();
    const onVisibility = () => { if (document.visibilityState === 'visible') checkRates(); };
    document.addEventListener('visibilitychange', onVisibility);
    const timer = window.setInterval(checkRates, 6 * 60 * 60 * 1000);
    return () => { active = false; document.removeEventListener('visibilitychange', onVisibility); window.clearInterval(timer); };
  }, [c.refreshFx]);

  const rate = positiveRate(from, to, fx.rates);
  const currencyQuery = currencySearch.trim().toLowerCase();
  const currencyOptions = CURRENCIES.filter(code => code === from || code === to || `${code} ${currencyName(code, locale)}`.toLowerCase().includes(currencyQuery));
  const parsedAmount = amount.trim() === '' ? 0 : Number(amount);
  const validAmount = Number.isFinite(parsedAmount) && parsedAmount >= 0;
  const converted = validAmount && rate !== null ? parsedAmount * rate : null;
  const tracked = Array.isArray(c.prefs?.fxPairs) ? c.prefs.fxPairs : DEFAULT_PAIRS;
  const pairs = useMemo(() => tracked.filter((pair) => {
    if (typeof pair !== 'string') return false;
    const [a, b] = pair.split(':');
    return CURRENCIES.includes(a) && CURRENCIES.includes(b) && `${a} ${b} ${currencyName(a, locale)} ${currencyName(b, locale)}`.toLowerCase().includes(pairSearch.trim().toLowerCase());
  }), [tracked, pairSearch, locale]);
  const historyKey = `${from}:${to}:${historyRange}`;
  useEffect(() => {
    if (from === to) return undefined;
    let active = true;
    fetchRateHistory(from, to, historyRange).then(result => {
      if (active) setHistoryResult({ key: historyKey, points: result.points });
    }).catch(() => {
      if (active) setHistoryResult({ key: historyKey, failed: true });
    });
    return () => { active = false; };
  }, [from, to, historyRange, historyKey]);

  const history = historyResult?.key === historyKey ? historyResult : null;
  const historyLoading = from !== to && !history;
  const historyError = from === to ? tr('Choose two different currencies to view historical rates.')
    : history?.failed ? tr('Historical rates are not available for this currency pair right now.') : '';
  const historyPoints = useMemo(() => (history?.points || []).map(point => ({ date: point.date, value: point.rate })), [history]);
  const change = periodChange(historyPoints);

  const timestamp = fx.at && Number.isFinite(new Date(fx.at).getTime()) ? new Date(fx.at).toISOString() : null;
  const updatedAt = timestamp ? stamp(fx.at) : tr('No provider update yet');
  const stale = !timestamp || isRateStale(fx);
  const liveLabel = fx.live ? (stale ? tr('Provider data may be stale') : tr('Latest provider reference rate')) : tr('Indicative estimates · not live');

  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true); setError(''); setNotice('');
    try {
      const result = await c.refreshFx?.(true);
      if (result?.live && !isRateStale(result)) setNotice(tr('Exchange rates refreshed.'));
      else setNotice(tr('Showing the latest available rates.'));
    } catch {
      setError(tr('Could not reach the exchange-rate provider. Your saved rates are unchanged.'));
    } finally { setRefreshing(false); }
  };
  const addPair = () => {
    const key = `${from}:${to}`;
    if (from === to) { setPairNotice(tr('Choose two different currencies.')); return; }
    if (tracked.includes(key)) { setPairNotice(tr('This pair is already in your list.')); return; }
    c.setPref?.('fxPairs', [...tracked, key]);
    setPairNotice(tr('Currency pair added.'));
  };
  const removePair = (key) => c.setPref?.('fxPairs', tracked.filter(pair => pair !== key));
  const swap = () => { setFrom(to); setTo(from); setTurns(count => count + 1); };
  const choosePair = (a, b) => {
    setFrom(a); setTo(b);
    const heading = converterHeading.current;
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView?.({ block: 'start', behavior: canAnimate() ? 'smooth' : 'auto' });
  };
  const options = currencyOptions.map(code => <option key={code} value={code}>{code} · {currencyName(code, locale)}</option>);

  const received = converted === null ? '—' : referenceAmount(converted, to, locale);

  return <>
    <SubHeader title={tr('Exchange rates')} className="market-header" onBack={() => c.go('Menu')} right={<button type="button" className="round-button" aria-label={tr('Refresh exchange rates')} onClick={refresh} disabled={refreshing} aria-busy={refreshing}><span className={`mk-refresh${refreshing ? ' is-turning' : ''}`}><Icon name="refresh" size={19} /></span></button>} />
    <section className="fx-converter" aria-label={tr('Currency converter')}>
      <div className="card fx-card" {...enter(0)}>
        <div className="fx-section-heading">
          <h2 ref={converterHeading} tabIndex={-1}>{tr('Currency converter')}</h2>
          <button type="button" className="mk-quiet-button" aria-expanded={finding} aria-label={tr('Search available currencies')}
            onClick={() => { setFinding(open => !open); setCurrencySearch(''); }}><Icon name={finding ? 'close' : 'search'} size={18} /></button>
        </div>
        {finding && <label className="mk-search fx-currency-search"><Icon name="search" size={16} /><input autoFocus value={currencySearch} onChange={e => setCurrencySearch(e.target.value)} placeholder={tr('Search currencies or codes')} aria-label={tr('Search currencies or codes')} /></label>}
        <div className="fx-board">
          <div className="fx-currency-selectors fx-amounts">
            <div className="fx-line">
              <CurrencyPicker caption={tr('You send')} label={tr('From currency')} value={from} onChange={setFrom} options={options} locale={locale} />
              <input id={inputId} className="fx-amount" aria-label={tr('Amount to convert')} aria-invalid={!validAmount || undefined} inputMode="decimal" type="number" min="0" step="any"
                data-length={amount.length > 14 ? 'longest' : amount.length > 9 ? 'long' : undefined} value={amount} onChange={e => setAmount(e.target.value)} />
            </div>
            <div className="fx-line is-result">
              <CurrencyPicker caption={tr('You receive')} label={tr('To currency')} value={to} onChange={setTo} options={options} locale={locale} />
              <output className="fx-amount fx-output" htmlFor={inputId} aria-label={tr('You receive')} data-length={received.length > 14 ? 'longest' : received.length > 8 ? 'long' : undefined}><span key={`${from}:${to}`}>{received}</span></output>
            </div>
          </div>
          <button type="button" className="fx-swap" onClick={swap} aria-label={tr('Swap currencies')}><span style={{ transform: `rotate(${90 + turns * 180}deg)` }}><Icon name="transfer" size={20} /></span></button>
        </div>
        {!validAmount && <p className="fx-error" role="alert">{tr('Enter a valid amount of zero or more.')}</p>}
        <p className="fx-swap-row"><strong key={`${from}:${to}`} dir="auto">{rate === null ? tr('Rate unavailable') : `1 ${from} = ${referenceAmount(rate, to, locale)}`}</strong></p>
        <p className={`fx-status ${fx.live && !stale ? 'is-live' : 'is-stale'}`}><i aria-hidden="true" /><span>{liveLabel}{timestamp && <> · <time dateTime={timestamp}>{updatedAt}</time></>}</span></p>
        {error && <p className="fx-error" role="alert">{error}</p>}
        {notice && <p className="fx-notice" role="status">{notice}</p>}
      </div>

      <section className="card fx-card fx-history" aria-busy={historyLoading} {...enter(1)}>
        <div className="fx-section-heading"><h3>{tr('{from} to {to}', { from, to })}</h3>
          {change !== null && <strong dir="ltr" className={`mk-move fx-history-change ${change >= 0 ? 'up' : 'down'}`}>{change > 0 ? '+' : ''}{change.toFixed(2)}%</strong>}
        </div>
        <MarketChart key={historyKey} className="fx-history-chart" points={historyPoints} locale={locale} busy={historyLoading}
          label={tr('{from} to {to} historical exchange rate chart', { from, to })} formatValue={value => referenceAmount(value, to, locale)}
          message={historyLoading ? tr('Loading historical rates…') : historyError || (historyPoints.length < 2 ? tr('No historical observations for this period.') : '')} />
        <div className="mk-seg fx-history-ranges" role="group" aria-label={tr('Historical rate range')} style={{ '--n': HISTORY_RANGES.length, '--i': HISTORY_RANGES.indexOf(historyRange) }}>
          {HISTORY_RANGES.map(range => <button key={range} type="button" aria-pressed={historyRange === range} onClick={() => setHistoryRange(range)}>{tr(range)}</button>)}
        </div>
        <small className="fx-history-source">{tr('Historical daily reference data: Frankfurter. Non-business days may have no observation.')}</small>
      </section>
    </section>

    <section className="fx-market-section" {...enter(2)}>
      <div className="mk-title"><h2>{tr('Tracked pairs')}</h2><button type="button" className="mk-text-button" onClick={addPair}><Icon name="plus" size={16} />{tr('Add pair')}</button></div>
      {pairNotice && <p className="fx-notice" role="status">{pairNotice}</p>}
      <div className="card mk-list">
        <label className="mk-search fx-search"><Icon name="search" size={17} /><input value={pairSearch} onChange={e => setPairSearch(e.target.value)} placeholder={tr('Search currencies or codes')} aria-label={tr('Search tracked currency pairs')} /></label>
        <div className="fx-pair-list">
          {pairs.map((key) => {
            const [a, b] = key.split(':');
            const value = positiveRate(a, b, fx.rates);
            return <article className="fx-pair-card" key={key}>
              <button type="button" className="fx-pair-main" onClick={() => choosePair(a, b)}>
                <span className="fx-coin" aria-hidden="true">{currencySymbol(a, locale)}</span>
                <span className="fx-pair-codes"><strong>{a}<i>/</i>{b}</strong><small>{currencyName(a, locale)}<span className="fx-quote-name"> / {currencyName(b, locale)}</span></small></span>
                <span className="fx-pair-value">{value === null ? '—' : listRate(value, locale)}<small>{tr('per 1 {code}', { code: a })}</small></span>
              </button>
              <button type="button" className="mk-quiet-button fx-remove-pair" aria-label={tr('Remove {pair}', { pair: key })} onClick={() => removePair(key)}><Icon name="close" size={16} /></button>
            </article>;
          })}
          {!pairs.length && <p className="fx-empty">{tr('No matching currency pairs. Add a pair using the converter above.')}</p>}
        </div>
      </div>
    </section>

    <section className="mk-footnote fx-provider-note">
      <strong>{tr('Rate source & update time')}</strong>
      <p>{!fx.live ? liveLabel : tr('Source: ExchangeRate-API reference rates. Last provider update: {date}.', { date: updatedAt })}</p>
      <p>{tr('Reference rates are indicative and may differ from the rate offered by your bank, card network or money-transfer provider.')}</p>
      <p>{tr('MOVO checks for newer data when you open this screen and periodically while it is open. The free reference feed is not a tick-by-tick market quote.')}</p>
    </section>
  </>;
}

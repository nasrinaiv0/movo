import './MarketLayout.css';
import { quoteDigits } from './quotePrecision';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import Icon from '../components/Icon';
import { SubHeader } from '../components/ui';
import { CURRENCIES, currencyName, formatCurrency, rateBetween, isRateStale, fetchRateHistory } from '../lib/fx';
import { t as tr } from '../lib/i18n';
import { canAnimate } from '../lib/motion';
import './ExchangeRates.css';

function positiveRate(from, to, rates) {
  const rate = rateBetween(from, to, rates);
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}

function referenceAmount(value, code, locale) {
  if (!Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 1 || value === 0) return formatCurrency(value, code, locale);
  return new Intl.NumberFormat(locale, { style: 'currency', currency: code, ...quoteDigits(value) }).format(value);
}

const DEFAULT_PAIRS = ['USD:PHP', 'EUR:PHP', 'SGD:PHP', 'JPY:PHP', 'GBP:PHP', 'AUD:PHP'];
const HISTORY_RANGES = ['1W', '1M', '3M', '1Y'];
const stamp = (value) => {
  if (!value) return tr('Not available');
  try { return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)); } catch { return new Date(value).toLocaleString(); }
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
  const historyPoints = history?.points || [];
  const historyValues = historyPoints.map(point => point.rate);
  const historyMin = historyValues.length ? Math.min(...historyValues) : 0;
  const historyMax = historyValues.length ? Math.max(...historyValues) : 0;
  const historySpan = historyMax - historyMin || 1;
  const historyPath = historyValues.map((value, index) => {
    const x = 8 + (index / Math.max(1, historyValues.length - 1)) * 304;
    const y = 96 - ((value - historyMin) / historySpan) * 80;
    return `${index ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');
  const periodChange = historyValues.length > 1 && historyValues[0] > 0
    ? ((historyValues[historyValues.length - 1] - historyValues[0]) / historyValues[0]) * 100 : null;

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
    if (from === to) { setNotice(tr('Choose two different currencies.')); return; }
    if (tracked.includes(key)) { setNotice(tr('This pair is already in your list.')); return; }
    c.setPref?.('fxPairs', [...tracked, key]);
    setNotice(tr('Currency pair added.'));
  };
  const removePair = (key) => c.setPref?.('fxPairs', tracked.filter(pair => pair !== key));
  const swap = () => { setFrom(to); setTo(from); };
  const choosePair = (a, b) => {
    setFrom(a); setTo(b);
    const heading = converterHeading.current;
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView?.({ block: 'start', behavior: canAnimate() ? 'smooth' : 'auto' });
  };
  const options = currencyOptions.map(code => <option key={code} value={code}>{code} · {currencyName(code, locale)}</option>);

  return <>
    <SubHeader title={tr('Exchange rates')} onBack={() => c.go('Menu')} right={<button type="button" className="round-button" aria-label={tr('Refresh exchange rates')} onClick={refresh} disabled={refreshing}><Icon name="refresh" size={19} /></button>} />
    <section className="card fx-converter" aria-label={tr('Currency converter')}>
      <div className="fx-section-heading"><h2 ref={converterHeading} tabIndex={-1}>{tr('Currency converter')}</h2><span className={`fx-status ${fx.live && !stale ? 'is-live' : 'is-stale'}`}><i aria-hidden="true" />{liveLabel}</span></div>
      <label className="fx-currency-search"><Icon name="search" size={16} /><input value={currencySearch} onChange={e => setCurrencySearch(e.target.value)} placeholder={tr('Search currencies or codes')} aria-label={tr('Search available currencies')} /></label>
      <div className="fx-currency-selectors">
        <label className="fx-field"><span>{tr('From currency')}</span><select dir="ltr" aria-label={tr('From currency')} value={from} onChange={e => setFrom(e.target.value)}>{options}</select></label>
        <label className="fx-field"><span>{tr('To currency')}</span><select dir="ltr" aria-label={tr('To currency')} value={to} onChange={e => setTo(e.target.value)}>{options}</select></label>
      </div>
      <div className="fx-amounts">
        <label className="fx-field"><span>{tr('You send')}</span><input id={inputId} aria-label={tr('Amount to convert')} inputMode="decimal" type="number" min="0" step="any" value={amount} onChange={e => setAmount(e.target.value)} /></label>
        <div className="fx-field fx-result"><span>{tr('You receive')}</span><output className="fx-output" htmlFor={inputId} aria-label={tr('You receive')}>{converted === null ? '—' : referenceAmount(converted, to, locale)}</output></div>
      </div>
      {timestamp && <time dateTime={timestamp}>{updatedAt}</time>}
      <div className="fx-swap-row"><span dir="auto">{rate === null ? tr('Rate unavailable') : `1 ${from} = ${referenceAmount(rate, to, locale)}`}</span><button type="button" className="fx-swap" onClick={swap} aria-label={tr('Swap currencies')}><Icon name="refresh" size={17} />{tr('Swap')}</button></div>
      {!validAmount && <p className="fx-error" role="alert">{tr('Enter a valid amount of zero or more.')}</p>}
      <section className="fx-history" aria-busy={historyLoading}>
        <div className="fx-section-title"><div><span className="fx-kicker">{tr('HISTORICAL REFERENCE RATES')}</span><h3>{tr('{from} to {to}', { from, to })}</h3></div>
          {periodChange !== null && <strong dir="ltr" className={`fx-history-change ${periodChange >= 0 ? 'positive' : 'negative'}`}>{periodChange >= 0 ? '+' : ''}{periodChange.toFixed(2)}%</strong>}
        </div>
        <div className="fx-history-ranges" role="group" aria-label={tr('Historical rate range')}>
          {HISTORY_RANGES.map(range => <button key={range} type="button" aria-pressed={historyRange === range} onClick={() => setHistoryRange(range)}>{tr(range)}</button>)}
        </div>
        {historyLoading ? <p className="fx-empty" role="status">{tr('Loading historical rates…')}</p>
          : historyError ? <p className="fx-empty" role="status">{historyError}</p>
            : historyPoints.length ? <>
              <div className="fx-history-chart"><svg viewBox="0 0 320 112" role="img" aria-label={tr('{from} to {to} historical exchange rate chart', { from, to })}><path d={historyPath} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg></div>
              <div className="fx-history-range"><span>{historyPoints[0].date}</span><strong>{new Intl.NumberFormat(locale, quoteDigits(historyValues[historyValues.length - 1])).format(historyValues[historyValues.length - 1])} {to}</strong><span>{historyPoints[historyPoints.length - 1].date}</span></div>
              <small className="fx-history-source">{tr('Historical daily reference data: Frankfurter. Non-business days may have no observation.')}</small>
            </> : <p className="fx-empty">{tr('No historical observations for this period.')}</p>}
      </section>

      <p className="fx-footnote">{tr('Reference rates are indicative and may differ from the rate offered by your bank, card network or money-transfer provider.')}</p>
    </section>

    <section className="fx-market-section">
      <div className="fx-section-title"><div><span className="fx-kicker">{tr('YOUR CURRENCY WATCHLIST')}</span><h2>{tr('Tracked pairs')}</h2></div><button type="button" className="fx-add-pair" onClick={addPair}><Icon name="plus" size={15} />{tr('Add pair')}</button></div>
      <label className="fx-search"><Icon name="search" size={17} /><input value={pairSearch} onChange={e => setPairSearch(e.target.value)} placeholder={tr('Search currencies or codes')} aria-label={tr('Search tracked currency pairs')} /></label>
      <div className="fx-pair-list">
        {pairs.map((key) => {
          const [a, b] = key.split(':');
          const value = positiveRate(a, b, fx.rates);
          return <article className="card fx-pair-card" key={key}>
            <button type="button" className="fx-pair-main" onClick={() => choosePair(a, b)}>
              <span className="fx-pair-codes"><strong>{a}<i>/</i>{b}</strong><small>{currencyName(a, locale)} / {currencyName(b, locale)}</small></span>
              <span className="fx-pair-value">{value === null ? '—' : new Intl.NumberFormat(locale, quoteDigits(value)).format(value)}<small>{tr('per 1 {code}', { code: a })}</small></span>
            </button>
            <button type="button" className="fx-remove-pair" aria-label={tr('Remove {pair}', { pair: key })} onClick={() => removePair(key)}><Icon name="close" size={16} /></button>
          </article>;
        })}
        {!pairs.length && <p className="fx-empty">{tr('No matching currency pairs. Add a pair using the converter above.')}</p>}
      </div>
    </section>

    <section className="fx-provider-note card">
      <span className="fx-provider-icon"><Icon name="clock" size={18} /></span>
      <div><strong>{tr('Rate source & update time')}</strong><p>{!fx.live ? liveLabel : tr('Source: ExchangeRate-API reference rates. Last provider update: {date}.', { date: updatedAt })}</p><small>{tr('MOVO checks for newer data when you open this screen and periodically while it is open. The free reference feed is not a tick-by-tick market quote.')}</small></div>
    </section>
    {error && <p className="fx-error" role="alert">{error}</p>}
    {notice && <p className="fx-notice" role="status">{notice}</p>}
  </>;
}

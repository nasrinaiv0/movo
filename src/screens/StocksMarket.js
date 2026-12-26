import './MarketLayout.css';
import { quoteDigits } from './quotePrecision';
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import Icon from '../components/Icon';
import MarketChart from '../components/MarketChart';
import MarketNotice, { moveTone } from '../components/MarketNotice';
import StockPriceFrame from '../components/StockPriceFrame';
import { SubHeader } from '../components/ui';
import { useMarketDetail } from '../lib/useMarketDetail';
import { useMarketEntrance } from '../lib/useMarketEntrance';
import { t as tr } from '../lib/i18n';
import { isStockFeedDisabled, loadStockHistory, loadStockQuote, onStockFeedDisabled, searchStocks } from '../lib/stocks';
import { chartPage, priceChartUrl, priceListHeight, priceListUrl } from '../lib/stockChart';
import { useStockListings } from '../lib/useStockListings';
import { isNativeApp } from '../lib/platform';
import { createPrivateStockFeed, isPrivateStockKey, supportsPrivateStockFeed } from '../lib/privateStockFeed';
import { TOP_GLOBAL_STOCKS, TOP_GLOBAL_STOCKS_SNAPSHOT, TOP_GLOBAL_STOCKS_SOURCE } from '../data/topGlobalStocks';
import './StocksMarket.css';
import './MarketScreens.css';
import { getFormatLocale } from '../lib/format';

const money = (v, c = 'USD') =>
  Number.isFinite(v)
    ? new Intl.NumberFormat(getFormatLocale(), { style: 'currency', currency: c, ...quoteDigits(v) }).format(v)
    : '—';

const withSource = data => ({ ...data.quote, provider: data.provider, stale: data.stale });

const FEED_OFF = 'stocks_provider_not_configured';
const listedName = symbol => TOP_GLOBAL_STOCKS.find(row => row.symbol === symbol)?.name;
const companyName = item => item.name || listedName(item.symbol) || item.symbol;
const CHART_HEIGHT = 380;

const logoDomain = symbol => {
  const match = TOP_GLOBAL_STOCKS.find(item => item.symbol === symbol);
  const extra = { GOOGL: 'google.com', SONY: 'sony.com', NVO: 'novonordisk.com', ADBE: 'adobe.com' };
  return match?.domain || extra[String(symbol).split(':')[0]] || '';
};

/** A ticker reads left to right in every language: 2222.SR, never SR.2222. */
function Ticker({ children }) {
  return <bdi dir="ltr">{children}</bdi>;
}

export function StockLogo({ symbol }) {
  const domain = logoDomain(symbol);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [domain]);
  return domain && !failed ? (
    <img
      className="stock-logo"
      src={'https://www.google.com/s2/favicons?domain=' + domain + '&sz=128'}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  ) : (
    <span className="stock-logo stock-logo-fallback" aria-hidden="true">{String(symbol || '').slice(0, 2)}</span>
  );
}

export function formatStocksLastUpdate(iso, locale) {
  if (!iso || !Number.isFinite(new Date(iso).getTime())) return tr('Awaiting market data');
  return new Intl.DateTimeFormat(locale || undefined, {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  }).format(new Date(iso));
}

// Load only the rows the user actually views. Provider calls use one credit per
// symbol; a small queue prevents a 100-stock burst on opening the directory.
const globalQuotePending = new Map();
const globalQuoteQueue = [];
let globalQuoteActive = 0;
function drainGlobalQuotes() {
  while (globalQuoteActive < 2 && globalQuoteQueue.length) {
    const task = globalQuoteQueue.shift();
    globalQuoteActive += 1;
    Promise.resolve().then(() => loadStockQuote(task.symbol)).then(
      data => task.resolve(data),
      () => task.resolve(null)
    ).finally(() => {
      globalQuoteActive -= 1;
      drainGlobalQuotes();
    });
  }
}
export function queuedGlobalStockQuote(symbol) {
  // Share queued work only. The feed owns the cache and can revoke its prices.
  const previous = globalQuotePending.get(symbol);
  if (previous) return previous;
  const pending = new Promise(resolve => {
    globalQuoteQueue.push({ symbol, resolve });
    drainGlobalQuotes();
  }).finally(() => {
    if (globalQuotePending.get(symbol) === pending) globalQuotePending.delete(symbol);
  });
  globalQuotePending.set(symbol, pending);
  return pending;
}
export function formatStockMove(change) {
  return Number.isFinite(change) ? (change > 0 ? '+' : '') + change.toFixed(2) + '%' : '—';
}
export function formatLicensedQuotePrice(value, currency) {
  if (!Number.isFinite(value)) return '—';
  const code = typeof currency === 'string' ? currency.trim().toUpperCase() : '';
  if (code && /^[A-Z]{3}$/.test(code)) {
    try { return money(value, code); } catch { /* Provider supplied an invalid currency. */ }
  }
  // Unknown quote currency: never invent a dollar or peso symbol.
  return new Intl.NumberFormat(getFormatLocale(), { minimumFractionDigits: 2, ...quoteDigits(value) }).format(value);
}


export function GlobalStockPrice({ symbol, onQuote, unlisted = false, disabled = false }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  const [quote, setQuote] = useState(null);
  useEffect(() => {
    if (disabled || unlisted || typeof IntersectionObserver === 'undefined') return;
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: [64, 0].map(n => n + 'px').join(' ') });
    observer.observe(element);
    return () => observer.disconnect();
  }, [symbol, unlisted, disabled]);
  useEffect(() => {
    if (!visible || unlisted || disabled) return;
    let live = true;
    queuedGlobalStockQuote(symbol).then(data => {
      if (!live) return;
      if (data?.quote && Number.isFinite(data.quote.price)) {
        setQuote(data.quote);
        onQuote?.(data);
      }
    });
    return () => { live = false; };
  }, [symbol, visible, onQuote, unlisted, disabled]);
  const valid = Number.isFinite(quote?.price);
  const delta = Number.isFinite(quote?.changePercent) ? quote.changePercent : null;
  const value = valid ? formatLicensedQuotePrice(quote.price, quote.currency) : '—';
  return <span ref={ref} className={'stock-global-price' + (valid || unlisted ? '' : ' is-waiting')} aria-label={unlisted ? tr('Not publicly listed') : valid ? tr('Price {amount}, daily change {change}', {amount: value, change: formatStockMove(delta)}) : tr('Price unavailable')}>
    <strong title={valid ? value : undefined}>{unlisted ? tr('Private') : value}</strong>
    <small className={moveTone(delta)}>
      {formatStockMove(delta)}
    </small>
  </span>;
}

function stockError(code) {
  if (code === 'private_stock_key_rejected') return tr('Market Data rejected this key. Check it in your provider dashboard.');
  if (code === 'private_stock_access_restricted') return tr('Market Data restricted this request. Check your account and data access.');
  if (code === 'private_stock_rate_limit') return tr('Market Data has reached its request limit. Try again later.');
  if (code === FEED_OFF) return tr('Stock prices are not available in MOVO yet. You can still search companies and keep a watchlist.');
  return tr('Stock quotes are temporarily unavailable.');
}

function StockDataConnection({ connected, onConnect, onDisconnect }) {
  const inputId = useId();
  const field = useRef(null);
  const [invalid, setInvalid] = useState(false);
  return <details className="card stock-provider" open={connected || undefined}>
    <summary>{connected ? tr('Market Data · Previous session') : tr('Free stock prices')}</summary>
    <p>{tr('Use your own free Market Data key for U.S. closing prices. MOVO clears the key when you leave Stocks.')}</p>
    <a href="https://www.marketdata.app/signup/" target="_blank" rel="noopener noreferrer">{tr('Get a free Market Data account')}</a>
    <form onSubmit={event => {
      event.preventDefault();
      const key = field.current.value.trim();
      if (!isPrivateStockKey(key)) { setInvalid(true); field.current.focus(); return; }
      field.current.value = '';
      onConnect(key);
    }}>
      <label htmlFor={inputId}>{tr('Market Data API key')}</label>
      <div className="stock-provider-input">
        <input ref={field} id={inputId} type="password" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={512}
          aria-invalid={invalid || undefined} onChange={() => { if (invalid) setInvalid(false); }} />
        <button type="submit" className="primary-button">{connected ? tr('Replace key') : tr('Connect')}</button>
      </div>
      {invalid && <p role="alert">{tr('Enter a valid Market Data key.')}</p>}
    </form>
    {connected && <button type="button" className="link-button" onClick={onDisconnect}>{tr('Disconnect')}</button>}
  </details>;
}

/** The watchlist on the website while MOVO has no price feed of its own: one tap per company for its chart, and
 * TradingView's live list below. The buttons are MOVO's own, because taps inside the list stay with TradingView. */
function WatchlistPrices({ symbols, listings, look, onOpen }) {
  const rows = symbols.flatMap(symbol => {
    const listing = listings.listingOf(symbol);
    return listing ? [{ listing, name: listedName(symbol) }] : [];
  });
  return <>
    <div className="stock-chips" role="group" aria-label={tr('Open a company chart')}>
      {symbols.map(symbol => <button type="button" className="stock-chip" key={symbol} data-open={'watch-' + symbol}
        onClick={event => onOpen(event, { symbol })} aria-label={tr('View {name} {symbol} stock details', { name: companyName({ symbol }), symbol })}>
        <StockLogo symbol={symbol} /><Ticker>{symbol.split(':')[0]}</Ticker>
      </button>)}
    </div>
    {!listings.pending && rows.length > 0 && <div className="card stock-live">
      <StockPriceFrame src={priceListUrl(rows, look)} title={tr('Watchlist prices from TradingView')} rows={rows.length}
        height={priceListHeight(rows.length)} page={chartPage()} />
    </div>}
    {!listings.pending && !rows.length && <p className="stock-muted">{tr('A current quote is not available for this listing.')}</p>}
  </>;
}

export default function StocksMarket({ c, dark = false }) {
  return <StockMarketOwner key={c.session?.user?.id || 'guest'} c={c} dark={dark} />;
}

function StockMarketOwner({ c, dark }) {
  const [connection, setConnection] = useState({ feed: null, generation: 0 });
  const changeFeed = feed => setConnection(previous => ({ feed, generation: previous.generation + 1 }));
  return <StockMarketView key={connection.generation} c={c} dark={dark} stockFeed={connection.feed}
    onConnect={key => changeFeed(createPrivateStockFeed(key))} onDisconnect={() => changeFeed(null)} />;
}

function StockMarketView({ c, dark, stockFeed, onConnect, onDisconnect }) {
  const getQuote = stockFeed?.loadStockQuote || loadStockQuote;
  const getHistory = stockFeed?.loadStockHistory || loadStockHistory;
  const saved = Array.isArray(c.prefs?.stockWatchlist) ? c.prefs.stockWatchlist : ['AAPL', 'MSFT', 'NVDA'];
  const savedKey = saved.join('|');
  const [watchQuotes, setWatchQuotes] = useState([]);
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState(null);
  const [selectedQuote, setSelectedQuote] = useState(null);
  const [selectedLoading, setSelectedLoading] = useState(false);
  const unlisted = selected?.symbol === 'SPCX';
  const [historyBusy, setHistoryBusy] = useState(false);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [range, setRange] = useState(90);
  const [lastUpdated, setLastUpdated] = useState(null);
  const requestId = useRef(0);
  const [feedDisabled, setFeedDisabled] = useState(isStockFeedDisabled);
  const feedOff = feedDisabled && !stockFeed;
  // The apps keep the notice until TradingView confirms that they may show its prices too.
  const chartMode = feedOff && !isNativeApp();
  const listings = useStockListings(saved, chartMode);
  const look = { language: c.lang?.code, dark };
  const enter = useMarketEntrance();

  const remember = useMarketDetail(selected?.symbol, () => setSelected(null));
  const opener = useRef(null);
  const back = useRef(null);
  const open = (event, company) => {
    remember();
    opener.current = event.currentTarget.dataset.open;
    setSelected(company);
  };
  // Focus follows the person into a company and back to the row they came from.
  useEffect(() => {
    if (selected) { back.current?.focus({ preventScroll: true }); return; }
    if (opener.current) document.querySelector(`[data-open="${opener.current}"]`)?.focus({ preventScroll: true });
    opener.current = null;
  }, [selected?.symbol]);

  useEffect(() => {
    if (stockFeed) return;
    return onStockFeedDisabled(() => {
      requestId.current += 1;
      globalQuotePending.clear();
      for (const task of globalQuoteQueue.splice(0)) task.resolve(null);
      setFeedDisabled(true);
      setLoading(false);
      // Withdrawn prices leave the screen; the company the person opened stays open.
      setWatchQuotes([]);
      setLastUpdated(null);
      setSelectedQuote(null);
      setHistory([]);
      setError('');
    });
  }, [stockFeed]);

  const refresh = useCallback(async (force = false) => {
    const id = ++requestId.current;
    setLoading(true);
    const symbols = saved.filter(symbol => symbol !== 'SPCX').slice(0, 20);
    if (!symbols.length) {
      setLastUpdated(null);
      setError('');
      setWatchQuotes([]);
      setLoading(false);
      return;
    }
    try {
      // Avoid fetching quotes for all 100 companies and exhausting the provider quota.
      const load = async symbol => {
        try { return { data: await getQuote(symbol, { force }) }; }
        catch (cause) { return { error: cause?.code || cause?.message }; }
      };
      let rows;
      if (stockFeed) {
        rows = [];
        for (const symbol of symbols) {
          if (id !== requestId.current) return;
          const row = await load(symbol);
          rows.push(row);
          if (['private_stock_rate_limit', 'private_stock_key_rejected', 'private_stock_access_restricted'].includes(row.error)) break;
        }
      } else rows = await Promise.all(symbols.map(load));
      if (id !== requestId.current) return;
      const successes = rows.flatMap(row => row.data ? [row.data] : []);
      setWatchQuotes(successes.map(withSource));
      const failure = rows.find(row => ['private_stock_rate_limit', 'private_stock_key_rejected', 'private_stock_access_restricted', FEED_OFF].includes(row.error));
      const off = failure?.error === FEED_OFF || (!successes.length && isStockFeedDisabled());
      setFeedDisabled(off);
      setError(off ? '' : failure ? stockError(failure.error) : successes.length ? '' : stockError());
      const newest = successes.filter(row => !row.stale && Number.isFinite(Date.parse(row.fetchedAt)))
        .map(row => row.fetchedAt).sort().at(-1);
      setLastUpdated(newest || null);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [savedKey, getQuote, stockFeed]);

  useEffect(() => {
    refresh();
    return () => { requestId.current += 1; };
  }, [refresh]);

  useEffect(() => {
    if (stockFeed) return undefined; // Initial load and manual refresh keep the free allowance available.
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !loading) refresh(true);
    }, 3 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [refresh, loading, stockFeed]);

  useEffect(() => {
    let active = true;
    const q = search.trim();
    setSearchError(false);
    setResults([]);
    if (!q) { setSearching(false); return () => { active = false; }; }
    setSearching(true);
    const timer = window.setTimeout(() => {
      searchStocks(q).then(rows => { if (active) setResults(rows); })
        .catch(() => { if (active) setSearchError(true); })
        .finally(() => { if (active) setSearching(false); });
    }, 300);
    return () => { active = false; window.clearTimeout(timer); };
  }, [search]);

  useEffect(() => {
    if (!selected || unlisted || feedOff) { setHistoryBusy(false); setHistory([]); setSelectedQuote(null); return; }
    let active = true;
    setHistory([]);
    setHistoryBusy(true);
    getHistory(selected.symbol, range).then(data => {
      if (active) setHistory(data.points);
    }).catch(() => { if (active) setHistory([]); })
      .finally(() => { if (active) setHistoryBusy(false); });
    return () => { active = false; };
  }, [selected?.symbol, unlisted, feedOff, range, getHistory]);

  useEffect(() => {
    if (!selected || unlisted || feedOff) { setSelectedLoading(false); return; }
    let active = true;
    setDetailError('');
    const inWatchlist = watchQuotes.find(row => row.symbol === selected.symbol);
    if (inWatchlist) { setSelectedQuote(inWatchlist); setSelectedLoading(false); return; }
    setSelectedQuote(null);
    setSelectedLoading(true);
    getQuote(selected.symbol).then(data => {
      if (active) setSelectedQuote(withSource(data));
    }).catch(cause => {
      if (active) { setSelectedQuote(null); setDetailError(cause?.code || cause?.message || ''); }
    }).finally(() => { if (active) setSelectedLoading(false); });
    return () => { active = false; };
  }, [selected?.symbol, unlisted, feedOff, watchQuotes, getQuote]);

  const toggle = symbol => c.setPref?.('stockWatchlist', saved.includes(symbol)
    ? saved.filter(x => x !== symbol)
    : [...saved, symbol].slice(0, 50));
  const ordered = useMemo(() => saved.map(symbol => watchQuotes.find(item => item.symbol === symbol) || { symbol }), [watchQuotes, savedKey]);
  const points = useMemo(() => history.map(point => ({ date: point.date, value: point.price })), [history]);
  const displayQuote = selected && !unlisted ? (watchQuotes.find(item => item.symbol === selected.symbol) || (selectedQuote?.symbol === selected.symbol ? selectedQuote : null)) : null;
  const noteDirectoryQuote = useCallback(data => {
    if (data?.stale || !data?.fetchedAt || !Number.isFinite(Date.parse(data.fetchedAt))) return;
    setLastUpdated(old => !old || data.fetchedAt > old ? data.fetchedAt : old);
  }, []);

  const ranges = stockFeed ? [[30, '1M'], [90, '3M'], [180, '6M'], [365, '1Y']] : [[30, '1M'], [90, '3M'], [180, '6M'], [365, '1Y'], [500, 'ALL']];
  const trackButton = (symbol, name) => {
    const tracked = saved.includes(symbol);
    return <button type="button" className={'stock-add' + (tracked ? ' is-tracked' : '')} onClick={() => toggle(symbol)}
      aria-label={name ? tr(tracked ? 'Remove {name} from watchlist' : 'Add {name} to watchlist', { name }) : tr(tracked ? 'Remove from watchlist' : 'Add to watchlist')}>
      <span><Icon name={tracked ? 'check' : 'plus'} size={16} /></span>
    </button>;
  };
  const latest = displayQuote?.currency;
  const selectedListing = selected && chartMode && !unlisted ? listings.listingOf(selected.displaySymbol || selected.symbol, selected.exchange) : '';

  return (
    <>
      <SubHeader
        title={tr('Stocks')}
        className="market-header stocks-market-header"
        onBack={() => (selected ? setSelected(null) : c.go('Menu'))}
        right={
          !chartMode && <div className="stock-update-header">
            {!feedOff && <div className="stock-update-copy" role="status" aria-live="polite" aria-atomic="true">
              <span>{tr('Last Update')}</span>
              <time dateTime={lastUpdated || undefined}>{formatStocksLastUpdate(lastUpdated)}</time>
            </div>}
            <button type="button" className="round-button stock-refresh-button" onClick={() => refresh(true)}
              aria-label={loading ? tr('Refreshing stock quotes') : tr('Refresh stock quotes')}
              title={loading ? tr('Refreshing stock quotes') : tr('Refresh stock quotes')}
              disabled={loading}>
              <span className={loading ? 'stock-refresh-icon is-loading' : 'stock-refresh-icon'}>
                <Icon name="refresh" size={18}/>
              </span>
            </button>
          </div>
        }
      />
      {feedOff && !chartMode && <MarketNotice title={tr('Stock prices are off')} text={stockError(FEED_OFF)} />}
      {supportsPrivateStockFeed() && <StockDataConnection connected={!!stockFeed} onConnect={onConnect} onDisconnect={onDisconnect} />}
      {selected ? (
        <section className="stock-detail">
          <button type="button" className="mk-text-button stock-back" ref={back} onClick={() => setSelected(null)}><Icon name="back" size={16} />{tr('Back to watchlist')}</button>
          <div className="card stock-detail-card" data-enter="0">
            <div className="stock-identity"><StockLogo symbol={selected.symbol}/><span>
              <strong>{companyName(selected)}</strong>
              <small><Ticker>{selected.displaySymbol || selected.symbol}</Ticker>{selected.exchange ? ' · ' + selected.exchange : ''}</small>
            </span>{chartMode && trackButton(selected.symbol, companyName(selected))}</div>
            {!feedOff && <strong className="stock-detail-price">
              {unlisted ? tr('Not publicly listed') : selectedLoading ? tr('Loading quote…') : formatLicensedQuotePrice(displayQuote?.price, displayQuote?.currency)}
            </strong>}
            {displayQuote && Number.isFinite(displayQuote.changePercent) && (
              <p className="stock-change-line"><span className={'mk-move ' + moveTone(displayQuote.changePercent)}>{formatStockMove(displayQuote.changePercent)}</span> {tr('since the previous close')}</p>
            )}
            {displayQuote && <p className="stock-muted">{[displayQuote.provider, displayQuote.currency,
              !stockFeed && displayQuote.timestamp, displayQuote.stale && tr('Cached')].filter(Boolean).join(' · ')}</p>}
            {!!stockFeed && displayQuote?.timestamp && <p className="stock-muted">{tr('Market Data close')}{' · '}<time dateTime={displayQuote.timestamp}>{displayQuote.timestamp}</time></p>}
            {chartMode && !selectedListing && !listings.pending && <p className="stock-muted" role="status">{unlisted ? tr('Not publicly listed') : tr('A current quote is not available for this listing.')}</p>}
            {!unlisted && !feedOff && !selectedLoading && !displayQuote && <p className="stock-muted" role="status">{detailError ? stockError(detailError) : tr('A current quote is not available for this listing.')}</p>}
            {!chartMode && <button type="button" className="wide-button stock-track" onClick={() => toggle(selected.symbol)}><Icon name="star" filled={saved.includes(selected.symbol)} size={17} />{saved.includes(selected.symbol) ? tr('Remove from watchlist') : tr('Add to watchlist')}</button>}
          </div>
          {chartMode && selectedListing && <div className="card stock-live" data-enter="1">
            <StockPriceFrame src={priceChartUrl({ listing: selectedListing, name: companyName(selected) }, look)} height={CHART_HEIGHT}
              title={tr('{name} price chart from TradingView', { name: companyName(selected) })} page={chartPage(selectedListing)} />
          </div>}
          {!unlisted && !feedOff && <div className="card stock-detail-card" data-enter="1">
            <MarketChart key={selected.symbol + ':' + range} className="stock-chart" points={points} locale={c.lang?.locale} busy={historyBusy}
              label={tr('Historical stock price chart')} formatValue={value => formatLicensedQuotePrice(value, latest)}
              message={historyBusy ? tr('Loading historical prices…') : points.length < 2 ? tr('Historical prices unavailable.') : ''} />
            <div className="mk-seg stock-ranges" role="group" aria-label={tr('Historical price range')} style={{ '--n': ranges.length, '--i': Math.max(0, ranges.findIndex(([days]) => days === range)) }}>
              {ranges.map(([days, name]) => <button type="button" key={days} aria-pressed={range === days} onClick={() => setRange(days)}>{tr(name)}</button>)}
            </div>
          </div>}
        </section>
      ) : (
        <>
          <section className="card mk-list stock-find" {...enter(0)}>
            <label className="mk-search stock-search">
              <Icon name="search" size={17}/>
              <input value={search} maxLength={80} onChange={e => setSearch(e.target.value)}
                placeholder={tr('Search global stocks')} aria-label={tr('Search global stocks')}/>
            </label>
            {search.trim() && (
              <div className="stock-results">
                {searching && <p className="stock-muted" role="status">{tr('Searching…')}</p>}
                {results.map(item => (
                  <div className="stock-row" key={item.id || item.symbol + item.exchange}>
                    <button type="button" className="stock-open stock-search-detail"
                      data-open={'find-' + (item.id || item.symbol)} onClick={event => open(event, { ...item, displaySymbol: item.symbol, symbol: item.id || item.symbol })}>
                      <StockLogo symbol={item.symbol}/>
                      <span className="stock-row-main"><strong>{item.name}</strong><small><Ticker>{item.symbol}</Ticker>{[item.exchange, item.country].filter(Boolean).map(part => ' · ' + part)}</small></span>
                    </button>
                    {trackButton(item.id || item.symbol)}
                  </div>
                ))}
                {!searching && !results.length && <p className="stock-muted" role="status">{searchError ? tr('Company search is temporarily unavailable.') : tr('No matching stocks found.')}</p>}
              </div>
            )}
          </section>
          <section className="stock-section" {...enter(1)}>
            <div className="mk-title stock-section-title"><h2>{tr('My Watchlist')}</h2><small>{tr('{count} tracked', { count: saved.length })}</small></div>
            {chartMode && ordered.length > 0 ? <WatchlistPrices symbols={saved} listings={listings} look={look} onOpen={open} /> : <div className="card mk-list">
              {ordered.map(item => {
                const name = companyName(item);
                const priced = Number.isFinite(item.price);
                return <button type="button" className="stock-row stock-open stock-watch-row" key={item.symbol} data-open={'watch-' + item.symbol} onClick={event => open(event, item)}>
                  <StockLogo symbol={item.symbol}/>
                  <span className="stock-row-main"><strong>{name}</strong>
                    <small>{[name !== item.symbol && <Ticker key="ticker">{item.symbol}</Ticker>, item.exchange, item.stale && tr('Cached')].filter(Boolean).map((part, index) => index ? [' · ', part] : part)}</small></span>
                  {priced ? <span className="stock-row-price"><strong>{formatLicensedQuotePrice(item.price, item.currency)}</strong>
                    <small className={'mk-move ' + moveTone(item.changePercent)}>{formatStockMove(item.changePercent)}</small></span>
                    : loading ? <span className="stock-row-price is-loading" aria-hidden="true"><i /><i /></span>
                      : <Icon name="chevron" size={15} />}
                </button>;
              })}
              {!ordered.length && <p className="stock-muted">{tr('Search for a company and add it to your watchlist.')}</p>}
              {error && <div className="stock-error"><p className="stock-muted" role="status">{error}</p><button type="button" className="mk-text-button" onClick={() => refresh(true)} disabled={loading}>{tr('Try again')}</button></div>}
            </div>}
          </section>
          <section className="stock-section stock-top-global" aria-label={tr('Top 100 global companies by market capitalization')} {...enter(2)}>
            <div className="mk-title stock-section-title"><h2>{tr('Top 100 Global Stocks')}</h2><small>{tr('100 companies')}</small></div>
            <div className="card mk-list stock-top-global-list">
              {TOP_GLOBAL_STOCKS.map(item => (
                <div className="stock-row stock-global-row" key={item.symbol}>
                  <button className="stock-open stock-global-detail" type="button" data-open={'top-' + item.symbol} onClick={event => open(event, item)}
                    aria-label={tr('View {name} {symbol} stock details', { name: item.name, symbol: item.symbol })}>
                    <span className="stock-global-rank">{item.rank}</span>
                    <StockLogo symbol={item.symbol}/>
                    <span className="stock-row-main"><strong>{item.name}</strong><small><Ticker>{item.symbol}</Ticker></small></span>
                  </button>
                  {!stockFeed && !feedOff && <GlobalStockPrice symbol={item.symbol} onQuote={noteDirectoryQuote} unlisted={item.symbol === 'SPCX'} />}
                  {trackButton(item.symbol, item.name)}
                </div>
              ))}
            </div>
          </section>
          <section className="mk-footnote stock-disclaimer">
            <p>
              {tr('Market-cap ranking snapshot: {date}', { date: new Date(TOP_GLOBAL_STOCKS_SNAPSHOT + 'T12:00:00Z').toLocaleDateString(c.lang?.locale,{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}) })}
              {!feedOff && ' · ' + (stockFeed ? tr('Open a company to load its closing prices.') : tr('Quotes load as you browse; delayed or unavailable listings show —.'))}
            </p>
            <p>{chartMode ? tr('Prices and charts come from TradingView and may be delayed or from the last close. TradingView receives your network address and the companies shown, never your MOVO records. MOVO does not execute trades.')
              : tr('Market data may be delayed depending on exchange permissions and your provider plan. Last Update reflects the latest successful quote retrieval. MOVO does not execute trades.')}</p>
            <a href={TOP_GLOBAL_STOCKS_SOURCE} target="_blank" rel="noreferrer noopener">{tr('Source')}: companiesmarketcap.com</a>
          </section>
        </>
      )}
    </>
  );
}

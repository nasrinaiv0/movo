import './MarketLayout.css';
import { quoteDigits } from './quotePrecision';
import { thirdPartyArtworkAllowed } from '../lib/assetRights';
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import Icon from '../components/Icon';
import { SubHeader } from '../components/ui';
import { t as tr } from '../lib/i18n';
import { loadStockHistory, loadStockQuote, onStockFeedDisabled, searchStocks } from '../lib/stocks';
import { createPrivateStockFeed, isPrivateStockKey, supportsPrivateStockFeed } from '../lib/privateStockFeed';
import { TOP_GLOBAL_STOCKS, TOP_GLOBAL_STOCKS_SNAPSHOT, TOP_GLOBAL_STOCKS_SOURCE } from '../data/topGlobalStocks';
import './StocksMarket.css';

const money = (v, c = 'USD') =>
  Number.isFinite(v)
    ? new Intl.NumberFormat(undefined, { style: 'currency', currency: c, ...quoteDigits(v) }).format(v)
    : '—';

const withSource = data => ({ ...data.quote, provider: data.provider, stale: data.stale });

const logoDomain = symbol => {
  const match = TOP_GLOBAL_STOCKS.find(item => item.symbol === symbol);
  const extra = { GOOGL: 'google.com', SONY: 'sony.com', NVO: 'novonordisk.com', ADBE: 'adobe.com' };
  return match?.domain || extra[String(symbol).split(':')[0]] || '';
};

export function StockLogo({ symbol }) {
  const domain = logoDomain(symbol);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [domain]);
  return thirdPartyArtworkAllowed() && domain && !failed ? (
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
  return new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, ...quoteDigits(value) }).format(value);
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
  return <span ref={ref} className="stock-global-price" aria-label={unlisted ? tr('Not publicly listed') : valid ? tr('Price {amount}, daily change {change}', {amount: value, change: formatStockMove(delta)}) : tr('Price unavailable')}>
    <strong title={valid ? value : undefined}>{unlisted ? tr('Private') : value}</strong>
    <small className={delta === null ? 'flat' : delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat'}>
      {formatStockMove(delta)}
    </small>
  </span>;
}

function stockError(code) {
  if (code === 'private_stock_key_rejected') return tr('Market Data rejected this key. Check it in your provider dashboard.');
  if (code === 'private_stock_access_restricted') return tr('Market Data restricted this request. Check your account and data access.');
  if (code === 'private_stock_rate_limit') return tr('Market Data has reached its request limit. Try again later.');
  if (code === 'stocks_provider_not_configured') return tr('The licensed price feed is unavailable. Company search is still available.');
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

export default function StocksMarket({ c }) {
  return <StockMarketOwner key={c.session?.user?.id || 'guest'} c={c} />;
}

function StockMarketOwner({ c }) {
  const [connection, setConnection] = useState({ feed: null, generation: 0 });
  const changeFeed = feed => setConnection(previous => ({ feed, generation: previous.generation + 1 }));
  return <StockMarketView key={connection.generation} c={c} stockFeed={connection.feed}
    onConnect={key => changeFeed(createPrivateStockFeed(key))} onDisconnect={() => changeFeed(null)} />;
}

function StockMarketView({ c, stockFeed, onConnect, onDisconnect }) {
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
  const [feedDisabled, setFeedDisabled] = useState(false);

  useEffect(() => {
    if (stockFeed) return;
    return onStockFeedDisabled(() => {
      requestId.current += 1;
      globalQuotePending.clear();
      for (const task of globalQuoteQueue.splice(0)) task.resolve(null);
      setFeedDisabled(true);
      setLoading(false);
      setWatchQuotes([]);
      setLastUpdated(null);
      setSelected(null);
      setHistory([]);
      setError(stockError('stocks_provider_not_configured'));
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
      const failure = rows.find(row => ['private_stock_rate_limit', 'private_stock_key_rejected', 'private_stock_access_restricted', 'stocks_provider_not_configured'].includes(row.error));
      setError(failure ? stockError(failure.error) : successes.length ? '' : stockError());
      if (successes.length) setFeedDisabled(false);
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
    if (!selected || unlisted) { setHistoryBusy(false); setHistory([]); setSelectedQuote(null); return; }
    let active = true;
    setHistory([]);
    setHistoryBusy(true);
    getHistory(selected.symbol, range).then(data => {
      if (active) setHistory(data.points);
    }).catch(() => { if (active) setHistory([]); })
      .finally(() => { if (active) setHistoryBusy(false); });
    return () => { active = false; };
  }, [selected?.symbol, unlisted, range, getHistory]);

  useEffect(() => {
    if (!selected || unlisted) { setSelectedLoading(false); return; }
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
  }, [selected?.symbol, unlisted, watchQuotes, getQuote]);

  const toggle = symbol => c.setPref?.('stockWatchlist', saved.includes(symbol)
    ? saved.filter(x => x !== symbol)
    : [...saved, symbol].slice(0, 50));
  const ordered = useMemo(() => saved.map(symbol => watchQuotes.find(item => item.symbol === symbol) || { symbol }), [watchQuotes, savedKey]);
  const points = history.map(p => p.price);
  const min = points.length ? Math.min(...points) : 0;
  const max = points.length ? Math.max(...points) : 1;
  const span = max - min || 1;
  const path = points.map((v, i) =>
    (i ? 'L' : 'M') + (8 + i / Math.max(1, points.length - 1) * 304).toFixed(1) + ' ' + (92 - (v - min) / span * 78).toFixed(1)
  ).join(' ');
  const displayQuote = selected && !unlisted ? (watchQuotes.find(item => item.symbol === selected.symbol) || (selectedQuote?.symbol === selected.symbol ? selectedQuote : null)) : null;
  const noteDirectoryQuote = useCallback(data => {
    if (data?.stale || !data?.fetchedAt || !Number.isFinite(Date.parse(data.fetchedAt))) return;
    setLastUpdated(old => !old || data.fetchedAt > old ? data.fetchedAt : old);
  }, []);


  return (
    <>
      <SubHeader
        title={tr('Stocks')}
        className="stocks-market-header"
        onBack={() => c.go('Menu')}
        right={
          <div className="stock-update-header">
            <div className="stock-update-copy" role="status" aria-live="polite" aria-atomic="true">
              <span>{tr('Last Update')}</span>
              <time dateTime={lastUpdated || undefined}>{formatStocksLastUpdate(lastUpdated)}</time>
            </div>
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
      {supportsPrivateStockFeed() && <StockDataConnection connected={!!stockFeed} onConnect={onConnect} onDisconnect={onDisconnect} />}
      {selected ? (
        <section className="stock-detail">
          <button type="button" className="stock-back" onClick={() => setSelected(null)}>‹ {tr('Back to watchlist')}</button>
          <div className="card stock-detail-card">
            <div className="stock-identity"><StockLogo symbol={selected.symbol}/><span>
              <strong>{selected.name || selected.symbol}</strong>
              <small>{selected.displaySymbol || selected.symbol}{selected.exchange ? ' · ' + selected.exchange : ''}</small>
            </span></div>
            <strong className="stock-detail-price">
              {unlisted ? tr('Not publicly listed') : selectedLoading ? tr('Loading quote…') : formatLicensedQuotePrice(displayQuote?.price, displayQuote?.currency)}
            </strong>
            {displayQuote && Number.isFinite(displayQuote.changePercent) && (
              <p className={'stock-change ' + (displayQuote.changePercent >= 0 ? 'up' : 'down')}>
                {formatStockMove(displayQuote.changePercent)} {tr('since the previous close')}
              </p>
            )}
            {displayQuote && <p className="stock-muted">{[displayQuote.provider, displayQuote.currency,
              !stockFeed && displayQuote.timestamp, displayQuote.stale && tr('Cached')].filter(Boolean).join(' · ')}</p>}
            {!!stockFeed && displayQuote?.timestamp && <p className="stock-muted">{tr('Market Data close')}{' · '}<time dateTime={displayQuote.timestamp}>{displayQuote.timestamp}</time></p>}
            {!unlisted && !selectedLoading && !displayQuote && <p className="stock-muted" role="status">{detailError ? stockError(detailError) : tr('A current quote is not available for this listing.')}</p>}
            {!unlisted && <><div className="stock-ranges">
              {(stockFeed ? [[30,'1M'],[90,'3M'],[180,'6M'],[365,'1Y']] : [[30,'1M'],[90,'3M'],[180,'6M'],[365,'1Y'],[500,'ALL']]).map(([n, label]) => (
                  <button type="button" key={n} className={range === n ? 'active' : ''} aria-pressed={range === n} onClick={() => setRange(n)}>
                  {label}
                </button>
              ))}
            </div>
            {historyBusy ? <p role="status" className="stock-muted">{tr('Loading historical prices…')}</p> : history.length > 1 ? (
              <svg className="stock-chart" viewBox="0 0 320 100" role="img" aria-label={tr('Historical stock price chart')}>
                <path d={path} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            ) : <p role="status" className="stock-muted">{tr('Historical prices unavailable.')}</p>}</>}
          </div>
        </section>
      ) : (
        <>
          <div className="stock-search">
            <Icon name="search" size={17}/>
            <input value={search} maxLength={80} onChange={e => setSearch(e.target.value)}
              placeholder={tr('Search global stocks by company or ticker')} aria-label={tr('Search global stocks')}/>
          </div>
          {search.trim() && (
            <section className="stock-results">
              <div className="stock-section-title">{searching ? tr('Searching…') : tr('Search results')}</div>
              {results.map(item => (
                <div className="stock-row" key={item.id || item.symbol + item.exchange}>
                  <StockLogo symbol={item.symbol}/>
                  <button type="button" className="stock-row-main stock-search-detail"
                    onClick={() => setSelected({ ...item, displaySymbol: item.symbol, symbol: item.id || item.symbol })}>
                    <strong>{item.name}</strong><small>{[item.symbol, item.exchange, item.country].filter(Boolean).join(' · ')}</small>
                  </button>
                  <button type="button" className="stock-add" onClick={() => toggle(item.id || item.symbol)}
                    aria-label={saved.includes(item.id || item.symbol) ? tr('Remove from watchlist') : tr('Add to watchlist')}>
                    {saved.includes(item.id || item.symbol) ? '✓' : '+'}
                  </button>
                </div>
              ))}
              {!searching && !results.length && <p className="stock-muted" role="status">{searchError ? tr('Company search is temporarily unavailable.') : tr('No matching stocks found.')}</p>}
            </section>
          )}
          <section className="stock-section">
            <div className="stock-section-title">{tr('My Watchlist')} <span>{tr('{count} tracked', { count: saved.length })}</span></div>
            {ordered.map(item => (
              <button type="button" className="stock-row stock-watch-row" key={item.symbol} onClick={() => setSelected(item)}>
                <StockLogo symbol={item.symbol}/>
                <span className="stock-row-main"><strong>{item.name || item.symbol}</strong>
                  <small>{[item.symbol, item.exchange, item.stale && tr('Cached')].filter(Boolean).join(' · ')}</small></span>
                <span className="stock-row-price"><strong>{formatLicensedQuotePrice(item.price, item.currency)}</strong>
                  <small className={item.changePercent >= 0 ? 'up' : 'down'}>
                    {Number.isFinite(item.changePercent) ? (item.changePercent > 0 ? '+' : '') + item.changePercent.toFixed(2) + '%' : '—'}
                  </small>
                </span>
              </button>
            ))}
            {loading && !watchQuotes.length && <p className="stock-muted">{tr('Loading watchlist…')}</p>}
            {!loading && !ordered.length && <p className="stock-muted">{tr('Search for a company and add it to your watchlist.')}</p>}
            {error && <p className="stock-muted">{error}</p>}
          </section>
          <section className="stock-section stock-top-global" aria-label={tr('Top 100 global companies by market capitalization')}>
            <div className="stock-section-title">{tr('Top 100 Global Stocks')} <span>{tr('100 companies')}</span></div>
            <p className="stock-ranking-note">
              {tr('Market-cap ranking snapshot: {date}', { date: new Date(TOP_GLOBAL_STOCKS_SNAPSHOT + 'T12:00:00Z').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}) })}
              {' · '}<a href={TOP_GLOBAL_STOCKS_SOURCE} target="_blank" rel="noreferrer noopener">{tr('Source')}</a>
              {' · '}{stockFeed ? tr('Open a company to load its closing prices.') : tr('Quotes load as you browse; delayed or unavailable listings show —.')}
            </p>
            <div className="stock-top-global-list">
              {TOP_GLOBAL_STOCKS.map(item => (
                <div className="stock-row stock-global-row" key={item.symbol}>
                  <span className="stock-global-rank">{item.rank}</span>
                  <button className="stock-global-detail" type="button" onClick={() => setSelected(item)}
                    aria-label={tr('View {name} {symbol} stock details', { name: item.name, symbol: item.symbol })}>
                    <StockLogo symbol={item.symbol}/>
                    <span className="stock-row-main"><strong>{item.name}</strong><small>{item.symbol}</small></span>
                  </button>
                  {!stockFeed && <GlobalStockPrice key={String(feedDisabled)} disabled={feedDisabled} symbol={item.symbol} onQuote={noteDirectoryQuote} unlisted={item.symbol === 'SPCX'} />}
                  <button type="button" className="stock-add stock-global-add"
                    onClick={() => toggle(item.symbol)}
                    aria-label={saved.includes(item.symbol) ? tr('Remove {name} from watchlist', {name:item.name}) : tr('Add {name} to watchlist', {name:item.name})}>
                    {saved.includes(item.symbol) ? '✓' : '+'}
                  </button>
                </div>
              ))}
            </div>
          </section>
          <p className="stock-disclaimer">
            {tr('Market data may be delayed depending on exchange permissions and your provider plan. Last Update reflects the latest successful quote retrieval. MOVO does not execute trades.')}
          </p>
        </>
      )}
    </>
  );
}

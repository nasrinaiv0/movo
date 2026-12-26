import './MarketLayout.css';
import { quoteDigits } from './quotePrecision';
import React, { useCallback, useEffect, useMemo, useLayoutEffect, useRef, useState } from 'react';
import './CryptoMarket.css';
import './MarketScreens.css';
import AriesMascot from '../components/AriesMascot';
import BrandNotice from '../components/BrandNotice';
import Icon from '../components/Icon';
import MarketChart from '../components/MarketChart';
import MarketNotice, { moveTone } from '../components/MarketNotice';
import MarketUpdate from '../components/MarketUpdate';
import { Skeleton, SubHeader } from '../components/ui';
import { loadCryptoHistory, loadCryptoMarkets, sortCryptoCoins } from '../lib/crypto';
import { evaluateCryptoAlerts } from '../lib/cryptoAlerts';
import { useMarketDetail } from '../lib/useMarketDetail';
import { useMarketEntrance } from '../lib/useMarketEntrance';
import { chartDate, isMarketDay } from '../lib/marketChart';
import { summarizeCryptoHoldings, upsertCryptoHolding } from '../lib/cryptoPortfolio';
import { enablePush, pushGranted, showSystemNotification } from '../lib/alerts';
import { deleteRecord, useConfirm } from '../components/ConfirmDialog';
import { t as tr } from '../lib/i18n';
import { getFormatLocale } from '../lib/format';

/** Official sites, checked by eye on 2026-12-24. A coin that is not here, or whose icon is a cartoon character, shows its letters. */
const CRYPTO_DOMAINS = { BTC:"bitcoin.org", ETH:"ethereum.org", BNB:"bnbchain.org", SOL:"solana.com", XRP:"xrpl.org", ADA:"cardano.org", DOGE:"dogecoin.com", TRX:"tron.network", TON:"ton.org", AVAX:"avax.network", DOT:"polkadot.com", LINK:"chain.link", BCH:"bitcoincash.org", LTC:"litecoin.org", XLM:"stellar.org", SHIB:"shibatoken.com", HBAR:"hedera.com", SUI:"sui.io", XMR:"getmonero.org", ETC:"ethereumclassic.org", NEAR:"near.org", APT:"aptosfoundation.org", UNI:"uniswap.org", AAVE:"aave.com", CRO:"cronos.org", OKB:"okx.com", ICP:"internetcomputer.org", FIL:"filecoin.io", ALGO:"algorand.com", VET:"vechain.org", ATOM:"cosmos.network", ARB:"arbitrum.io", OP:"optimism.io", MKR:"makerdao.com", INJ:"injective.com", USDT:"tether.to", USDC:"usdc.com", DAI:"sky.money", ZEC:"z.cash", POL:"polygon.technology", KAS:"kaspa.org", QNT:"quant.network", STX:"stacks.co", LEO:"bitfinex.com", XTZ:"tezos.com", CRV:"curve.finance", LDO:"lido.fi", GRT:"thegraph.com", AR:"arweave.org", THETA:"thetatoken.org", NEO:"neo.org", COMP:"compound.finance", MANA:"decentraland.org", BAT:"basicattentiontoken.org", CAKE:"pancakeswap.finance", DASH:"dash.org", BSV:"bsvblockchain.org", RUNE:"thorchain.org", PAXG:"paxos.com", XAUT:"gold.tether.to" };
const DARK_MARKS = new Set(['XRP', 'ADA', 'AAVE', 'AR']);
function CryptoLogo({ coin, size = 38 }) {
  const domain = CRYPTO_DOMAINS[coin.symbol];
  const [failed, setFailed] = useState(!domain);
  return <span className="crypto-logo" style={{ width: size, height: size }} aria-hidden="true">
    {!failed && <img className={DARK_MARKS.has(coin.symbol) ? 'is-dark-mark' : undefined} src={"https://www.google.com/s2/favicons?domain=" + encodeURIComponent(domain) + "&sz=128"} alt="" loading="lazy" onError={() => setFailed(true)} />}
    {failed && <b>{coin.symbol.slice(0, 3)}</b>}
  </span>;
}

/** A saved coin's id names it ("btc-bitcoin"), so the watchlist stays readable without prices. */
function savedCoin(id) {
  const [symbol, ...words] = String(id).split('-');
  return { id, symbol: symbol.toUpperCase(), name: words.map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ') || symbol.toUpperCase() };
}

const RANGES = [1, 7, 30, 90, 365];
const FEED_OFF = 'crypto_provider_not_configured';

/** Whole amounts read as money; a coin worth a fraction of a cent keeps every digit that matters. */
function money(value, quote) {
  if (!Number.isFinite(value)) return '—';
  const size = Math.abs(value);
  const digits = size >= 1 || size === 0 ? { maximumFractionDigits: size < 1000 && size > 0 ? 4 : 2 } : quoteDigits(value);
  try { return new Intl.NumberFormat(getFormatLocale(), { style: 'currency', currency: quote, minimumFractionDigits: 2, ...digits }).format(value); }
  catch { return `${quote} ${value.toLocaleString(getFormatLocale())}`; }
}
/** Market totals run to twelve digits; the short form reads at a glance and never breaks inside the currency. */
function shortMoney(value, quote) {
  if (!Number.isFinite(value)) return tr('Not available');
  return new Intl.NumberFormat(getFormatLocale(), { style: 'currency', currency: quote, currencyDisplay: 'narrowSymbol', notation: 'compact', maximumFractionDigits: 2 }).format(value);
}
function compact(value) {
  return Number.isFinite(value) ? new Intl.NumberFormat(getFormatLocale(), { notation: 'compact', maximumFractionDigits: 2 }).format(value) : '—';
}
function stamp(value) {
  return chartDate(value, getFormatLocale()) || tr('Unknown');
}
/** The newest provider time. A daily list gives a plain date, which has no time of day to show. */
function newestUpdate(coins) {
  const newest = coins.map(coin => coin.updatedAt).filter(value => Number.isFinite(Date.parse(value)))
    .reduce((best, value) => (best && Date.parse(best) >= Date.parse(value) ? best : value), '');
  return !newest || isMarketDay(newest) ? newest : new Date(newest).toISOString();
}
function changeText(value) {
  return Number.isFinite(value) ? `${value > 0 ? '+' : ''}${value.toFixed(2)}%` : '—';
}

export default function CryptoMarket({ c }) {
  const quote = String(c.base || c.prefs?.currency || 'PHP').toUpperCase();
  const watchlist = Array.isArray(c.prefs?.cryptoWatchlist) ? c.prefs.cryptoWatchlist : ['btc-bitcoin', 'eth-ethereum', 'sol-solana'];
  const [coins, setCoins] = useState([]);
  const [selected, setSelected] = useState(null);
  const confirm = useConfirm();
  const back = useRef(null);
  const sections = useRef(null);
  const opener = useRef(null);
  const hidden = c.show === false;
  const enter = useMarketEntrance();
  const closeQuote = () => setSelected(null);
  const remember = useMarketDetail(selected?.id, closeQuote);
  function openQuote(event, coin) {
    remember();
    opener.current = { type: event.currentTarget.className, id: event.currentTarget.dataset.coin };
    setSelected(coin);
  }
  useLayoutEffect(() => {
    if (selected?.id) back.current?.focus({ preventScroll: true });
    else if (opener.current && sections.current) {
      const { type, id } = opener.current;
      const buttons = sections.current.parentElement.querySelectorAll('button');
      const target = Array.from(buttons).find(button => button.className === type && button.dataset.coin === id);
      (target || sections.current.querySelector('[aria-selected=true]'))?.focus({ preventScroll: true });
      opener.current = null;
    }
  }, [selected?.id]);
  function switchSection(event) {
    const tabs = event.currentTarget.children;
    const next = { Home: 0, End: 1, ArrowLeft: 1 - Number(event.target === tabs[1]),
      ArrowRight: 1 - Number(event.target === tabs[1]) }[event.key];
    if (typeof next !== 'number') return;
    event.preventDefault();
    tabs[next].focus();
    tabs[next].click();
  }
  useEffect(() => {
    setSelected(current => current ? coins.find(coin => coin.id === current.id) || null : null);
  }, [coins]);
  const [history, setHistory] = useState([]);
  const [historyProvider, setHistoryProvider] = useState('');
  const [range, setRange] = useState(7);
  const [sort, setSort] = useState('rank');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [error, setError] = useState('');
  const [off, setOff] = useState(false);
  const [updatedAt, setUpdatedAt] = useState('');
  const [marketProvider, setMarketProvider] = useState('');
  const [daily, setDaily] = useState(false);
  const alerts = Array.isArray(c.prefs?.cryptoAlerts) ? c.prefs.cryptoAlerts : [];
  const [alertDirection, setAlertDirection] = useState('above');
  const [alertTarget, setAlertTarget] = useState('');
  const [alertPermission, setAlertPermission] = useState(pushGranted());
  const [marketView, setMarketView] = useState('market');
  const holdings = Array.isArray(c.prefs?.cryptoHoldings) ? c.prefs.cryptoHoldings : [];
  const [holdingCoin, setHoldingCoin] = useState('');
  const [holdingQuantity, setHoldingQuantity] = useState('');
  const [holdingCost, setHoldingCost] = useState('');
  const [holdingQuote, setHoldingQuote] = useState(quote);
  const [holdingAcquiredAt, setHoldingAcquiredAt] = useState(new Date().toISOString().slice(0, 10));
  const [holdingEditId, setHoldingEditId] = useState(null);
  const [holdingFormOpen, setHoldingFormOpen] = useState(false);
  const editedHolding = holdings.find(row => row.id === holdingEditId);
  const savedAsset = editedHolding && !coins.some(coin => coin.id === editedHolding.coinId) ? editedHolding : null;
  const portfolio = useMemo(() => summarizeCryptoHoldings(holdings, coins, quote), [holdings, coins, quote]);

  // Without a price feed nothing can be added, so an empty portfolio shows the notice alone.
  const nothingToValue = off && !portfolio.rows.length;

  const clearPrices = useCallback(() => {
    setCoins([]);
    setSelected(null);
    setMarketProvider('');
    setUpdatedAt('');
  }, []);

  const requestVersion = useRef(0);
  const requestBusy = useRef(false);
  const refresh = useCallback(async (force = false) => {
    if (requestBusy.current) return;
    requestBusy.current = true;
    const version = ++requestVersion.current;
    setRefreshing(true);
    try {
      const result = await loadCryptoMarkets(quote, { force });
      if (version !== requestVersion.current) return;
      setCoins(result.coins);
      setMarketProvider(result.provider || '');
      // Provider timestamps only; a browser refresh is not a market update.
      setUpdatedAt(newestUpdate(result.coins));
      setDaily(result.interval === 'daily');
      setOff(false);
      setError(result.stale ? tr('Showing cached market data. The provider could not be refreshed.') : '');
    } catch (e) {
      if (version !== requestVersion.current) return;
      setOff(e.code === FEED_OFF);
      if (e.code === FEED_OFF) clearPrices();
      setError(e.code === 'crypto_provider_payment_required' ? e.message
          : e.message === 'crypto_provider_rate_limited' ? tr('Market data is temporarily rate-limited. Try again later.')
          : tr('Crypto market data is temporarily unavailable. Your watchlist is unchanged.'));
    } finally {
      if (version === requestVersion.current) {
        requestBusy.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [quote, clearPrices]);

  useEffect(() => {
    setLoading(true);
    clearPrices();
    setError('');
    refresh();
    const update = () => {
      if (document.visibilityState !== 'hidden') refresh(true);
    };
    const timer = window.setInterval(update, 3 * 60 * 1000);
    document.addEventListener('visibilitychange', update);
    return () => {
      ++requestVersion.current;
      requestBusy.current = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [refresh, clearPrices]);

  useEffect(() => {
    setHistoryProvider('');
    if (!selected) { setHistory([]); return undefined; }
    let active = true;
    const controller = new AbortController();
    setHistoryLoading(true);
    loadCryptoHistory(selected.id, quote, range, { signal: controller.signal })
      .then((result) => {
        if (!active) return;
        setHistory(result.points);
        setHistoryProvider(result.points.length ? result.provider || '' : '');
      })
      .catch(error => {
        if (!active) return;
        setHistory([]);
        if (error.code === FEED_OFF) { clearPrices(); setOff(true); }
      })
      .finally(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [selected?.id, quote, range, clearPrices]);

  useEffect(() => {
    if (!coins.length || !alerts.length || !c.setPref) return;
    const result = evaluateCryptoAlerts(alerts, coins);
    if (result.changed) c.setPref('cryptoAlerts', result.alerts);
    result.triggered.forEach((alert) => {
      const title = tr('{symbol} price alert', { symbol: alert.symbol });
      const body = tr(alert.direction === 'above' ? '{name} reached {price} (above {target}).' : '{name} reached {price} (below {target}).',
        { name: alert.name, price: money(alert.price, alert.quote), target: money(alert.target, alert.quote) });
      if (pushGranted()) showSystemNotification(title, body, `crypto-${alert.id}`);
      else c.notify?.(`${title}: ${body} ${tr('Open MOVO and enable notifications for device alerts.')}`);
    });
  }, [coins]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = coins.filter((coin) => !q || coin.name.toLowerCase().includes(q) || coin.symbol.toLowerCase().includes(q));
    return sortCryptoCoins(filtered, sort);
  }, [coins, search, sort]);
  // The free daily list has prices only: no rank, market totals or supply. Nothing empty is shown in their place.
  const ranked = coins.some(coin => coin.rank);
  const measured = selected && [selected.marketCap, selected.volume24h, selected.circulatingSupply, selected.rank].some(Number.isFinite);
  const favorites = watchlist.map((id) => coins.find((coin) => coin.id === id) || savedCoin(id));
  const toggleWatch = (id) => c.setPref?.('cryptoWatchlist', watchlist.includes(id) ? watchlist.filter((x) => x !== id) : [...watchlist, id].slice(0, 100));

  const addPriceAlert = () => {
    const target = Number(alertTarget);
    if (!selected || !Number.isFinite(target) || target <= 0) { c.notify?.(tr('Enter a valid price greater than zero.')); return; }
    const next = [...alerts, { id: `crypto-${selected.id}-${Date.now()}`, coinId: selected.id, name: selected.name, symbol: selected.symbol, direction: alertDirection, target, quote, enabled: true, lastObservedPrice: selected.price, lastTriggeredAt: null }].slice(-50);
    c.setPref?.('cryptoAlerts', next);
    setAlertTarget('');
    c.notify?.(tr('Price alert saved for {symbol}.', { symbol: selected.symbol }));
  };
  const toggleAlert = (id) => c.setPref?.('cryptoAlerts', alerts.map(a => a.id === id ? { ...a, enabled: !a.enabled } : a));
  const deleteAlert = async (id) => {
    const row = alerts.find(a => a.id === id);
    if (!row || !(await confirm({ title: tr('Delete this price alert?'), name: `${row.symbol} · ${row.direction === 'above' ? tr('Above') : tr('Below')} ${money(row.target, row.quote)}`, message: tr('You will no longer be alerted for this price.'), confirmLabel: tr('Delete'), danger: true }))) return;
    c.setPref?.('cryptoAlerts', (c.prefs?.cryptoAlerts || alerts).filter(a => a.id !== id));
  };
  const openHoldingForm = (row = null) => {
    setHoldingEditId(row?.id || null); setHoldingCoin(row?.coinId || coins[0]?.id || '');
    setHoldingQuantity(row ? String(row.quantity) : ''); setHoldingCost(row?.averageCost == null ? '' : String(row.averageCost));
    setHoldingQuote(row?.quote || quote); setHoldingAcquiredAt(row?.acquiredAt ? row.acquiredAt.slice(0, 10) : new Date().toISOString().slice(0, 10));
    setHoldingFormOpen(true);
  };
  const saveHolding = (event) => {
    event.preventDefault();
    const coin = coins.find(item => item.id === holdingCoin)
      || (savedAsset?.coinId === holdingCoin ? { id: savedAsset.coinId, name: savedAsset.name, symbol: savedAsset.symbol } : null);
    if (!coin) { c.notify?.(tr('Select a cryptocurrency available in the current market.')); return; }
    try {
      const row = { id: holdingEditId || (window.crypto?.randomUUID?.() || 'holding-' + Date.now()), coinId: coin.id, name: coin.name, symbol: coin.symbol, quantity: Number(holdingQuantity), averageCost: holdingCost.trim() ? Number(holdingCost) : null, quote: holdingQuote, acquiredAt: holdingAcquiredAt ? new Date(holdingAcquiredAt + 'T12:00:00').toISOString() : null, updatedAt: new Date().toISOString() };
      c.setPref?.('cryptoHoldings', upsertCryptoHolding(holdings, row));
      setHoldingFormOpen(false); setHoldingEditId(null); setHoldingQuantity(''); setHoldingCost(''); setHoldingQuote(quote);
      c.notify?.(holdingEditId ? tr('Holding updated.') : tr('Holding added to your portfolio.'));
    } catch { c.notify?.(tr('Check the quantity and average cost, then try again.')); }
  };
  const deleteHolding = async (id) => {
    const row = holdings.find(item => item.id === id);
    if (!row || !(await confirm(deleteRecord(`${row.name || row.symbol} (${row.symbol})`, { impact: tr('Your portfolio value updates straight away. Your coins on any exchange or wallet are not affected.'), permanent: true })))) return;
    c.setPref?.('cryptoHoldings', (c.prefs?.cryptoHoldings || holdings).filter(item => item.id !== id)); c.notify?.(tr('Holding removed from portfolio.'));
  };

  const requestAlertPermission = async () => {
    const result = await enablePush();
    const granted = result === 'granted';
    setAlertPermission(granted);
    c.notify?.(granted ? tr('Device notifications enabled.') : result === 'unsupported' ? tr('Notifications are not supported on this device.') : tr('Notification permission was not granted. Alerts will only appear inside MOVO while it is open.'));
  };

  const points = useMemo(() => history.map(point => ({ date: point.date, value: point.price })), [history]);

  return <>
    <SubHeader title={trTitle()} className="market-header crypto-market-header" onBack={() => (selected ? closeQuote() : c.go('Menu'))}
      right={<MarketUpdate updatedAt={updatedAt} busy={loading || refreshing} stale={Boolean(error)} quiet={off} onRefresh={() => refresh(true)} />} />
    {selected ? <section className="crypto-detail">
      <button type="button" className="mk-text-button crypto-back" ref={back} onClick={closeQuote}><Icon name="back" size={16} />{tr('Back to market')}</button>
      <div className="card crypto-detail-hero" data-enter="0">
        <div className="crypto-coin-identity"><CryptoLogo coin={selected} size={46} /><span><strong>{selected.name}</strong><small>{selected.symbol}{selected.rank ? ` · ${tr('Rank #{rank}', { rank: selected.rank })}` : ''}</small></span></div>
        <small>{[marketProvider, quote, error && tr('Cached')].filter(Boolean).join(' · ')}
          {Number.isFinite(Date.parse(selected.updatedAt)) && <> · <time dateTime={selected.updatedAt}>{stamp(selected.updatedAt)}</time></>}</small>
        <strong className="crypto-detail-price">{money(selected.price, quote)}</strong>
        <p className="crypto-change-line"><span className={`mk-move crypto-change ${moveTone(selected.change24h)}`}>{changeText(selected.change24h)}</span> {tr('24H')}</p>
        {measured && <div className="crypto-stats">
          <span><small>{tr('Market cap')}</small><strong>{shortMoney(selected.marketCap, quote)}</strong></span>
          <span><small>{tr('24h volume')}</small><strong>{shortMoney(selected.volume24h, quote)}</strong></span>
          <span><small>{tr('Circulating supply')}</small><strong>{Number.isFinite(selected.circulatingSupply) ? `${compact(selected.circulatingSupply)} ${selected.symbol}` : tr('Not available')}</strong></span>
          <span><small>{tr('Market rank')}</small><strong>#{selected.rank || '—'}</strong></span>
        </div>}
        <button type="button" className="crypto-watch-button" onClick={() => toggleWatch(selected.id)}><Icon name="star" filled={watchlist.includes(selected.id)} size={16} />{watchlist.includes(selected.id) ? tr('Remove from watchlist') : tr('Add to watchlist')}</button>
      </div>
      <section className="card crypto-chart-card" data-enter="1">
        <div className="crypto-section-heading"><h2>{selected.symbol} / {quote}</h2></div>
        <MarketChart key={`${selected.id}:${range}:${quote}`} className="crypto-chart" points={points} locale={c.lang?.locale} busy={historyLoading}
          label={tr('{name} historical price chart', { name: selected.name })} formatValue={value => money(value, quote)}
          message={historyLoading ? tr('Loading historical prices…') : points.length < 2 ? tr('Historical prices are not available for this period.') : ''} />
        <div className="mk-seg crypto-ranges" role="group" aria-label={tr('Historical price range')} style={{ '--n': RANGES.length, '--i': RANGES.indexOf(range) }}>{RANGES.map((days) => <button type="button" key={days} aria-pressed={range === days} onClick={() => setRange(days)}>{days === 1 ? tr('24H') : days === 365 ? tr('1Y') : tr('{days}D', { days })}</button>)}</div>
        <small className="crypto-source">{tr('Historical daily price observations')}{historyProvider && ` · ${historyProvider}`}</small>
      </section>
      <section className="card crypto-alert-card">
        <div className="crypto-section-heading"><h2>{tr('Price alerts')}</h2><span>{tr('{count} active', { count: alerts.filter(a => a.enabled).length })}</span></div>
        <p className="crypto-alert-note">{tr('Alerts are checked while MOVO is open and market prices refresh. Device notifications require permission; background delivery is not guaranteed.')}</p>
        <div className="crypto-alert-form">
          <select value={alertDirection} onChange={e => setAlertDirection(e.target.value)} aria-label={tr('Alert direction')}><option value="above">{tr('Rises above')}</option><option value="below">{tr('Falls below')}</option></select>
          <input type="number" min="0.00000001" step="any" value={alertTarget} onChange={e => setAlertTarget(e.target.value)} placeholder={tr('Target in {quote}', { quote })} aria-label={tr('Target price')} />
          <button type="button" onClick={addPriceAlert}>{tr('Add alert')}</button>
        </div>
        {!alertPermission && <button type="button" className="crypto-enable-notifications" onClick={requestAlertPermission}>{tr('Enable device notifications')}</button>}
        {alerts.filter(a => a.coinId === selected.id).map(alert => <div className="crypto-alert-row" key={alert.id}>
          <span><strong>{alert.direction === 'above' ? tr('Above') : tr('Below')} {money(alert.target, alert.quote)}</strong><small>{alert.enabled ? tr('Active') : tr('Paused')} · {alert.lastTriggeredAt ? tr('Last triggered {date}', { date: stamp(alert.lastTriggeredAt) }) : tr('Waiting for price crossing')}</small></span>
          <button type="button" onClick={() => toggleAlert(alert.id)}>{alert.enabled ? tr('Pause') : tr('Enable')}</button>
          <button type="button" onClick={() => deleteAlert(alert.id)} aria-label={tr('Delete alert for {symbol}', { symbol: selected.symbol })}>×</button>
        </div>)}
        {!alerts.some(a => a.coinId === selected.id) && <p className="crypto-empty">{tr('No price alerts for {symbol} yet.', { symbol: selected.symbol })}</p>}
      </section>
    </section> : <>
      <div className="mk-seg crypto-view-switch" style={{ '--n': 2, '--i': marketView === 'portfolio' ? 1 : 0 }} role="tablist" ref={sections} onKeyDown={switchSection} aria-label={tr('Crypto sections')}><button type="button" role="tab" tabIndex={marketView === 'market' ? 0 : -1} aria-selected={marketView === 'market'} onClick={() => setMarketView('market')}>{tr('Market')}</button><button type="button" role="tab" tabIndex={marketView === 'portfolio' ? 0 : -1} aria-selected={marketView === 'portfolio'} onClick={() => setMarketView('portfolio')}>{tr('Portfolio')}{holdings.length > 0 && <span>{holdings.length}</span>}</button></div>
      {off && <MarketNotice title={tr('Crypto prices are off')} text={tr('Crypto prices are not available in MOVO yet. Your watchlist and holdings are kept.')} />}
      {marketView === 'portfolio' ? <section className="crypto-portfolio">
        {!nothingToValue && <section className="crypto-portfolio-overview card">
          <div className="crypto-portfolio-kicker"><small className="crypto-portfolio-label">{tr('Portfolio value')} · {quote}</small>{coins.length > 0 && <span className="crypto-portfolio-live"><i /> {tr('Market-linked')}</span>}</div>
          <strong className="crypto-portfolio-total">{hidden ? '••••' : portfolio.totalValue === null ? '—' : money(portfolio.totalValue, quote)}</strong>
          <div className="crypto-portfolio-metrics"><span><small>{tr('Cost basis')}</small><b>{hidden ? '••••' : portfolio.totalCost === null ? '—' : money(portfolio.totalCost, quote)}</b></span><span><small>{tr('Unrealized P/L')}</small><b className={hidden ? '' : portfolio.profitLoss > 0 ? 'up' : portfolio.profitLoss < 0 ? 'down' : ''}>{hidden ? '••••' : portfolio.profitLoss === null ? '—' : (portfolio.profitLoss > 0 ? '+' : '') + money(portfolio.profitLoss, quote)}</b></span></div>
          <p>{tr('Latest available market reference prices. These are not exchange execution quotes.')}</p>
        </section>}
        {(portfolio.rows.length > 0 || holdingFormOpen) && <div className="mk-title crypto-portfolio-heading"><h2>{tr('Holdings')}</h2><button type="button" className="mk-text-button crypto-portfolio-add" onClick={() => openHoldingForm()} disabled={!coins.length}><Icon name="plus" size={16} />{tr('Add holding')}</button></div>}
        {holdingFormOpen && <form className="crypto-holding-form card" onSubmit={saveHolding}>
          <div className="crypto-holding-form-head"><h3>{holdingEditId ? tr('Update holding') : tr('Add a holding')}</h3><button type="button" className="mk-quiet-button" aria-label={tr('Close holding form')} onClick={() => setHoldingFormOpen(false)}><Icon name="close" size={17} /></button></div>
          <label>{tr('Asset')}<select value={holdingCoin} onChange={e => setHoldingCoin(e.target.value)} required>{savedAsset && <option value={savedAsset.coinId}>{savedAsset.name} ({savedAsset.symbol})</option>}{coins.map(coin => <option key={coin.id} value={coin.id}>{coin.name} ({coin.symbol})</option>)}</select></label>
          <div className="crypto-holding-fields"><label>{tr('Quantity')}<input type="number" min="0.0000000001" step="any" inputMode="decimal" value={holdingQuantity} onChange={e => setHoldingQuantity(e.target.value)} placeholder="0.00" required /></label><label>{tr('Average buy price')} <small>({tr('{quote} per coin', { quote: holdingQuote })})</small><input type="number" min="0" step="any" inputMode="decimal" value={holdingCost} onChange={e => setHoldingCost(e.target.value)} placeholder={tr('Optional')} /></label></div>
          <label>{tr('Acquisition date')}<input type="date" value={holdingAcquiredAt} onChange={e => setHoldingAcquiredAt(e.target.value)} /></label><p className="crypto-holding-hint">{tr('Enter your average acquisition price in {quote}. Holdings keep their original quote currency; MOVO will not convert cost basis without a verified FX rate.', { quote: holdingQuote })}</p>
          <button type="submit" className="crypto-holding-save">{holdingEditId ? tr('Save changes') : tr('Add to portfolio')}</button>
        </form>}
        {portfolio.rows.length ? <div className="crypto-holding-list">{portfolio.rows.map(row => <article className="crypto-holding-row card" key={row.id}>
          <button type="button" className="crypto-holding-main" data-coin={row.id} disabled={!coins.some(item => item.id === row.coinId)} onClick={event => { const coin = coins.find(item => item.id === row.coinId); if (coin) openQuote(event, coin); }}><span className="crypto-holding-mark">{row.symbol.slice(0,4)}</span><span className="crypto-holding-name"><strong>{row.name}</strong><small>{hidden ? '••••' : row.quantity.toLocaleString(getFormatLocale(),{maximumFractionDigits:10})} {row.symbol} · {row.quote}</small></span><span className="crypto-holding-value"><b>{hidden ? '••••' : row.value === null ? '—' : money(row.value, quote)}</b><small className={hidden ? '' : row.profitLoss > 0 ? 'up' : row.profitLoss < 0 ? 'down' : ''}>{hidden ? '••••' : row.profitLoss === null ? tr('Cost/pricing unavailable') : (row.profitLoss > 0 ? '+' : '') + money(row.profitLoss, quote)}</small></span></button>
          <div className="crypto-holding-actions"><button type="button" onClick={() => openHoldingForm(row)}>{tr('Edit')}</button><button type="button" onClick={() => deleteHolding(row.id)}>{tr('Remove')}</button></div>
        </article>)}</div> : !holdingFormOpen && !nothingToValue && <div className="crypto-portfolio-empty card"><AriesMascot state={coins.length ? 'welcome' : 'sleeping'} size={104} /><h3>{tr('Your portfolio starts here')}</h3><p>{tr('Add the crypto you already own. MOVO tracks market value and unrealized performance without mixing it into your cash balance.')}</p><button type="button" onClick={() => openHoldingForm()} disabled={!coins.length}>{tr('Add your first holding')}</button>{!coins.length && <small>{tr('Market prices must be available before adding a priced asset.')}</small>}</div>}
        <p className="crypto-portfolio-disclaimer">{tr('Manual holdings only. Stored in MOVO preferences. Portfolio value is excluded from available cash, income and expense totals.')}</p>
      </section> : <>
      <div className="adaptive-crypto-market">
        <section className="crypto-market-section" {...enter(0)}>
          <div className="mk-title"><h2>{tr('Watchlist')}</h2>{coins.length > 0 && <small>{daily ? tr('Updated once a day') : tr('Auto-refresh · 3 min')}</small>}</div>
          {watchlist.length ? <div className="crypto-watchlist"><div className={`crypto-watchlist-items${coins.length || loading ? '' : ' is-names'}`}>{favorites.map((coin) => (Number.isFinite(coin.price)
            ? <button type="button" className="card crypto-watch-item" key={coin.id} data-coin={coin.id} onClick={event => openQuote(event, coin)}>
              <span className="crypto-watch-top"><CryptoLogo coin={coin} size={30} /><strong>{coin.symbol}</strong><span className={`mk-move crypto-watch-change ${moveTone(coin.change24h)}`}>{changeText(coin.change24h)}</span></span>
              <span className="crypto-watch-meta"><small>{coin.name}</small><b>{money(coin.price, quote)}</b></span>
            </button>
            : <div className="card crypto-watch-item is-name" key={coin.id}>
              <CryptoLogo coin={coin} size={30} />
              <span className="crypto-watch-meta"><strong>{coin.name}</strong><small>{coin.symbol}{coins.length > 0 && ` · ${tr('Price unavailable')}`}</small></span>
              <button type="button" className="mk-quiet-button crypto-star is-on" onClick={() => toggleWatch(coin.id)} aria-label={tr('Remove {name} from watchlist', { name: coin.name })}><Icon name="star" filled size={17} /></button>
            </div>))}</div></div>
            : <p className="card crypto-empty">{tr('Star a coin to keep it here.')}</p>}
        </section>
        {!off && <section className="crypto-market-section" {...enter(1)}>
          <div className="mk-title"><h2>{ranked || !coins.length ? tr('Top cryptocurrencies') : tr('Cryptocurrencies')}</h2>{coins.length > 0 && <small>{tr('{count} assets', { count: coins.length })} · {quote}</small>}</div>
          {loading ? <div className="card pad"><Skeleton lines={5} label={tr('Loading crypto market…')} /></div> : error && !coins.length ? <div className="card crypto-error" role="status"><Icon name="info" size={20} /><div><p>{error}</p><button type="button" className="mk-text-button" onClick={() => refresh(true)} disabled={refreshing}>{tr('Try again')}</button></div></div> : <div className="card mk-list crypto-list">
            <label className="mk-search crypto-search"><Icon name="search" size={17} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tr('Search name or symbol')} aria-label={tr('Search cryptocurrencies')} /></label>
            <div className="mk-seg crypto-sort" role="group" aria-label={tr('Sort cryptocurrency market')} style={{ '--n': 3, '--i': ['rank', 'change', 'price'].indexOf(sort) }}>{[['rank',ranked ? tr('Market cap') : tr('Default')],['change',tr('24h change')],['price',tr('Price')]].map(([key,label]) => <button type="button" key={key} aria-pressed={sort === key} onClick={() => setSort(key)}>{label}</button>)}</div>
            {visible.map((coin) => <article className="crypto-row" key={coin.id}>
              <button type="button" className="crypto-row-main" data-coin={coin.id} onClick={event => openQuote(event, coin)}>
                {ranked && <span className="crypto-rank">{coin.rank || '—'}</span>}<CryptoLogo coin={coin} size={34} /><span className="crypto-coin-name"><strong>{coin.name}</strong><small>{coin.symbol}</small></span>
                <span className="crypto-price"><strong>{money(coin.price, quote)}</strong><small className={moveTone(coin.change24h)}>{changeText(coin.change24h)}</small></span>
              </button>
              <button type="button" className={`mk-quiet-button crypto-star${watchlist.includes(coin.id) ? ' is-on' : ''}`} onClick={() => toggleWatch(coin.id)} aria-label={watchlist.includes(coin.id) ? tr('Remove {name} from watchlist', { name: coin.name }) : tr('Add {name} to watchlist', { name: coin.name })}><Icon name="star" filled={watchlist.includes(coin.id)} size={17} /></button>
            </article>)}
            {!visible.length && <p className="crypto-empty">{tr('No cryptocurrencies match your search.')}</p>}
          </div>}
          {error && coins.length > 0 && <p className="crypto-warning" role="status">{error}</p>}
        </section>}
      </div>
      <section className="mk-footnote crypto-provider-note"><strong>{tr('Source')}{marketProvider && ` · ${marketProvider}`}</strong><p>{daily ? tr('One reference price a day from a free public list, not a live exchange quote. MOVO does not trade or hold cryptocurrency.') : tr('Prices are delayed reference data, not live exchange quotes. Market data updates are subject to provider refresh intervals and API limits. MOVO does not trade or custody cryptocurrency.')}</p>{!off && <p>{tr('Last provider update: {date}', { date: updatedAt ? stamp(updatedAt) : tr('Not available') })}</p>}</section>
      {coins.length > 0 && <BrandNotice />}
      </>}
    </>}
  </>;
}
function trTitle() { return tr('Crypto market'); }

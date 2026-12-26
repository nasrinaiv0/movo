/*
 * Stock prices on the website come from TradingView's free widgets, shown in their own frame (owner, 2026-12-24).
 * This file decides which TradingView symbol a company has and builds the frame's address. It never reads prices.
 * Checked against the live widget on 2026-12-24. A company without a checked listing shows no chart instead of a wrong one.
 */
export const CHART_HOST = 'https://www.tradingview-widget.com';
const SITE = 'https://www.tradingview.com';

const words = text => text.trim().split(/\s+/);
/** US symbols MOVO lists itself, by exchange. Anything else needs the exchange from the company directory. */
const US_LISTINGS = new Map([
  ...words(`AAPL NVDA MSFT GOOG GOOGL AMZN META AVGO TSLA MU AMD ASML COST CSCO PLTR INTC NFLX PANW TXN AMAT AMGN
    LRCX CRWD GILD PEP SHOP WMT LIN ADBE`).map(symbol => [symbol, 'NASDAQ']),
  ...words(`TSM BRK-B LLY JPM V XOM JNJ MA ABBV CVX KO PG MRK ORCL UNH HD BAC GE PM NVS HSBC AZN MS SHEL RY SAP
    BABA RTX TM WFC TMO GS CAT MUFG IBM AXP GEV DIS DELL ANET TD BHP ABT MCD C TTE VZ BLK NEE SONY NVO`).map(symbol => [symbol, 'NYSE']),
  ['TCEHY', 'OTC'],
]);
const DIRECTORY_EXCHANGES = { NASDAQ: 'NASDAQ', NYSE: 'NYSE', CBOE: 'CBOE', OTC: 'OTC' };
const SUFFIX_EXCHANGES = { SS: 'SSE', SW: 'SIX', PA: 'EURONEXT', AS: 'EURONEXT', DE: 'XETR', MC: 'BME', AX: 'ASX', NS: 'BSE' };
/** Listings outside the US that were seen working. Hong Kong, Saudi, Korean and Abu Dhabi shares show no price there. */
const CHECKED_ABROAD = new Set(words(`601939.SS 688825.SS 601288.SS 601398.SS 601988.SS 600519.SS 601857.SS 600941.SS
  RO.SW NESN.SW OR.PA MC.PA PRX.AS SIE.DE ALV.DE ITX.MC CBA.AX RELIANCE.NS`));

const PRIVATE = 'SPCX'; // SpaceX in MOVO's ranking. A traded fund uses the same letters.

/** `NASDAQ:AAPL` for a company, or '' when no listing is known. `exchange` is what the company directory returned. */
export function chartSymbol(symbol, exchange = '') {
  const [ticker, savedExchange = ''] = String(symbol || '').toUpperCase().split(':');
  if (CHECKED_ABROAD.has(ticker)) {
    const [code, suffix] = ticker.split('.');
    return SUFFIX_EXCHANGES[suffix] + ':' + code;
  }
  if (ticker === PRIVATE || !/^[A-Z]{1,5}(-[A-Z])?$/.test(ticker)) return '';
  const venue = US_LISTINGS.get(ticker) || DIRECTORY_EXCHANGES[String(savedExchange || exchange).toUpperCase()];
  return venue ? venue + ':' + ticker.replace('-', '.') : '';
}

/** Where TradingView shows the same prices on its own site. The link stays visible beside every frame. */
export const chartPage = listing => SITE + (listing ? '/symbols/' + listing.replace(':', '-') + '/' : '/markets/');

const LOCALES = { ar: 'ar_AE', zh: 'zh_CN', es: 'es', it: 'it', de: 'de_DE', fr: 'fr', pt: 'br', ja: 'ja', ko: 'kr' };
const RISE = '18,161,80';
const FALL = '229,72,77';

function frameUrl(widget, settings, { language, dark }) {
  const shared = {
    width: '100%', height: '100%', isTransparent: true, colorTheme: dark ? 'dark' : 'light',
    utm_source: 'movo.nasrinai.com', utm_medium: 'widget', utm_campaign: widget, 'page-uri': 'movo.nasrinai.com/',
  };
  return `${CHART_HOST}/embed-widget/${widget}/?locale=${LOCALES[language] || 'en'}#`
    + encodeURIComponent(JSON.stringify({ ...shared, ...settings }));
}

const LIST_ROW = 60;
const LIST_FOOT = 40; // Keeps TradingView's logo below the last price.
export const priceListHeight = count => count * LIST_ROW + LIST_FOOT;

/** Live rows for a watchlist: `[{ listing: 'NASDAQ:AAPL', name: 'Apple' }]`. */
export function priceListUrl(rows, look) {
  return frameUrl('market-overview', {
    dateRange: '1M', showChart: false, showSymbolLogo: true, showFloatingTooltip: false,
    tabs: [{ title: 'Watchlist', symbols: rows.map(row => ({ s: row.listing, d: row.name })) }],
  }, look);
}

/** One company's price, change and chart. */
export function priceChartUrl({ listing, name }, look) {
  return frameUrl('symbol-overview', {
    symbols: [[name, listing + '|1M']], chartOnly: false, autosize: true, chartType: 'area', changeMode: 'price-and-percent',
    hideDateRanges: false, hideMarketStatus: false, hideSymbolLogo: true, scalePosition: 'right', scaleMode: 'Normal',
    fontSize: '12', noTimeScale: false, lineWidth: 2, lineType: 0,
    dateRanges: ['1d|1', '1m|30', '3m|60', '12m|1D', '60m|1W', 'all|1M'],
    upColor: `rgb(${RISE})`, downColor: `rgb(${FALL})`, borderUpColor: `rgb(${RISE})`, borderDownColor: `rgb(${FALL})`,
    lineColor: `rgb(${RISE})`, topColor: `rgba(${RISE},.16)`, bottomColor: `rgba(${RISE},0)`,
    gridLineColor: 'rgba(128,128,128,.08)',
  }, look);
}

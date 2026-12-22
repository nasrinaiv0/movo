import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import StocksMarket, { formatStocksLastUpdate } from './StocksMarket';
import { TOP_GLOBAL_STOCKS } from '../data/topGlobalStocks';
import { loadStockHistory, loadStockQuote, onStockFeedDisabled, searchStocks } from '../lib/stocks';
import { createPrivateStockFeed, supportsPrivateStockFeed } from '../lib/privateStockFeed';

jest.mock('../lib/stocks', () => ({
  onStockFeedDisabled: jest.fn(),
  loadStockQuote: jest.fn(),
  loadStockHistory: jest.fn(),
  searchStocks: jest.fn()
}));
jest.mock('../lib/privateStockFeed', () => ({
  ...jest.requireActual('../lib/privateStockFeed'),
  createPrivateStockFeed: jest.fn(),
  supportsPrivateStockFeed: jest.fn(),
}));
global.IS_REACT_ACT_ENVIRONMENT = true;

const quote = (symbol, fetchedAt='2026-11-06T00:02:00.000Z') => ({
  quote: { symbol, name: symbol === 'AAPL' ? 'Apple' : symbol, currency: 'USD',
    exchange: 'NASDAQ', price: 123.45, changePercent: -0.02 },
  provider: 'Twelve Data', fetchedAt
});

let root, container;
beforeEach(() => {
  supportsPrivateStockFeed.mockReturnValue(false);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  loadStockHistory.mockResolvedValue({ points: [] });
  loadStockQuote.mockImplementation(symbol => Promise.resolve(quote(symbol)));
  searchStocks.mockResolvedValue([]);
});

test('the personal feed stays separate from the licensed feed and clears on an account switch', async () => {
  supportsPrivateStockFeed.mockReturnValue(true);
  const privateQuote = jest.fn().mockResolvedValue(quote('AAPL'));
  const c = { session: { user: { id: 'first-owner' } }, prefs: { stockWatchlist: ['AAPL'] } };
  createPrivateStockFeed.mockReturnValue({ loadStockQuote: privateQuote, loadStockHistory: jest.fn() });
  await renderScreen(c);
  expect(loadStockQuote).toHaveBeenCalledTimes(1);
  const form = container.querySelector('.stock-provider form');
  const key = 'fictional-stocks-token';
  form.querySelector('input').value = key;
  await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  expect(createPrivateStockFeed).toHaveBeenCalledWith(key);
  expect(privateQuote).toHaveBeenCalledWith('AAPL', { force: false });
  expect(loadStockQuote).toHaveBeenCalledTimes(1);
  expect(container.querySelector('.stock-provider input').value).toBe('');
  expect(container.textContent).toContain('Market Data · Previous session');
  await renderScreen({ ...c, session: { user: { id: 'other-owner' } } });
  expect(container.textContent).not.toContain('Market Data · Previous session');
  expect(privateQuote).toHaveBeenCalledTimes(1);
  expect(loadStockQuote).toHaveBeenCalledTimes(2);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

async function renderScreen(c={ prefs: { stockWatchlist: ['AAPL'] }, base: 'USD', go: jest.fn(), setPref: jest.fn() }) {
  await act(async () => {
    root.render(<StocksMarket c={c}/>);
    await new Promise(resolve => setTimeout(resolve, 20));
  });
}

test('shows 100 ranked companies after My Watchlist without 100 automatic quote requests', async () => {
  await renderScreen();
  const watch = container.querySelector('.stock-section:not(.stock-top-global)');
  const directory = container.querySelector('.stock-top-global');
  expect(watch).not.toBeNull();
  expect(directory).not.toBeNull();
  expect(TOP_GLOBAL_STOCKS).toHaveLength(100);
  expect(new Set(TOP_GLOBAL_STOCKS.map(item => item.symbol)).size).toBe(100);
  expect(container.textContent).toContain('100 companies');
  expect(directory.querySelectorAll('.stock-global-row')).toHaveLength(100);
  expect(directory.querySelector('.stock-global-row .stock-global-rank').textContent).toBe('1');
  expect(directory.querySelectorAll('.stock-logo[src*="google.com/s2/favicons"]')).toHaveLength(100);
  expect(loadStockQuote).toHaveBeenCalledTimes(1);
  expect(loadStockQuote).toHaveBeenCalledWith('AAPL', {force:false});
  expect(container.querySelector('.stock-update-copy time').dateTime).toBe('2026-11-06T00:02:00.000Z');
  expect(container.textContent).toContain('Last Update');
  expect(container.textContent).toContain('Quotes load as you browse');
  expect(formatStocksLastUpdate(null)).toBe('Awaiting market data');
  expect(formatStocksLastUpdate('invalid')).toBe('Awaiting market data');
});

test('animates the refresh icon while loading and shows only the provider timestamp after a successful response', async () => {
  await renderScreen();
  let resolve;
  loadStockQuote.mockImplementationOnce(() => new Promise(r => { resolve = r; }));
  const refresh = container.querySelector('button[aria-label="Refresh stock quotes"]');
  expect(refresh).not.toBeNull();
  act(() => refresh.click());
  expect(container.querySelector('.stock-refresh-icon.is-loading')).not.toBeNull();
  expect(container.querySelector('button[aria-label="Refreshing stock quotes"]').disabled).toBe(true);
  expect(container.querySelector('.stock-update-copy time').dateTime).toBe('2026-11-06T00:02:00.000Z');
  await act(async () => {
    resolve(quote('AAPL', '2026-11-06T05:45:00.000Z'));
    await new Promise(r => setTimeout(r, 0));
  });
  expect(container.querySelector('.stock-refresh-icon.is-loading')).toBeNull();
  expect(container.querySelector('.stock-update-copy time').dateTime).toBe('2026-11-06T05:45:00.000Z');
  expect(container.querySelector('button[aria-label="Refresh stock quotes"]').disabled).toBe(false);
});

test('opens a ranked company and fetches a quote on demand, not an invented price', async () => {
  await renderScreen();
  const row = container.querySelector('button[aria-label="View Shopify SHOP stock details"]');
  expect(row).not.toBeNull();
  await act(async () => {
    row.click();
    await new Promise(resolve => setTimeout(resolve, 20));
  });
  expect(loadStockQuote).toHaveBeenCalledWith('SHOP');
  expect(loadStockHistory).toHaveBeenCalledWith('SHOP', 90);
  expect(container.querySelector('.stock-detail')).not.toBeNull();
  expect(container.textContent).toContain('Shopify');
  expect(container.textContent).toContain('$123.45');
});

test('lazy Top 100 prices show provider-reported value and signed daily percentage only for visible rows', async () => {
  const observers = [];
  const original = global.IntersectionObserver;
  global.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; this.nodes = []; observers.push(this); }
    observe(node) { this.nodes.push(node); }
    disconnect() {}
  };
  try {
    await renderScreen();
    // Visibility is opt-in. The directory does not request quotes for all 100.
    expect(loadStockQuote.mock.calls.map(([symbol]) => symbol)).toEqual(['AAPL']);
    const rank = container.querySelectorAll('.stock-global-row')[2]; // Microsoft
    const target = rank.querySelector('.stock-global-price');
    expect(target.textContent).toBe('——');
    const observer = observers.find(o => o.nodes.includes(target));
    expect(observer).toBeTruthy();
    await act(async () => {
      observer.callback([{ isIntersecting: true }]);
      await new Promise(resolve => setTimeout(resolve, 30));
    });
    expect(loadStockQuote).toHaveBeenCalledWith('MSFT');
    expect(target.querySelector('strong').textContent).toBe('$123.45');
    expect(target.querySelector('small').textContent).toBe('-0.02%');
    expect(target.querySelector('small').classList.contains('down')).toBe(true);
    const privateRow = container.querySelectorAll('.stock-global-row')[7];
    expect(privateRow.querySelector('.stock-global-price strong').textContent).toBe('Private');
    expect(loadStockQuote.mock.calls.map(([symbol]) => symbol)).not.toContain('SPCX');
  } finally { global.IntersectionObserver = original; }
});

test('unavailable price/percentage never default to fabricated zero percent', () => {
  const {formatStockMove} = require('./StocksMarket');
  expect(formatStockMove(null)).toBe('—');
  expect(formatStockMove(undefined)).toBe('—');
  expect(formatStockMove(0)).toBe('0.00%');
  expect(formatStockMove(-1.256)).toBe('-1.26%');
  expect(formatStockMove(1.25)).toBe('+1.25%');
});

test('delayed detail distinguishes the quote date from retrieval and labels cached rows', async () => {
  const data = quote('AAPL');
  data.quote.timestamp = '2026-11-02 16:00:00';
  loadStockQuote.mockResolvedValueOnce({ ...data, stale: true, delayed: true });
  await renderScreen();
  expect(container.querySelector('.stock-watch-row').textContent).toMatch(/refresh unavailable|cached/i);
  await act(async () => container.querySelector('.stock-watch-row').click());
  const detail = container.querySelector('.stock-detail');
  expect(detail.textContent).toContain(data.provider);
  expect(detail.textContent).toContain('2026-11-02');
  expect(detail.textContent).toContain('16:00:00');
  expect(detail.textContent).toContain('USD');
  expect(detail.textContent).toMatch(/refresh unavailable|cached/i);
  expect(detail.textContent).not.toMatch(/today/i);
  expect(container.querySelector('.stock-update-copy time').hasAttribute('datetime')).toBe(false);
});

test('a private listing never displays a fabricated public quote or history', async () => {
  await renderScreen();
  await act(async () => container.querySelector('.stock-global-row:nth-child(8) .stock-global-detail').click());
  expect(container.querySelector('.stock-detail').textContent).toContain('Not publicly listed');
  expect(container.querySelector('.stock-detail').textContent).not.toContain('$123.45');
  expect(loadStockQuote).not.toHaveBeenCalledWith('SPCX');
  expect(loadStockHistory).not.toHaveBeenCalled();
});

test('small and nonstandard-currency prices stay precise without inventing a currency', () => {
  const { formatLicensedQuotePrice } = require('./StocksMarket');
  expect(formatLicensedQuotePrice(0.0000000321, 'USD')).toBe('$0.0000000321');
  expect(formatLicensedQuotePrice(0.0000000321, null)).toBe('0.0000000321');
  expect(formatLicensedQuotePrice(123.456789, 'USD')).toBe('$123.456789');
  expect(formatLicensedQuotePrice(NaN, 'USD')).toBe('—');
});

test('history waits for its own range and announces a failure distinctly', async () => {
  let reject;
  loadStockHistory.mockReturnValueOnce(new Promise((resolve, fail) => { reject = fail; }));
  await renderScreen();
  await act(async () => container.querySelector('.stock-watch-row').click());
  expect(container.querySelector('.stock-detail').textContent).not.toContain('Historical prices unavailable');
  await act(async () => reject(new Error('offline')));
  expect(container.querySelector('.stock-detail [role="status"]').textContent).toMatch(/unavailable/i);
});

test('a watchlist with only an unlisted company has no provider failure', async () => {
  await renderScreen({ prefs: { stockWatchlist: ['SPCX'] }, base:'USD', go:jest.fn(), setPref:jest.fn() });
  expect(loadStockQuote).not.toHaveBeenCalledWith('SPCX', expect.anything());
  expect(container.textContent).not.toContain('Stock quotes are temporarily unavailable');
});

describe('when MOVO has no approved price feed', () => {
  const off = () => Promise.reject(Object.assign(new Error('off'), { code: 'stocks_provider_not_configured' }));
  let switchOff;
  beforeEach(() => {
    onStockFeedDisabled.mockImplementation(listener => { switchOff = listener; return () => {}; });
    loadStockQuote.mockImplementation(() => { switchOff?.(); return off(); });
    loadStockHistory.mockImplementation(() => { switchOff?.(); return off(); });
  });
  afterEach(() => onStockFeedDisabled.mockReset());

  test('says so once, keeps company names and shows no empty or red prices', async () => {
    await renderScreen({ prefs: { stockWatchlist: ['MSFT', 'GOOG'] }, go: jest.fn(), setPref: jest.fn() });
    expect(container.querySelectorAll('.mk-notice')).toHaveLength(1);
    expect(container.querySelector('.stock-watch-row').textContent).toContain('Microsoft');
    expect(container.textContent).not.toContain('—');
    expect(container.querySelector('.down')).toBeNull();
    expect(container.querySelectorAll('.stock-global-row')).toHaveLength(100);
    expect(container.querySelector('.stock-global-price')).toBeNull();
  });

  test('a company stays open and asks for no price', async () => {
    await renderScreen();
    loadStockQuote.mockClear();
    await act(async () => {
      container.querySelector('button[aria-label="View Shopify SHOP stock details"]').click();
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    expect(container.querySelector('.stock-detail').textContent).toContain('Shopify');
    expect(loadStockQuote).not.toHaveBeenCalled();
    expect(loadStockHistory).not.toHaveBeenCalled();
  });

  test('prices return after a successful refresh', async () => {
    await renderScreen();
    loadStockQuote.mockImplementation(symbol => Promise.resolve(quote(symbol)));
    await act(async () => {
      container.querySelector('.stock-refresh-button').click();
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    expect(container.querySelector('.mk-notice')).toBeNull();
    expect(container.querySelector('.stock-watch-row').textContent).toContain('$123.45');
  });
});

test('a temporary failure is not described as prices being off', async () => {
  loadStockQuote.mockRejectedValue(new Error('offline'));
  await renderScreen();
  expect(container.querySelector('.mk-notice')).toBeNull();
  expect(container.textContent).toContain('Stock quotes are temporarily unavailable.');
  expect(container.querySelector('.stock-watch-row .down')).toBeNull();
});

test('a company can be added to the watchlist from its own page', async () => {
  const setPref = jest.fn();
  await renderScreen({ prefs: { stockWatchlist: ['AAPL'] }, go: jest.fn(), setPref });
  await act(async () => container.querySelector('button[aria-label="View Shopify SHOP stock details"]').click());
  await act(async () => container.querySelector('.stock-track').click());
  expect(setPref).toHaveBeenCalledWith('stockWatchlist', ['AAPL', 'SHOP']);
});

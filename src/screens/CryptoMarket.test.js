import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import CryptoMarket from './CryptoMarket';
import { loadCryptoMarkets, loadCryptoHistory } from '../lib/crypto';
jest.mock('../lib/crypto', () => ({ loadCryptoMarkets: jest.fn(), loadCryptoHistory: jest.fn(), sortCryptoCoins: coins => coins }));
global.IS_REACT_ACT_ENVIRONMENT = true;
test('renders a single watchlist, updates an open price detail and switches to holdings', async () => {
  const coin = { id: 'btc-bitcoin', name: 'Bitcoin', symbol: 'BTC', price: 100, rank: 1, change24h: 2, updatedAt: '2026-11-06T00:00:00Z' };
  loadCryptoMarkets.mockResolvedValue({ coins: [coin] }); loadCryptoHistory.mockResolvedValue({ points: [] });
  const el = document.createElement('div'); document.body.appendChild(el); const root = createRoot(el);
  await act(async () => root.render(<CryptoMarket c={{ base: 'PHP', prefs: {}, go: jest.fn(), updatePrefs: jest.fn() }} />));
  expect(el.querySelectorAll('.crypto-watchlist')).toHaveLength(1);
  expect(el.querySelectorAll('.crypto-watch-row')).toHaveLength(0);
  await act(async () => el.querySelector('.crypto-row-main').click());
  expect(el.querySelector('.crypto-detail-price').textContent).toContain('100');
  loadCryptoMarkets.mockResolvedValue({ coins: [{ ...coin, price: 125 }] });
  await act(async () => el.querySelector('.screen-header .round-button').click());
  expect(el.querySelector('.crypto-detail-price').textContent).toContain('125');
  await act(async () => el.querySelector('.crypto-back').click());
  await act(async () => el.querySelectorAll('[role="tab"]')[1].click());
  expect(el.querySelector('.crypto-portfolio')).not.toBeNull();
  act(() => root.unmount()); el.remove();
});

test('crypto telemetry follows refresh state and preserves the provider timestamp after failure', async () => {
  const coin = { id: 'btc-bitcoin', name: 'Bitcoin', symbol: 'BTC', price: 100, updatedAt: '2026-11-06T00:00:00Z' };
  loadCryptoMarkets.mockResolvedValue({ coins: [coin, { ...coin, id: 'invalid', updatedAt: 'not-a-date' }] });
  const el = document.createElement('div'); const root = createRoot(el);
  await act(async () => root.render(<CryptoMarket c={{ base: 'PHP', prefs: {}, go: jest.fn() }} />));
  expect(el.querySelector('.market-update time').dateTime).toBe('2026-11-06T00:00:00.000Z');
  let reject;
  loadCryptoMarkets.mockReturnValueOnce(new Promise((resolve, fail) => { reject = fail; }));
  await act(async () => el.querySelector('.market-refresh-button').click());
  expect(el.querySelector('.market-update').classList.contains('is-updating')).toBe(true);
  expect(el.querySelector('.market-refresh-button').disabled).toBe(true);
  await act(async () => reject(new Error('offline')));
  expect(el.querySelector('.market-update').classList.contains('is-updating')).toBe(false);
  expect(el.querySelector('.market-update').textContent).toContain('Refresh unavailable');
  expect(el.querySelector('.market-update time').dateTime).toBe('2026-11-06T00:00:00.000Z');
  expect(el.querySelector('.market-refresh-button').disabled).toBe(false);
  loadCryptoMarkets.mockResolvedValueOnce({ stale: true, coins: [coin] });
  await act(async () => el.querySelector('.market-refresh-button').click());
  expect(el.querySelector('.market-update').classList.contains('is-stale')).toBe(true);
  act(() => root.unmount());
});

test('a previous currency request cannot overwrite the current market or its update time', async () => {
  let resolveOld;
  loadCryptoMarkets.mockReturnValueOnce(new Promise(resolve => { resolveOld = resolve; }));
  const el = document.createElement('div'); const root = createRoot(el);
  const c = { prefs: {}, go: jest.fn() };
  await act(async () => root.render(<CryptoMarket c={{ ...c, base: 'PHP' }} />));
  loadCryptoMarkets.mockResolvedValueOnce({ coins: [{ id: 'btc-bitcoin', name: 'Bitcoin', symbol: 'BTC', price: 100, updatedAt: '2026-11-06T01:00:00Z' }] });
  await act(async () => root.render(<CryptoMarket c={{ ...c, base: 'USD' }} />));
  await act(async () => resolveOld({ coins: [{ id: 'btc-bitcoin', name: 'Bitcoin', symbol: 'BTC', price: 999, updatedAt: '2026-11-05T00:00:00Z' }] }));
  expect(el.querySelector('.market-update time').dateTime).toBe('2026-11-06T01:00:00.000Z');
  expect(el.querySelector('.crypto-price').textContent).toContain('$100.00');
  act(() => root.unmount());
});

test('provider approval withdrawal clears visible prices and leaves saved holdings editable', async () => {
  const coin = { id: 'btc-bitcoin', name: 'Bitcoin', symbol: 'BTC', price: 100, updatedAt: null };
  const holding = { id: 'saved', coinId: coin.id, name: coin.name, symbol: coin.symbol, quantity: 2, averageCost: 80, quote: 'PHP' };
  const setPref = jest.fn();
  loadCryptoMarkets.mockResolvedValueOnce({ coins: [coin], provider: 'CoinBeacon' });
  const el = document.createElement('div'); document.body.appendChild(el); const root = createRoot(el);
  try {
    await act(async () => root.render(<CryptoMarket c={{ base: 'PHP', prefs: { cryptoHoldings: [holding] }, setPref, go: jest.fn() }} />));
    expect(el.querySelector('.crypto-provider-note strong').textContent).toBe('Source · CoinBeacon');
    loadCryptoMarkets.mockRejectedValueOnce(Object.assign(new Error('disabled'), { code: 'crypto_provider_not_configured' }));
    await act(async () => el.querySelector('.market-refresh-button').click());
    expect(el.querySelector('.crypto-row-main')).toBeNull();
    expect(el.querySelector('.crypto-provider-note strong').textContent).toBe('Source');
    await act(async () => el.querySelectorAll('[role="tab"]')[1].click());
    await act(async () => el.querySelector('.crypto-holding-actions button').click());
    expect(el.querySelector('.crypto-holding-form select').value).toBe(coin.id);
    await act(async () => el.querySelector('.crypto-holding-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(setPref).toHaveBeenCalledWith('cryptoHoldings', [expect.objectContaining(holding)]);
  } finally {
    act(() => root.unmount());
    el.remove();
  }
});

describe('market quote detail', () => {
  const coin = {
    id: 'test-coin', name: 'Synthetic test coin', symbol: 'TEST', rank: 3,
    price: 0.000000012345, change24h: null, updatedAt: '2026-11-01T13:44:51Z',
  };
  let host, root;
  beforeEach(async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    loadCryptoHistory.mockResolvedValue({ points: [] });
    loadCryptoMarkets.mockResolvedValue({ provider: 'Synthetic', stale: true, coins: [
      coin, { ...coin, id: 'other-coin', symbol: 'OTHER', updatedAt: '2026-11-02T01:00:00Z' },
    ] });
    await act(async () => root.render(<CryptoMarket c={{ base: 'USD', prefs: {}, go: jest.fn() }} />));
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); });

  test('does not round a tiny quote to zero or color a missing move as a gain', async () => {
    expect(host.querySelector('.crypto-price strong').textContent).toContain('0.000000012345');
    await act(async () => host.querySelector('.crypto-row-main').click());
    expect(host.querySelector('.crypto-detail-price').textContent).toContain('0.000000012345');
    expect(host.querySelector('.crypto-change.up, .crypto-change.down')).toBeNull();
    expect(host.querySelector('.crypto-chart-card').textContent).not.toContain('0.000000012345');
  });

  test('cached detail identifies this asset’s source, timestamp and currency, even with a newer peer', async () => {
    await act(async () => host.querySelector('.crypto-row-main').click());
    const detail = host.querySelector('.crypto-detail-hero');
    expect(detail.textContent).toContain('Synthetic');
    expect(detail.textContent).toContain('USD');
    expect(detail.textContent).toMatch(/cached|refresh unavailable/i);
    expect(Date.parse(detail.querySelector('time')?.dateTime)).toBe(Date.parse(coin.updatedAt));
  });

  test('a dropped asset cannot carry a previous price into a refreshed market', async () => {
    await act(async () => host.querySelector('.crypto-row-main').click());
    loadCryptoMarkets.mockResolvedValueOnce({ provider: 'Other source', coins: [{ ...coin, id: 'other-coin', symbol: 'OTHER' }] });
    await act(async () => host.querySelector('.market-refresh-button').click());
    expect(host.querySelector('.crypto-detail-price')?.textContent || '—').toBe('—');
    expect(host.querySelector('.crypto-row-main').textContent).toContain('OTHER');
  });

  test('switches sections with the keyboard and restores focus when leaving a quote', async () => {
    const tabs = host.querySelectorAll('[role="tab"]');
    tabs[0].focus();
    await act(async () => tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
    expect(document.activeElement).toBe(tabs[1]);
    expect(host.querySelector('.crypto-portfolio')).not.toBeNull();
    await act(async () => tabs[0].click());
    const row = host.querySelector('.crypto-row-main');
    row.focus();
    await act(async () => row.click());
    expect(document.activeElement).toBe(host.querySelector('.crypto-back'));
    await act(async () => host.querySelector('.crypto-back').click());
    expect(document.activeElement).toBe(host.querySelector('.crypto-row-main'));
  });
});

test('hidden balances mask personal holdings and gains while keeping position controls available', async () => {
  const coin = { id: 'qa-asset', symbol: 'SYN', name: 'Synthetic', price: 2.50 };
  const holding = { id: 'saved', coinId: coin.id, name: coin.name, symbol: coin.symbol, quantity: 987, averageCost: 2, quote: 'USD' };
  const el = document.createElement('div');
  const root = createRoot(el);
  loadCryptoMarkets.mockResolvedValueOnce({ coins: [coin] });
  try {
    await act(async () => root.render(<CryptoMarket c={{ show: false, base: 'USD', prefs: { cryptoHoldings: [holding] } }} />));
    await act(async () => el.querySelectorAll('[role="tab"]')[1].click());
    const portfolio = el.querySelector('.crypto-portfolio');
    expect(portfolio.textContent).not.toMatch(/987|2,467|1,974|493\.50/);
    expect(portfolio.querySelector('.crypto-portfolio-total').textContent).toContain('•••');
    expect(portfolio.querySelector('.crypto-holding-actions button').disabled).toBe(false);
  } finally { act(() => root.unmount()); }
});

describe('when prices cannot be shown', () => {
  let host, root, setPref;
  const show = async (failure, prefs = {}) => {
    setPref = jest.fn();
    loadCryptoMarkets.mockReset().mockRejectedValue(failure);
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
    await act(async () => root.render(<CryptoMarket c={{ base: 'PHP', prefs, setPref, go: jest.fn() }} />));
  };
  afterEach(() => { act(() => root.unmount()); host.remove(); });

  test('no approved feed: one notice, saved coins by name, no empty prices or dead controls', async () => {
    await show(Object.assign(new Error('off'), { code: 'crypto_provider_not_configured' }), { cryptoWatchlist: ['btc-bitcoin', 'near-near-protocol'] });
    expect(host.querySelectorAll('.mk-notice')).toHaveLength(1);
    expect(host.querySelector('.crypto-watchlist').textContent).toContain('Bitcoin');
    expect(host.querySelector('.crypto-watchlist').textContent).toContain('Near Protocol');
    expect(host.textContent).not.toContain('—');
    expect(host.textContent).not.toContain('temporarily unavailable');
    expect(host.querySelector('.crypto-sort')).toBeNull();
    expect(host.querySelector('.crypto-search')).toBeNull();
    await act(async () => host.querySelector('.crypto-watchlist .crypto-star').click());
    expect(setPref).toHaveBeenCalledWith('cryptoWatchlist', ['near-near-protocol']);
  });

  test('a temporary failure offers another try and is not described as prices being off', async () => {
    await show(new Error('offline'));
    expect(host.querySelector('.mk-notice')).toBeNull();
    expect(host.querySelector('.crypto-error').textContent).toContain('temporarily unavailable');
    const coin = { id: 'btc-bitcoin', name: 'Bitcoin', symbol: 'BTC', price: 100, rank: 1, change24h: 2, updatedAt: '2026-11-06T00:00:00Z' };
    loadCryptoMarkets.mockResolvedValue({ coins: [coin] });
    await act(async () => host.querySelector('.crypto-error button').click());
    expect(host.querySelector('.crypto-error')).toBeNull();
    expect(host.querySelector('.crypto-row-main').textContent).toContain('Bitcoin');
  });

  test('the portfolio does not claim to be linked to the market', async () => {
    await show(Object.assign(new Error('off'), { code: 'crypto_provider_not_configured' }));
    await act(async () => host.querySelectorAll('[role="tab"]')[1].click());
    expect(host.querySelector('.crypto-portfolio-live')).toBeNull();
    expect(host.querySelectorAll('.mk-notice')).toHaveLength(1);
    expect(host.querySelector('.crypto-portfolio button')).toBeNull();
  });
});

test('Back closes an open coin before it leaves the screen', async () => {
  const { closeTopBackLayer } = require('../lib/backNavigation');
  const go = jest.fn();
  loadCryptoMarkets.mockReset().mockResolvedValue({ coins: [{ id: 'btc-bitcoin', name: 'Bitcoin', symbol: 'BTC', price: 100, rank: 1, change24h: 2, updatedAt: null }] });
  loadCryptoHistory.mockResolvedValue({ points: [] });
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(<CryptoMarket c={{ base: 'PHP', prefs: {}, go }} />));
  await act(async () => host.querySelector('.crypto-row-main').click());
  await act(async () => { expect(closeTopBackLayer()).toBe(true); });
  expect(host.querySelector('.crypto-detail')).toBeNull();
  expect(closeTopBackLayer()).toBe(false);
  await act(async () => host.querySelector('.crypto-row-main').click());
  await act(async () => host.querySelector('.screen-header .back-button').click());
  expect(go).not.toHaveBeenCalled();
  expect(host.querySelector('.crypto-detail')).toBeNull();
  act(() => root.unmount()); host.remove();
});

describe('a daily list with prices only', () => {
  const row = (id, name, symbol, price, change24h) => ({ id, name, symbol, base: symbol, price, change24h,
    rank: null, marketCap: null, volume24h: null, circulatingSupply: null, updatedAt: '2026-12-24' });
  let host, root;
  beforeEach(async () => {
    loadCryptoMarkets.mockReset().mockResolvedValue({ provider: 'Currency API', interval: 'daily', coins: [
      row('btc-bitcoin', 'Bitcoin', 'BTC', 47394, 0.85), row('uni-uniswap', 'Uniswap', 'UNI', 4.41, null),
    ] });
    loadCryptoHistory.mockResolvedValue({ provider: 'Currency API', points: [] });
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
    await act(async () => root.render(<CryptoMarket c={{ base: 'USD', prefs: { cryptoWatchlist: ['btc-bitcoin'] }, go: jest.fn() }} />));
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); });

  test('says it is daily and offers no rank, market cap or refresh interval', () => {
    expect(host.textContent).toContain('Updated once a day');
    expect(host.textContent).toContain('One reference price a day');
    expect(host.textContent).not.toMatch(/3 min|Market cap|Top crypto|provider refresh intervals/);
    expect(host.querySelector('.crypto-rank')).toBeNull();
    expect(host.querySelector('.crypto-provider-note strong').textContent).toBe('Source · Currency API');
    expect(host.querySelector('.brand-notice')).not.toBeNull();
  });

  test('shows the day of the price without a made-up time', async () => {
    expect(host.querySelector('.market-update time').dateTime).toBe('2026-12-24');
    expect(host.querySelector('.market-update time').textContent).toBe('Dec 24, 2026');
    await act(async () => host.querySelector('.crypto-row-main').click());
    expect(host.querySelector('.crypto-detail-hero time').textContent).toBe('Dec 24, 2026');
  });

  test('prices keep the digits that matter at every size', async () => {
    const shown = async price => {
      loadCryptoMarkets.mockResolvedValue({ provider: 'Currency API', interval: 'daily', coins: [row('btc-bitcoin', 'Bitcoin', 'BTC', price, 1)] });
      await act(async () => host.querySelector('.market-refresh-button').click());
      return host.querySelector('.crypto-price strong').textContent;
    };
    expect(await shown(3041685.130674)).toBe('$3,041,685.13');
    expect(await shown(64.12526912)).toBe('$64.1253');
    expect(await shown(0.784449)).toBe('$0.784449');
    expect(await shown(0.0000031905203)).toBe('$0.00000319052');
  });

  test('the detail leaves out facts the list does not have', async () => {
    await act(async () => host.querySelector('.crypto-row-main').click());
    expect(host.querySelector('.crypto-stats')).toBeNull();
    expect(host.querySelector('.crypto-coin-identity small').textContent).toBe('BTC');
    expect(host.querySelector('.crypto-detail-price').textContent).toContain('47,394');
  });

  test('a coin without a checked official site shows its letters, not another site’s icon', async () => {
    expect(host.querySelector('.crypto-row-main img').src).toContain('domain=bitcoin.org');
    act(() => root.unmount()); root = createRoot(host);
    loadCryptoMarkets.mockResolvedValue({ provider: 'Currency API', interval: 'daily', coins: [row('axs-axie-infinity', 'Axie Infinity', 'AXS', 0.5, 1)] });
    await act(async () => root.render(<CryptoMarket c={{ base: 'USD', prefs: { cryptoWatchlist: [] }, go: jest.fn() }} />));
    expect(host.querySelector('.crypto-row-main .crypto-logo').textContent).toBe('AXS');
    expect(host.querySelector('.crypto-row-main img')).toBeNull();
  });
});

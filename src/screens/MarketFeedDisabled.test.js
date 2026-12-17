import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import StocksMarket from './StocksMarket';
import CryptoMarket from './CryptoMarket';
import { clearStocksCache } from '../lib/stocks';
import { clearCryptoCache } from '../lib/crypto';

global.IS_REACT_ACT_ENVIRONMENT = true;
const originalFetch = global.fetch;
let container, root;
beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  clearStocksCache();
  clearCryptoCache();
  global.fetch = originalFetch;
});

test.each([
  ['stocks', StocksMarket, '.stock-watch-row', { quote: { symbol: 'AAPL', price: 123.45, currency: 'USD' } }],
  ['crypto', CryptoMarket, '.crypto-row-main', { coins: [
    { id: 'btc-bitcoin', symbol: 'BTC', name: 'Bitcoin', price: 123.45, updatedAt: null },
  ] }],
])('%s removes displayed prices when chart loading discovers a disabled feed', async (provider, Screen, row, payload) => {
  global.fetch = jest.fn(async url => {
    const blocked = url.includes('action=history');
    return {
      ok: !blocked,
      status: blocked ? 503 : 200,
      json: async () => blocked ? { error: provider + '_provider_not_configured' } : payload,
    };
  });
  const c = { prefs: { stockWatchlist: ['AAPL'] }, base: 'USD', go: jest.fn(), setPref: jest.fn() };
  await act(async () => root.render(<Screen c={c}/>));
  expect(container.textContent).toContain('123.45');
  await act(async () => container.querySelector(row).click());
  expect(container.textContent).not.toContain('123.45');
  expect(c.setPref).not.toHaveBeenCalled();
});

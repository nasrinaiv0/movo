import { clearStocksCache, loadStockQuote, loadStockHistory, searchStocks } from './stocks';
import { clearCryptoCache, loadCryptoMarkets, loadCryptoHistory } from './crypto';

const originalFetch = global.fetch;
const ok = data => ({ ok: true, json: async () => data });
const disabled = error => ({ ok: false, status: 503, json: async () => ({ error }) });
const quote = { quote: { symbol: 'AAPL', price: 100 } };
const history = { points: [{ date: '2026-10-01', price: 92 }] };

afterEach(() => {
  clearStocksCache();
  clearCryptoCache();
  global.fetch = originalFetch;
});

test('a disabled stock feed clears both price and history caches while company search works', async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce(ok(quote))
    .mockResolvedValueOnce(ok(history))
    .mockResolvedValueOnce(disabled('stocks_provider_not_configured'))
    .mockResolvedValueOnce(ok({ results: [{ symbol: 'AAPL' }] }))
    .mockResolvedValue(disabled('stocks_provider_not_configured'));
  await loadStockQuote('AAPL');
  await loadStockHistory('AAPL');
  const blocked = { code: 'stocks_provider_not_configured' };
  await expect(loadStockQuote('AAPL', { force: true })).rejects.toMatchObject(blocked);
  expect(await searchStocks('Apple')).toEqual([{ symbol: 'AAPL' }]);
  await expect(loadStockHistory('AAPL')).rejects.toMatchObject(blocked);
  await expect(loadStockQuote('AAPL')).rejects.toMatchObject(blocked);
});

test.each([
  ['stocks', () => loadStockHistory('AAPL'), () => loadStockQuote('AAPL')],
  ['crypto', () => loadCryptoHistory('btc-bitcoin'), () => loadCryptoMarkets()],
])('%s late responses cannot restore prices or evict a newer request after disablement', async (name, chart, prices) => {
  let finishOld, finishNew;
  const code = name + '_provider_not_configured';
  global.fetch = jest.fn()
    .mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }))
    .mockResolvedValueOnce(disabled(code))
    .mockImplementationOnce(() => new Promise(resolve => { finishNew = resolve; }))
    .mockResolvedValue(disabled(code));
  const old = chart();
  await expect(prices()).rejects.toMatchObject({ code });
  const newer = chart();
  finishOld(ok(history));
  await expect(old).rejects.toMatchObject({ code });
  const shared = chart();
  finishNew(ok({ points: [] }));
  expect((await newer).points).toEqual([]);
  expect((await shared).points).toEqual([]);
  expect(global.fetch).toHaveBeenCalledTimes(3);
});

test('temporary connection loss can still return stale stock data', async () => {
  global.fetch = jest.fn().mockResolvedValueOnce(ok(quote)).mockRejectedValueOnce(new TypeError('offline'));
  await loadStockQuote('AAPL');
  expect(await loadStockQuote('AAPL', { force: true })).toMatchObject({ ...quote, stale: true });
});

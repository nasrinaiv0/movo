import { CapacitorHttp } from '@capacitor/core';
import { nativePlatform } from './platform';
import { createPrivateStockFeed } from './privateStockFeed';

jest.mock('@capacitor/core', () => ({ CapacitorHttp: { get: jest.fn() } }));
jest.mock('./platform', () => ({ nativePlatform: jest.fn() }));

const key = 'fictional-market-key';
const bar = date => Date.parse(date + 'T05:00:00Z') / 1000;
const response = { status: 203, data: { s: 'ok', t: [bar('2025-04-21'), bar('2025-04-22')], c: [100, 105] } };

beforeEach(() => {
  nativePlatform.mockReturnValue('android');
  CapacitorHttp.get.mockReset();
});

test('reads the previous close directly with a header-only key and keeps each connection cache private', async () => {
  CapacitorHttp.get.mockResolvedValue(response);
  const first = createPrivateStockFeed(key);
  const [one, two] = await Promise.all([first.loadStockQuote('AAPL:NASDAQ'), first.loadStockQuote('AAPL:NASDAQ')]);
  expect(one).toEqual(two);
  expect(one.quote).toMatchObject({ symbol: 'AAPL:NASDAQ', price: 105, currency: 'USD', timestamp: '2025-04-22' });
  expect(one.quote.changePercent).toBeCloseTo(5);
  expect(CapacitorHttp.get).toHaveBeenCalledTimes(1);
  const request = CapacitorHttp.get.mock.calls[0][0];
  expect(new URL(request.url).origin).toBe('https://api.marketdata.app');
  expect(request.url).toContain('mode=historical');
  expect(request.url).not.toContain(key);
  expect(request).toMatchObject({ headers: { Authorization: 'Bearer ' + key, 'User-Agent': 'MOVO/1.0' }, disableRedirects: true });
  await createPrivateStockFeed('another-fictional-key').loadStockQuote('AAPL');
  expect(CapacitorHttp.get).toHaveBeenCalledTimes(2);
});

test('cannot connect on the web or forward a foreign listing identifier', async () => {
  await expect(createPrivateStockFeed(key).loadStockQuote('SAP:XETR')).rejects.toThrow('invalid_private_stock_symbol');
  nativePlatform.mockReturnValue('web');
  expect(() => createPrivateStockFeed(key)).toThrow('private_stock_connection_unavailable');
  expect(CapacitorHttp.get).not.toHaveBeenCalled();
});

test('a quota response prevents another provider call during backoff', async () => {
  CapacitorHttp.get.mockResolvedValue({ status: 429, data: { errmsg: 'untrusted response' } });
  const feed = createPrivateStockFeed(key);
  await expect(feed.loadStockQuote('AAPL')).rejects.toThrow('private_stock_rate_limit');
  await expect(feed.loadStockHistory('MSFT', 30)).rejects.toThrow('private_stock_rate_limit');
  expect(CapacitorHttp.get).toHaveBeenCalledTimes(1);
});

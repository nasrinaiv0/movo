import { chartPage, chartSymbol, priceChartUrl, priceListHeight, priceListUrl } from './stockChart';
import { TOP_GLOBAL_STOCKS } from '../data/topGlobalStocks';

const settings = url => JSON.parse(decodeURIComponent(new URL(url).hash.slice(1)));

test('every ranked company has a checked listing, apart from the eight TradingView does not price', () => {
  const missing = TOP_GLOBAL_STOCKS.map(item => item.symbol).filter(symbol => !chartSymbol(symbol));
  expect(missing.sort()).toEqual(['000660.KS', '005930.KS', '0857.HK', '0941.HK', '1398.HK', '2222.SR', 'IHC.AE', 'SPCX']);
});

test('listings use the exchange, including share classes and markets abroad', () => {
  expect(chartSymbol('AAPL')).toBe('NASDAQ:AAPL');
  expect(chartSymbol('BRK-B')).toBe('NYSE:BRK.B');
  expect(chartSymbol('600519.SS')).toBe('SSE:600519');
  expect(chartSymbol('RELIANCE.NS')).toBe('BSE:RELIANCE');
  expect(chartSymbol('PLUG', 'Nasdaq')).toBe('NASDAQ:PLUG');
  expect(chartSymbol('PLUG:NASDAQ')).toBe('NASDAQ:PLUG');
});

test('an unknown exchange, a guess or text that is not a ticker gets no chart', () => {
  for (const [symbol, exchange] of [['PLUG'], ['PLUG', 'Moon'], ['JFC.PS', 'PSE'], ['PLUG', 'constructor'], ['', 'NYSE'], [null, 'NYSE'],
    ['"><script>', 'NYSE'], ['A B', 'NYSE'], ['TOOLONGX', 'NYSE'], ['SPCX', 'NASDAQ']]) expect(chartSymbol(symbol, exchange)).toBe('');
});

test('addresses carry only companies, language and theme', () => {
  const rows = [{ listing: 'NASDAQ:AAPL', name: 'Apple' }, { listing: 'EURONEXT:OR', name: "L'Oréal #1" }];
  const url = priceListUrl(rows, { language: 'ar', dark: true });
  expect(url.startsWith('https://www.tradingview-widget.com/embed-widget/market-overview/?locale=ar_AE#')).toBe(true);
  expect(settings(url)).toMatchObject({ colorTheme: 'dark', isTransparent: true, tabs: [{ symbols: [{ s: 'NASDAQ:AAPL', d: 'Apple' }, { s: 'EURONEXT:OR', d: "L'Oréal #1" }] }] });
  expect(priceListUrl(rows, { language: 'fil', dark: false })).toContain('?locale=en#');
  expect(settings(priceChartUrl(rows[0], { language: 'en', dark: false })).symbols).toEqual([['Apple', 'NASDAQ:AAPL|1M']]);
  expect(chartPage('NYSE:BRK.B')).toBe('https://www.tradingview.com/symbols/NYSE-BRK.B/');
  expect(priceListHeight(3)).toBeGreaterThan(3 * 60);
});

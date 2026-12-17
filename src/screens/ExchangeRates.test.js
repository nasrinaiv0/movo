import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fetchRateHistory } from '../lib/fx';
import ExchangeRates from './ExchangeRates';

jest.mock('../lib/fx', () => ({
  ...jest.requireActual('../lib/fx'),
  fetchRateHistory: jest.fn(),
}));

global.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  fetchRateHistory.mockReset().mockResolvedValue({
    points: [{ date: '2026-11-25', rate: 57 }, { date: '2026-11-26', rate: 58 }],
  });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

async function renderScreen() {
  await act(async () => root.render(<ExchangeRates c={{
    base: 'PHP', fx: { rates: { USD: 1, PHP: 58 }, live: false },
  }} />));
}

test('places both currency selectors and reference history together above the watchlist', async () => {
  await renderScreen();
  const panel = host.querySelector('section[aria-label="Currency converter"]');
  const from = panel.querySelector('[aria-label="From currency"]');
  const to = panel.querySelector('[aria-label="To currency"]');
  expect(from.closest('.fx-currency-selectors')).toBe(to.closest('.fx-currency-selectors'));
  expect(panel.querySelector('.fx-currency-selectors').children).toHaveLength(2);
  expect(panel.querySelector('svg[role="img"]')?.getAttribute('aria-label')).toBe('USD to PHP historical exchange rate chart');
  expect(panel.querySelector('.fx-history-ranges button[aria-pressed="true"]').textContent).toBe('1M');
  expect(panel.nextElementSibling.classList.contains('fx-market-section')).toBe(true);
});

test('changing currency clears the previous pair chart until the new result arrives', async () => {
  await renderScreen();
  fetchRateHistory.mockReturnValueOnce(new Promise(() => {}));
  const from = host.querySelector('[aria-label="From currency"]');
  await act(async () => {
    from.value = 'EUR';
    from.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(fetchRateHistory).toHaveBeenLastCalledWith('EUR', 'PHP', '1M');
  expect(host.querySelector('.fx-history-chart')).toBeNull();
  expect(host.textContent).toContain('Loading historical rates');
});

test('a small reference rate and conversion do not display a false zero', async () => {
  await act(async () => root.render(<ExchangeRates c={{ base: 'PHP', fx: { rates: { USD: 1, PHP: 0.00001234 }, live: false } }} />));
  expect(host.querySelector('.fx-swap-row').textContent).toContain('0.00001234');
  expect(host.querySelector('.fx-output').textContent).toContain('0.00001234');
  expect(host.querySelector('.fx-pair-value').textContent).toContain('0.00001234');
  expect(host.querySelector('.fx-provider-note').textContent).not.toContain('Source: ExchangeRate-API');
});

test('invalid or missing rates never imply a free conversion', async () => {
  await act(async () => root.render(<ExchangeRates c={{ base: 'PHP', fx: { rates: { USD: 1, PHP: 0 }, at: 'not-a-date', live: true } }} />));
  expect(host.querySelector('.fx-swap-row').textContent).toContain('Rate unavailable');
  expect(host.querySelector('.fx-output').textContent).toBe('—');
  expect(host.textContent).not.toContain('Invalid Date');
});

test('a stale update remains visibly stale and never reports a successful manual refresh', async () => {
  const fx = { rates: { USD: 1, PHP: 55 }, live: true, at: Date.UTC(2020, 0, 1) };
  await act(async () => root.render(<ExchangeRates c={{ base: 'PHP', fx, refreshFx: async () => fx }} />));
  await act(async () => host.querySelector('button[aria-label="Refresh exchange rates"]').click());
  expect(host.querySelector('.fx-converter time')?.dateTime).toBe('2020-01-01T00:00:00.000Z');
  expect(host.querySelector('.fx-converter').textContent).toContain('stale');
  expect(host.textContent).not.toContain('Exchange rates refreshed.');
});

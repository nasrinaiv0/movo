import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { APP_CONFIG_CACHE, useAppConfig } from './appConfig';
import { DEFAULTS } from './appConfigRules';

const mockRead = jest.fn();
jest.mock('./supabaseClient', () => ({
  supabase: { from: () => ({ select: () => ({ in: () => mockRead() }) }) },
}));
const settings = id => ({ data: [{ key: 'seasonal_theme', updated_at: id, value: {
  ...DEFAULTS.seasonal_theme, mode: 'theme', theme: id, mascotCostumes: [id],
} }] });

function Demo() {
  const { config } = useAppConfig();
  return <span>{config.seasonal_theme.mascotCostumes?.join(',')}</span>;
}

let root, host;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers('modern');
  jest.setSystemTime(new Date(2026, 11, 13, 12));
  host = document.createElement('div');
  root = createRoot(host);
  mockRead.mockReset();
  localStorage.clear();
});
afterEach(() => {
  act(() => root.unmount());
  jest.useRealTimers();
  localStorage.clear();
});
const tick = ms => act(async () => { jest.advanceTimersByTime(ms); });
const online = () => act(async () => { window.dispatchEvent(new Event('online')); });

test('failed refresh keeps cached costume, reconnect updates without waiting or overlapping reads', async () => {
  localStorage.setItem(APP_CONFIG_CACHE, JSON.stringify({ rows: settings('christmas').data }));
  mockRead.mockResolvedValueOnce({ error: { code: 'offline' } });
  act(() => root.render(<Demo/>));
  await tick(0);
  expect(host.textContent).toBe('christmas');
  let finish;
  mockRead.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  await online();
  await online();
  expect(mockRead).toHaveBeenCalledTimes(2);
  await act(async () => finish(settings('eid')));
  expect(host.textContent).toBe('eid');
  expect(JSON.parse(localStorage.getItem(APP_CONFIG_CACHE)).rows[0].value.mascotCostumes).toEqual(['eid']);
});

test('foreground sessions pick up the next owner change and stop refreshing on unmount', async () => {
  mockRead.mockResolvedValueOnce(settings('valentines')).mockResolvedValueOnce(settings('halloween'));
  act(() => root.render(<Demo/>));
  await tick(0);
  expect(host.textContent).toBe('valentines');
  await tick(15 * 60 * 1000);
  expect(host.textContent).toBe('halloween');
  act(() => root.render(null));
  await tick(15 * 60 * 1000);
  await online();
  expect(mockRead).toHaveBeenCalledTimes(2);
});

test('delay on an offline read does not lose the reconnect, background tabs stay quiet', async () => {
  let finish;
  mockRead.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce(settings('diwali')).mockResolvedValueOnce(settings('eid'));
  const state = jest.spyOn(document, 'visibilityState', 'get');
  try {
    act(() => root.render(<Demo/>));
    await tick(0);
    await online();
    expect(mockRead).toHaveBeenCalledTimes(1);
    await act(async () => finish({ error: { code: 'offline' } }));
    expect(host.textContent).toBe('diwali');
    expect(mockRead).toHaveBeenCalledTimes(2);
    state.mockReturnValue('hidden');
    await tick(16 * 60 * 1000);
    expect(mockRead).toHaveBeenCalledTimes(2);
    state.mockReturnValue('visible');
    await act(async () => document.dispatchEvent(new Event('visibilitychange')));
    expect(host.textContent).toBe('eid');
    expect(mockRead).toHaveBeenCalledTimes(3);
  } finally {
    state.mockRestore();
  }
});

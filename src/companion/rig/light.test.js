import { hasLight, setLight } from './mesh';
import { loadLight } from './light';

jest.mock('./mesh', () => ({ hasLight: jest.fn(() => false), setLight: jest.fn() }));
beforeEach(() => { hasLight.mockReturnValue(false); setLight.mockReset(); });
afterEach(() => { delete global.fetch; jest.useRealTimers(); });

test('loads one sign once, by catalog ID only', async () => {
  const bytes = new ArrayBuffer(12);
  global.fetch = jest.fn(async () => ({ ok: true, arrayBuffer: async () => bytes }));
  await loadLight('leo');
  expect(setLight).toHaveBeenCalledWith('leo', bytes);
  await loadLight('__proto__');
  await loadLight('../secret');
  hasLight.mockReturnValue(true);
  await loadLight('leo');
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('a missing, failed or very slow file never holds the companion back', async () => {
  global.fetch = jest.fn(async () => ({ ok: false }));
  await loadLight('leo');
  global.fetch = jest.fn(async () => { throw new TypeError('offline'); });
  await loadLight('leo');
  jest.useFakeTimers();
  global.fetch = jest.fn((_, { signal }) => new Promise((_done, fail) => signal.addEventListener('abort', () => fail(new Error('late')))));
  const waiting = loadLight('leo');
  jest.advanceTimersByTime(2600);
  await waiting;
  expect(setLight).not.toHaveBeenCalled();
});

import { setNativeAppIcon } from './native';
import { isNativeApp } from './platform';

const mockSetAppIcon = jest.fn();
jest.mock('@capacitor/core', () => {
  const actual = jest.requireActual('@capacitor/core');
  return { ...actual, registerPlugin: (name, ...args) => name === 'MovoNative'
    ? { setAppIcon: (...params) => mockSetAppIcon(...params) }
    : actual.registerPlugin(name, ...args) };
});
jest.mock('./platform', () => ({ ...jest.requireActual('./platform'), isNativeApp: jest.fn() }));

beforeEach(() => { isNativeApp.mockReturnValue(true); mockSetAppIcon.mockReset(); });
test('saves only a confirmed matching native icon, not empty or stale responses', async () => {
  mockSetAppIcon.mockResolvedValueOnce({ name: 'AppIcon-Gold' }).mockResolvedValueOnce({ name: 'default' })
    .mockResolvedValueOnce({ name: 'default' }).mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('failed'));
  await expect(setNativeAppIcon('AppIcon-Gold')).resolves.toBe(true);
  await expect(setNativeAppIcon(null)).resolves.toBe(true);
  await expect(setNativeAppIcon('AppIcon-Gold')).resolves.toBe(false);
  await expect(setNativeAppIcon('AppIcon-Gold')).resolves.toBe(false);
  await expect(setNativeAppIcon('AppIcon-Gold')).resolves.toBe(false);
  isNativeApp.mockReturnValue(false);
  await expect(setNativeAppIcon('AppIcon-Gold')).resolves.toBe(false);
  expect(mockSetAppIcon).toHaveBeenCalledTimes(5);
});
test('native icon requests remain serialized even after a failed request', async () => {
  let finish;
  mockSetAppIcon.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce({ name: 'AppIcon-Silver' });
  const first = setNativeAppIcon('AppIcon-Gold');
  const second = setNativeAppIcon('AppIcon-Silver');
  await Promise.resolve();
  expect(mockSetAppIcon).toHaveBeenCalledTimes(1);
  finish({ name: 'default' });
  await expect(first).resolves.toBe(false);
  await expect(second).resolves.toBe(true);
  expect(mockSetAppIcon).toHaveBeenLastCalledWith({ name: 'AppIcon-Silver' });
});

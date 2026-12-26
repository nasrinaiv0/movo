import { getNativeAppIconState, setNativeAppIcon } from './native';
import { isNativeApp } from './platform';

const mockSetAppIcon = jest.fn();
const mockGetAppIconState = jest.fn();
jest.mock('@capacitor/core', () => {
  const actual = jest.requireActual('@capacitor/core');
  return { ...actual, registerPlugin: (name, ...args) => name === 'MovoNative'
    ? { setAppIcon: (...params) => mockSetAppIcon(...params), getAppIconState: (...params) => mockGetAppIconState(...params) }
    : actual.registerPlugin(name, ...args) };
});
jest.mock('./platform', () => ({ ...jest.requireActual('./platform'), isNativeApp: jest.fn() }));

beforeEach(() => { isNativeApp.mockReturnValue(true); mockSetAppIcon.mockReset(); mockGetAppIconState.mockReset().mockResolvedValue({ supported: true, name: 'default' }); });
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
  let finish, started;
  const entered = new Promise(resolve => { started = resolve; });
  mockSetAppIcon.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; started(); }))
    .mockResolvedValueOnce({ name: 'AppIcon-Silver' });
  const first = setNativeAppIcon('AppIcon-Gold');
  const second = setNativeAppIcon('AppIcon-Silver');
  await entered;
  expect(mockSetAppIcon).toHaveBeenCalledTimes(1);
  finish({ name: 'default' });
  await expect(first).resolves.toBe(false);
  await expect(second).resolves.toBe(true);
  expect(mockSetAppIcon).toHaveBeenLastCalledWith({ name: 'AppIcon-Silver' });
});

test('known unsupported device does not attempt a native icon change', async () => {
  mockGetAppIconState.mockResolvedValue({ supported: false, name: 'default' });
  await expect(setNativeAppIcon('AppIcon-Gold')).resolves.toBe(false);
  expect(mockSetAppIcon).not.toHaveBeenCalled();
});
test('old bridge without state support still requires exact confirmation', async () => {
  mockGetAppIconState.mockRejectedValue(new Error('unavailable'));
  mockSetAppIcon.mockResolvedValue({ name: 'AppIcon-Gold' });
  await expect(setNativeAppIcon('AppIcon-Gold')).resolves.toBe(true);
});
test('unrecognized native state is never reported as a known icon', async () => {
  mockGetAppIconState.mockResolvedValue({ supported: true, name: 'arbitrary' });
  await expect(getNativeAppIconState()).resolves.toEqual({ supported: true, name: null });
});
test('the other look of the same icon stays in place, and any other icon is replaced', async () => {
  mockGetAppIconState.mockResolvedValue({ supported: true, name: 'AppIcon-Gold-Plain' });
  await expect(setNativeAppIcon('AppIcon-Gold', 'AppIcon-Gold-Plain')).resolves.toBe(true);
  expect(mockSetAppIcon).not.toHaveBeenCalled();
  mockSetAppIcon.mockResolvedValue({ name: 'default' });
  await expect(setNativeAppIcon('default', 'AppIcon-Plain')).resolves.toBe(true);
  expect(mockSetAppIcon).toHaveBeenCalledWith({ name: 'default' });
});
test('every look of every icon is a known native state', async () => {
  for (const name of ['default', 'AppIcon-Plain', 'AppIcon-Platinum', 'AppIcon-Platinum-Plain']) {
    mockGetAppIconState.mockResolvedValue({ supported: true, name });
    await expect(getNativeAppIconState()).resolves.toEqual({ supported: true, name });
  }
});

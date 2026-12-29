import { MovoNative, nativeAuthenticate, nativeAuthenticateDeviceOwner } from './native';
import { nativePlatform } from './platform';

jest.mock('./platform', () => ({ nativePlatform: jest.fn() }));
jest.mock('@capacitor/core', () => ({
  ...jest.requireActual('@capacitor/core'),
  registerPlugin: () => ({ authenticateDeviceOwner: jest.fn(), authenticate: jest.fn() }),
}));

beforeEach(() => jest.resetAllMocks());

test('the iOS owner prompt accepts only a true result and sends only the reason', async () => {
  nativePlatform.mockReturnValue('ios');
  const prompt = MovoNative.authenticateDeviceOwner;
  prompt.mockResolvedValueOnce({ success:true }).mockResolvedValueOnce({ success:'false' })
    .mockResolvedValueOnce({ success:false }).mockRejectedValueOnce(new Error('cancelled'));
  for (const result of [true, false, false, false]) {
    await expect(nativeAuthenticateDeviceOwner('Unlock MOVO')).resolves.toBe(result);
    expect(prompt).toHaveBeenLastCalledWith({ reason:'Unlock MOVO' });
  }
});

test.each(['web', 'android'])('%s never starts the iOS owner prompt', async platform => {
  nativePlatform.mockReturnValue(platform);
  expect(await nativeAuthenticateDeviceOwner('Unlock MOVO')).toBe(false);
  expect(MovoNative.authenticateDeviceOwner).not.toHaveBeenCalled();
});

test('a malformed biometric response cannot unlock or switch to the device policy', async () => {
  nativePlatform.mockReturnValue('ios');
  MovoNative.authenticate.mockResolvedValueOnce({ success:'false' });
  expect(await nativeAuthenticate('Unlock MOVO')).toBe(false);
  expect(MovoNative.authenticateDeviceOwner).not.toHaveBeenCalled();
});

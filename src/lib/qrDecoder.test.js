import { loadQrDecoder } from './qrDecoder';

test('loads the QR decoder on demand and reuses the same load', async () => {
  const first = loadQrDecoder();
  expect(loadQrDecoder()).toBe(first);
  const jsQR = await first;
  expect(typeof jsQR).toBe('function');
  // A blank image has no QR code; the decoder answers instead of throwing.
  expect(jsQR(new Uint8ClampedArray(4 * 4 * 4), 4, 4)).toBeNull();
});

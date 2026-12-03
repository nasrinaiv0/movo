/*
 * The QR decoder (jsQR, about 130 KB) is only needed when someone scans or uploads a QR image,
 * so it loads on first use instead of with the app. A failed load is not cached, so the next
 * attempt can retry (for example after the connection returns).
 */
let pending = null;

export function loadQrDecoder() {
  if (!pending) {
    pending = import('jsqr')
      .then(module => module.default || module)
      .catch(error => { pending = null; throw error; });
  }
  return pending;
}

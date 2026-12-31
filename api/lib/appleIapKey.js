'use strict';
const { createPrivateKey } = require('node:crypto');

// Both checkout readiness and the App Store Server API must accept the same .p8.
// Some environment editors store literal line breaks, others store escaped lines
// or a base64 copy of the file. Never pass unparsed text to Apple's JWT signer.
function appleIapKey(value) {
  if (typeof value !== 'string' || value.length > 8192) return null;
  let text = value.trim();
  if (text.length >= 2 && ['"', "'"].includes(text[0]) && text.endsWith(text[0])) {
    text = text.slice(1, -1).trim();
  }
  if (/^[A-Za-z0-9+/\s]+={0,2}$/.test(text)) text = Buffer.from(text, 'base64').toString('utf8').trim();
  text = text.replace(/\\[rn]|\s/g, '');
  const body = /^-----BEGINPRIVATEKEY-----([A-Za-z0-9+/]+={0,2})-----ENDPRIVATEKEY-----$/.exec(text);
  if (!body) return null;
  try {
    const key = createPrivateKey({
      key: Buffer.from(body[1], 'base64'), format: 'der', type: 'pkcs8',
    });
    if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') return null;
    return key.export({ format: 'pem', type: 'pkcs8' });
  } catch {
    return null;
  }
}

module.exports = { appleIapKey };

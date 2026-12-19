'use strict';

const { appendFileSync } = require('node:fs');

// Accept both Play Console display formats. Never infer the pin from the
// keystore being checked or from an operator's optional diagnostic input.
function normalizePin(raw) {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!/^(?:[0-9a-f]{64}|[0-9a-f]{2}(?::[0-9a-f]{2}){31})$/i.test(value)) return null;
  return value.replaceAll(':', '').toUpperCase();
}

if (require.main === module) {
  const pin = normalizePin(process.env.UPLOAD_CERT_SHA256);
  if (!pin) {
    console.error('::error::Check PLAY_UPLOAD_CERT_SHA256 against the Play Console Upload key fingerprint.');
    process.exitCode = 1;
  } else {
    appendFileSync(process.env.GITHUB_OUTPUT, 'sha256=' + pin + '\n');
  }
}
module.exports = { normalizePin };

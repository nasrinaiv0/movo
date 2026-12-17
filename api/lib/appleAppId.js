'use strict';

// Support App Store link prefixes and a single matching pair of configuration
// quotes. Only decimal digits may reach Apple's numeric verification argument.
function appleAppId(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  const quote = text[0];
  const quoted = quote === '"' || quote === "'";
  if (quoted && !text.endsWith(quote)) return null;
  const digits = (quoted ? text.slice(1, -1).trim() : text).replace(/^id/i, '');
  if (!/^[0-9]+$/.test(digits)) return null;
  const id = Number(digits);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

module.exports = { appleAppId };

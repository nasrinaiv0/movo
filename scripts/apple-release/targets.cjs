'use strict';

// Only these two selections can ever enter the protected IPA pipeline.
const combined = 'iPhone + iPad + Duo + Apple Watch';
const phoneOnly = 'iPhone + iPad + Duo';
const phone = 'com.nasrinai.movo';
const watch = phone + '.watchkitapp';

function ipaBundles(target = combined) {
  if (target === combined) return [phone, watch];
  if (target === phoneOnly) return [phone];
  throw Error('Invalid IPA build target.');
}

module.exports = { combined, phoneOnly, phone, watch, ipaBundles };

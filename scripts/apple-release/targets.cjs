'use strict';

// Only these two selections can ever enter the protected IPA pipeline.
const combined = 'iPhone + iPad + Duo + Apple Watch';
const phoneOnly = 'iPhone + iPad + Duo';
const phone = 'com.nasrinai.movo';
const watch = phone + '.watchkitapp';
// The Home Screen widgets, and the only place the app shares its display cards with them.
const widget = phone + '.widgets';
const group = 'group.' + phone;
const download = 'Download IPA only';
const internal = 'TestFlight Internal Build';
const production = 'App Store Production Build';
const appId = '6848014802';
const version = '1.0';

// An upload is a transport choice. Only one of the two upload modes limits the audience.
function distribution(env) {
  const mode = env.MOVO_DISTRIBUTION;
  if (![download, internal, production].includes(mode)) throw Error('Unknown Apple distribution option.');
  return { mode, upload: mode !== download, internalOnly: mode === internal };
}

// An explicit owner choice for each build. A typo must never quietly leave the widgets out.
function widgetsSelected(env) {
  const value = env.MOVO_INCLUDE_WIDGETS;
  if (![undefined, 'true', 'false'].includes(value)) throw Error('Invalid Home Screen widgets option.');
  return value === 'true';
}

function ipaBundles(target = combined, widgets = false) {
  if (typeof widgets !== 'boolean') throw Error('Invalid Home Screen widgets option.');
  const extension = widgets ? [widget] : [];
  if (target === combined) return [phone, watch, ...extension];
  if (target === phoneOnly) return [phone, ...extension];
  throw Error('Invalid IPA build target.');
}

module.exports = { combined, phoneOnly, phone, watch, widget, group, widgetsSelected, ipaBundles,
  download, internal, production, distribution, appId, version };

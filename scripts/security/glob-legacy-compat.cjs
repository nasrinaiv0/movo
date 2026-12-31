'use strict';
// Temporary dev-tool bridge: all filesystem matching runs on patched Glob 15.
const assert = require('node:assert/strict');
const modern = require('glob');
assert.equal(require('glob/package.json').version, '15.0.14');
function options(o = {}) {
  // Glob 15 handles directory read failures internally. The two retired
  // logging/error options are only used by rimraf 3 and Workbox 6.
  const { nosort, silent, strict, ...rest } = o;
  return rest;
}
const order = (list, o) => o?.nosort ? list : list.sort((a,b) => a.localeCompare(b, 'en'));
function legacy(pattern, opts, cb) {
  if (typeof opts === 'function') { cb = opts; opts = {}; }
  if (typeof cb !== 'function') throw new TypeError('Expected legacy glob callback');
  Promise.resolve().then(() => modern.glob(pattern, options(opts))).then(
    files => cb(null, order(files, opts)), err => cb(err));
}
legacy.sync = (pattern, opts) => order(modern.globSync(pattern, options(opts)), opts);
legacy.hasMagic = (pattern, opts) => modern.hasMagic(pattern, { ...options(opts), magicalBraces: true });
module.exports = legacy;

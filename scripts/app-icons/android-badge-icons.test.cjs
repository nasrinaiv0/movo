'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { resources, variants } = require('./android-badge-icons.cjs');
const res = process.env.MOVO_ICON_TEST_RES || path.resolve(__dirname, '../../android/app/src/main/res');
test('all four badge variants have legacy, round, adaptive and themed assets', () => {
  assert.deepEqual(Object.keys(variants), ['bronze','silver','gold','platinum']);
  const generated = resources();
  assert.equal(Object.keys(generated).length, 29);
  for (const [name, xml] of Object.entries(generated)) {
    assert.equal(fs.readFileSync(path.join(res, name), 'utf8'), xml, name);
  }
});

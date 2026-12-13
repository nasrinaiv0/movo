'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { res, checkIcon } = require('./android-launcher.cjs');

const badges = {
  bronze: 'a36d3247a1682d4e02d60c752ba2787eae91d57e82b4005c9c50043d02009a89',
  silver: '583c65f2375875e2921b343339209f48308a7978a6fbbba1dba8520983418927',
  gold: '510829afdad66e1e0cbfad0680a6d63dca3f749b97d559d26e427c4b701d88eb',
  platinum: '232f280a6336af8aeffa2471c030cf2ff69d474c93fc32f0f4163715e28b0c96',
};

test('badge backgrounds match the supplied dark tile', () => {
  assert.match(fs.readFileSync(path.join(res, 'values/movo_badge_icon.xml'), 'utf8'), /#191B1D/i);
});

for (const [name, sha] of Object.entries(badges)) {
  test(`${name} matches Shadow HD for every density, mask and Android version`, () => {
    checkIcon(`movo_icon_${name}`, 'movo_badge_icon_background', sha);
  });
}

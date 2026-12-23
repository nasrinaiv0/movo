'use strict';
const test = require('node:test');
const { checkIcon } = require('./android-launcher.cjs');


for (const name of ['bronze', 'silver', 'gold', 'platinum']) {
  test(`${name} matches the reviewed icon for every density, mask and Android version`, () => {
    checkIcon(`movo_icon_${name}`);
  });
}

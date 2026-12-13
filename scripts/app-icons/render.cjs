'use strict';
// Run before any optional seasonal overlay. Preserve Apple artwork byte for
// byte instead of drawing a second version of each badge in a browser.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { MASTERS } = require('./verify-shadow-import.cjs');
const web = require('./shadow-web.json');
const root = path.resolve(__dirname, '../..');
const assets = path.join(root, 'ios/App/App/Assets.xcassets');

function verified(file, hash) {
  const data = fs.readFileSync(file);
  assert.equal(createHash('sha256').update(data).digest('hex'), hash, file);
  return data;
}

const icons = ['Color', 'Bronze', 'Silver', 'Gold', 'Platinum'].map(kind => {
  const tone = kind.toLowerCase();
  const name = tone === 'color' ? 'AppIcon' : 'AppIcon-' + kind;
  const set = path.join(assets, name + '.appiconset');
  const [{ filename }] = JSON.parse(fs.readFileSync(path.join(set, 'Contents.json'))).images;
  const data = verified(path.join(__dirname, 'shadow', tone, 'ios-app-icon-1024.png'), MASTERS[tone]);
  return { dest: path.join(set, filename), data };
});
const tile = path.join(root, 'public/icon-512.png');
verified(tile, web['icon-512.png']);
execFileSync(process.env.PYTHON || 'python3', [path.join(__dirname, 'ios-splash.py'), tile], { stdio: 'inherit' });
for (const { dest, data } of icons) fs.writeFileSync(dest, data);

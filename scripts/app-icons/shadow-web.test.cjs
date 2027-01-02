'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {MASTERS} = require('./verify-shadow-import.cjs');
const read = name => fs.readFileSync(path.join(__dirname, '../..', name));
const hash = name => createHash('sha256').update(read(name)).digest('hex');

test('browser and installed web app select the reviewed icons', () => {
  const html = read('public/index.html').toString();
  assert.match(html, /rel="icon"[^>]+favicon\.png"[^>]+sizes="32x32"/);
  assert.doesNotMatch(html, /rel="icon"[^>]+favicon\.svg/);
  assert.match(html, /rel="apple-touch-icon"[^>]+apple-touch-icon\.png/);
  assert.deepEqual(read('public/favicon.ico').subarray(22), read('public/favicon.png'));
  const manifest = JSON.parse(read('public/manifest.json'));
  assert.deepEqual(manifest.icons.map(i => [i.src,i.sizes,i.type]), [
    ['icon-192.png','192x192','image/png'], ['icon-512.png','512x512','image/png'], ['icon-maskable-512.png','512x512','image/png'],
  ]);
  // Android crops only the maskable file, so the others keep their full artwork.
  assert.deepEqual(manifest.icons.map(i => i.purpose), [undefined, undefined, 'maskable']);
  assert.deepEqual(read('public/icon-192.png'), read('public/shadow/color.png'));
  // The same web app without the fireworks (owner console).
  const plain = JSON.parse(read('public/manifest-plain.json'));
  assert.deepEqual(plain.icons.map(i => i.src), ['shadow/color-plain.png', 'icon-512-plain.png', 'icon-maskable-512-plain.png']);
  assert.deepEqual({ ...plain, icons: plain.icons.map((icon, i) => ({ ...icon, src: manifest.icons[i].src })) }, manifest);
  const play = read('store/google-play-icon.png');
  assert.deepEqual([play.readUInt32BE(16), play.readUInt32BE(20), play[25]], [512, 512, 6]);
  assert.ok(play.length <= 1024 * 1024);
  assert.deepEqual(read('store/apple-icon.png'), read('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png'));
});

test('native store exports stay independent of MOVO’s in-app and browser artwork', () => {
  assert.notEqual(hash('store/google-play-icon.png'), hash('public/icon-512.png'));
  assert.equal(hash('public/icon-512.png'), 'd4a4a16ba544c10380c59d18246239066e5237dd9d859edaaf8d155777808ca9');
  assert.equal(hash('public/icon-192.png'), 'fafd0b5d9f2182fa7132c06b8ebe056d1df2abda21a8140e3e7b76a210ef838a');
  for (const [master, exportFile] of [
    ['AppStore.png', 'store/apple-icon.png'],
    ['GooglePlay.png', 'store/google-play-icon.png'],
    ['Wallet.png', 'ios/App/App/Assets.xcassets/AppIcon-Plain.appiconset/AppIcon-Plain-Dark.png'],
  ]) assert.equal(hash('scripts/app-icons/glass/' + master), hash(exportFile));
});

test('all Shadow HD masters and public exports keep their pinned identities', () => {
  for (const [tone, digest] of Object.entries(MASTERS)) {
    assert.equal(hash('scripts/app-icons/shadow/' + tone + '/ios-app-icon-1024.png'), digest);
  }
  const pins = require('./shadow-web.json');
  assert.equal(Object.keys(pins).length, 8);
  for (const [name, digest] of Object.entries(pins)) assert.equal(hash('public/' + name), digest, name);
});

test('every generated icon has its reviewed bytes, on the web, in both stores, on iPhone, Android and the watch', () => {
  const pins = require('./launcher-icons.json');
  assert.equal(Object.keys(pins).length, 118);
  assert.ok(!Object.keys(pins).some(name => name.endsWith('/Fireworks.png')));
  for (const [name, digest] of Object.entries(pins)) assert.equal(hash(name), digest, name);
});

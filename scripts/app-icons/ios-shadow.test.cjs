'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const pins = require('./launcher-icons.json');

const root = path.resolve(__dirname, '../../ios/App/App');
const assets = path.join(root, 'Assets.xcassets');
const catalog = set => JSON.parse(fs.readFileSync(path.join(assets, set, 'Contents.json'))).images;
const digest = data => createHash('sha256').update(data).digest('hex');

test('both standard launchers use the green glass wallet without fireworks, highlights or a shadow', () => {
  const project = fs.readFileSync(path.join(root, '../App.xcodeproj/project.pbxproj'), 'utf8');
  const wallet = fs.readFileSync(path.join(assets, 'AppIcon-Plain.appiconset/AppIcon-Plain-Dark.png'));
  for (const name of ['AppIcon', 'AppIcon-Plain']) {
    const dir = name + '.icon';
    assert.ok(project.includes('folder.iconcomposer.icon; path = ' + dir + ';'), dir);
    assert.ok(project.includes('/* ' + dir + ' in Resources */,'));
    const recipe = JSON.parse(fs.readFileSync(path.join(root, dir, 'icon.json')));
    assert.ok(recipe.features.includes('refractivity'));
    assert.ok(recipe['supported-platforms'].squares.includes('iOS'));
    const glass = recipe.groups.at(-1);
    assert.ok(glass.refractivity.enabled && glass.refractivity.strength > 0 && glass.refractivity.depth > 0);
    assert.ok(glass.translucency.enabled && glass['blur-material'] > 0);
    assert.equal(glass.specular, false);
    assert.equal(glass.shadow.opacity, 0);
    assert.equal(glass.layers[0].glass, true);
    const artwork = recipe.groups.flatMap(group => group.layers.map(layer => layer['image-name']));
    assert.deepEqual(artwork, ['Wallet.png'], 'the normal MOVO icon must always be plain');
    assert.deepEqual(fs.readFileSync(path.join(assets, name + '.appiconset', name + '-Dark.png')), wallet);
    assert.deepEqual(fs.readdirSync(path.join(root, dir, 'Assets')).sort(), artwork);
    assert.ok(wallet.equals(fs.readFileSync(path.join(root, dir, 'Assets/Wallet.png'))));
  }
});

test('all ten iOS icons pair the reviewed opaque default with a transparent dark appearance', () => {
  const project = fs.readFileSync(path.join(root, '../App.xcodeproj/project.pbxproj'), 'utf8');
  const swift = fs.readFileSync(path.join(root, 'MovoNativePlugin.swift'), 'utf8').match(/alternateIcons: Set<String> = \[([^\]]+)\]/)[1];
  const badges = ['Bronze', 'Silver', 'Gold', 'Platinum'];
  const alternatives = ['Plain', ...badges, ...badges.map(kind => kind + '-Plain')].map(kind => 'AppIcon-' + kind);
  assert.deepEqual(swift.match(/AppIcon[\w-]+/g).sort(), [...alternatives].sort());
  for (const name of ['AppIcon', ...alternatives]) {
    const set = name + '.appiconset';
    const entries = catalog(set);
    const configuration = { size: '1024x1024', platform: 'ios', idiom: 'universal' };
    assert.deepEqual(entries, [
      { ...configuration, filename: name === 'AppIcon' ? 'AppIcon-512@2x.png' : name + '.png' },
      { ...configuration, filename: name + '-Dark.png', appearances: [{ appearance: 'luminosity', value: 'dark' }] },
    ], set);
    for (const { filename, appearances } of entries) {
      const png = fs.readFileSync(path.join(assets, set, filename));
      assert.equal(digest(png), pins[path.posix.join('ios/App/App/Assets.xcassets', set, filename)], name);
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20), png[25]], [1024, 1024, appearances ? 6 : 2], filename);
    }
    const setting = name === 'AppIcon' ? 'APPICON_NAME' : 'ALTERNATE_APPICON_NAMES';
    const lines = project.split('\n').filter(line => line.includes('ASSETCATALOG_COMPILER_' + setting + ' = '));
    assert.equal(lines.length, 2);
    // Whole names: AppIcon-Gold-Plain must not stand in for a missing AppIcon-Gold.
    assert.ok(lines.every(line => line.match(/AppIcon[\w-]*/g).includes(name)), name + ' must remain enabled in Debug and Release');
  }
});

test('the launch storyboard and privacy cover use the local MOVO mark and preserve the three legacy exports', () => {
  const storyboard = fs.readFileSync(path.join(root, 'Base.lproj/LaunchScreen.storyboard'), 'utf8');
  assert.match(storyboard, /contentMode="scaleAspectFit"[^>]*image="MOVOLoadingMark"/);
  for (const axis of ['centerX', 'centerY']) assert.ok(storyboard.includes('firstAttribute="' + axis + '"'));
  const scene = fs.readFileSync(path.join(root, 'SceneDelegate.swift'), 'utf8');
  assert.match(scene, /UIImage\(named: "MOVOLoadingMark"\)/);
  assert.ok(scene.includes('cover.isOpaque = true'));
  const mark = fs.readFileSync(path.join(assets, 'MOVOLoadingMark.imageset', 'MOVOLoadingMark.svg'), 'utf8');
  assert.deepEqual([...new Set(mark.match(/#[\da-f]{6}/gi))].sort(), ['#0b7a54', '#10a866', '#3dba78']);
  assert.doesNotMatch(mark, /<image|<script|href=|<text|stroke/i);
  const entries = catalog('Splash.imageset');
  assert.deepEqual(entries.map(entry => entry.scale).sort(), ['1x', '2x', '3x']);
  for (const { filename } of entries) {
    const png = fs.readFileSync(path.join(assets, 'Splash.imageset', filename));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20), png[25]], [2732, 2732, 2]);
    assert.equal(digest(png), 'c44a4e39c488b9aa5e2eb9e8fb1b016e5dd62f93714dbd66b067e120026bf51d', filename);
  }
});

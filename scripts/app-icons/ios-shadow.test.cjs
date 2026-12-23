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

test('the default icon and all four iOS alternatives use the exact reviewed opaque exports', () => {
  const project = fs.readFileSync(path.join(root, '../App.xcodeproj/project.pbxproj'), 'utf8');
  for (const kind of ['Color', 'Bronze', 'Silver', 'Gold', 'Platinum']) {
    const name = kind === 'Color' ? 'AppIcon' : 'AppIcon-' + kind;
    const set = name + '.appiconset';
    const entries = catalog(set);
    assert.equal(entries.length, 1);
    const [{ filename, size, platform, idiom }] = entries;
    assert.deepEqual([size, platform, idiom], ['1024x1024', 'ios', 'universal']);
    const png = fs.readFileSync(path.join(assets, set, filename));
    assert.equal(digest(png), pins[path.posix.join('ios/App/App/Assets.xcassets', set, filename)], name);
    assert.equal(png[25], 2, 'Apple icons must be RGB without alpha');
    const setting = kind === 'Color' ? 'APPICON_NAME' : 'ALTERNATE_APPICON_NAMES';
    const lines = project.split('\n').filter(line => line.includes('ASSETCATALOG_COMPILER_' + setting + ' = '));
    assert.equal(lines.length, 2);
    assert.ok(lines.every(line => line.includes(name)), name + ' must remain enabled in Debug and Release');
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

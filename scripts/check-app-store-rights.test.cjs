'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { prepare } = require('./prepare-app-store-assets.cjs');
const { checkBundle, submissionGaps } = require('./check-app-store-rights.cjs');

test('bundled Capgo notices match the locked versions and source packages', () => {
  const { packages } = require('../package-lock.json');
  const noticePath = path.join(__dirname, '../public/third-party-notices.txt');
  const notices = fs.readFileSync(noticePath, 'utf8').split(/\r?\n/);

  for (const name of ['@capgo/capacitor-app-attest', '@capgo/native-purchases']) {
    const { version, resolved } = packages[`node_modules/${name}`];
    const headings = notices.filter(line => line.startsWith(`${name}@`));
    assert.deepEqual(headings, [`${name}@${version}`], `Regenerate the notice for ${name}`);
    assert.equal(notices[notices.indexOf(headings[0]) + 1], `Source package: ${resolved}`);
  }
});

test('App Store packaging removes unreviewed build copies, preserves repository originals and notices, then rejects reinsertion', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'movo-rights-'));
  try {
    for (const dir of ['public/wallpapers', 'build/wallpapers', 'build/brands/offline', 'build/static/js', 'src/lib']) fs.mkdirSync(path.join(root, dir), { recursive: true });
    fs.writeFileSync(path.join(root, 'public/wallpapers/old.webp'), 'original repository bytes');
    fs.writeFileSync(path.join(root, 'build/wallpapers/old.webp'), 'unverified');
    fs.writeFileSync(path.join(root, 'build/brands/offline/bank.png'), 'unverified');
    fs.writeFileSync(path.join(root, 'build/asset-manifest.json'), '{}');
    fs.writeFileSync(path.join(root, 'build/third-party-notices.txt'), 'license\n'.repeat(200));
    fs.writeFileSync(path.join(root, 'src/lib/brandMarks.js'), 'export const BRAND_MARKS = {};');
    prepare(root);
    const approved = ['movo-christmas-full.webp', 'movo-christmas-full-tall.webp'];
    assert.throws(() => checkBundle(root), /missing or changed pinned media/);
    for (const name of approved) fs.copyFileSync(path.join(__dirname, '../public', name), path.join(root, 'build', name));
    assert.throws(() => checkBundle(root), /missing or changed pinned media fonts/);
    fs.cpSync(path.join(__dirname, '../public/fonts'), path.join(root, 'build/fonts'), { recursive: true });
    const video = 'movo-guide-v3.mp4';
    const copyVideo = () => fs.copyFileSync(path.join(__dirname, '../public', video), path.join(root, 'build', video));
    assert.throws(() => checkBundle(root), /missing or changed pinned media movo-guide-v3/);
    copyVideo();
    for (const name of ['movo-welcome-v1.mp4', 'movo-welcome-v1.webp']) {
      const file = path.join(root, 'build', name);
      assert.throws(() => checkBundle(root), /missing or changed pinned media movo-welcome/);
      fs.writeFileSync(file, 'changed');
      assert.throws(() => checkBundle(root), /missing or changed pinned media movo-welcome/);
      fs.copyFileSync(path.join(__dirname, '../public', name), file);
    }
    assert.throws(() => checkBundle(root), /missing or changed pinned media shadow/);
    fs.cpSync(path.join(__dirname, '../public/shadow'), path.join(root, 'build/shadow'), { recursive: true });
    const icons = ['icon-maskable-512.png', 'icon-maskable-512-plain.png', 'icon-512-plain.png', 'apple-touch-icon-plain.png'];
    for (const name of icons) fs.copyFileSync(path.join(__dirname, '../public', name), path.join(root, 'build', name));
    for (const name of icons) {
      const file = path.join(root, 'build', name), reviewed = fs.readFileSync(file);
      const refused = error => error.message === 'app_store_rights: missing or changed pinned media ' + name;
      fs.rmSync(file);
      assert.throws(() => checkBundle(root), refused);
      fs.writeFileSync(file, 'changed');
      assert.throws(() => checkBundle(root), refused);
      fs.writeFileSync(file, reviewed);
    }
    assert.throws(() => checkBundle(root), /missing or changed pinned media card-art/);
    const art = path.join(root, 'build/card-art'), artSource = path.join(__dirname, '../public/card-art');
    fs.cpSync(artSource, art, { recursive: true });
    for (const name of ['premium-01.webp', 'characters-05-t.webp', 'live-03.mp4']) {
      fs.appendFileSync(path.join(art, name), 'tampered');
      assert.throws(() => checkBundle(root), /missing or changed pinned media card-art/);
      fs.copyFileSync(path.join(artSource, name), path.join(art, name));
    }
    assert.throws(() => checkBundle(root), /missing or changed pinned media seasons/);
    const scenes = path.join(root, 'build/seasons');
    fs.cpSync(path.join(__dirname, '../public/seasons'), scenes, { recursive: true });
    for (const name of ['winter.webp', 'autumn-small.webp', 'tumbleweed.svg']) {
      fs.appendFileSync(path.join(scenes, name), 'tampered');
      assert.throws(() => checkBundle(root), /missing or changed pinned media seasons/);
      fs.copyFileSync(path.join(__dirname, '../public/seasons', name), path.join(scenes, name));
    }
    assert.equal(checkBundle(root), true);
    fs.appendFileSync(path.join(root, 'build', video), 'tampered');
    assert.throws(() => checkBundle(root), /missing or changed pinned media movo-guide-v3/);
    copyVideo();
    fs.appendFileSync(path.join(root, 'build', approved[0]), 'tampered');
    assert.throws(() => checkBundle(root), /missing or changed pinned media/);
    fs.copyFileSync(path.join(__dirname, '../public', approved[0]), path.join(root, 'build', approved[0]));
    assert.equal(checkBundle(root), true);
    assert.equal(fs.readFileSync(path.join(root, 'public/wallpapers/old.webp'), 'utf8'), 'original repository bytes');
    fs.writeFileSync(path.join(root, 'build/unknown.webp'), 'unlisted artwork');
    assert.throws(() => checkBundle(root), /unlisted media/);
    fs.unlinkSync(path.join(root, 'build/unknown.webp'));
    fs.writeFileSync(path.join(art, 'premium-99.webp'), 'unlisted card picture');
    assert.throws(() => checkBundle(root), /unlisted media card-art/);
    fs.unlinkSync(path.join(art, 'premium-99.webp'));
    assert.equal(checkBundle(root), true);
    fs.writeFileSync(path.join(root, 'build/brands/offline/reinserted.png'), 'not reviewed');
    assert.throws(() => checkBundle(root), /unreviewed assets remain/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('claiming review without evidence cannot authorize upload or rename the canonical bundle', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'movo-rights-'));
  try {
    const reviews = Object.fromEntries(['nameAndTrademark','originalAssetsAndLicenses','singleAppStoreRecord','storeMetadataAndScreenshots','signedDeviceAndLiveBackend'].map(key => [key, { status: 'reviewed', evidence: 'docs/app-store/evidence/missing.md' }]));
    assert.equal(submissionGaps(root, { bundleId: 'com.nasrinai.movo', reviews }).length, 5);
    assert.ok(submissionGaps(root, { bundleId: 'com.nasrinai.movo2', reviews }).includes('canonical bundle ID'));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('Apple evidence must be a nonempty regular file inside the review directory', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'movo-apple-evidence-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const directory = path.join(root, 'docs/app-store/evidence');
  const nested = path.join(directory, 'review');
  fs.mkdirSync(nested, { recursive: true });
  fs.writeFileSync(path.join(nested, 'summary.md'), 'Fictional test fixture');
  fs.writeFileSync(path.join(directory, 'empty.md'), '');
  fs.symlinkSync('review/summary.md', path.join(directory, 'alias.md'));
  fs.symlinkSync('review', path.join(directory, 'alias-dir'));
  const missing = name => submissionGaps(root, {
    bundleId: 'com.nasrinai.movo',
    reviews: { nameAndTrademark: { status: 'reviewed', evidence: 'docs/app-store/evidence/' + name } },
  }).includes('nameAndTrademark');

  assert.equal(missing('review/summary.md'), false);
  for (const status of ['complete','reviewed']) {
    assert.ok(submissionGaps(root, {
      bundleId: 'com.nasrinai.movo',
      reviews: { nameAndTrademark: { status, scope:'apple-owner-approval', evidence:'docs/app-store/evidence/review/summary.md' } },
    }).includes('nameAndTrademark'));
  }
  for (const name of ['', 'review', 'empty.md', 'alias.md', 'alias-dir/summary.md', 'review/../empty.md']) {
    assert.equal(missing(name), true, 'reject ' + JSON.stringify(name));
  }
  fs.renameSync(directory, directory + '-moved');
  fs.symlinkSync(directory + '-moved', directory);
  assert.equal(missing('review/summary.md'), true);
});

test('rights checks reject ambiguous stages and typos before inspecting the bundle', () => {
  const { rightsStage } = require('./check-app-store-rights.cjs');
  assert.equal(rightsStage([]), 'bundle');
  assert.equal(rightsStage(['--upload']), 'upload');
  assert.equal(rightsStage(['--submission']), 'submission');
  for (const args of [['--submission','--upload'], ['--upload','--submission'], ['--submit'], ['--upload','--upload']]) {
    assert.throws(() => rightsStage(args), /usage/);
  }
});

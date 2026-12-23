'use strict';
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const path = require('node:path');
const { EXCLUDED } = require('./prepare-app-store-assets.cjs');
const PINNED_MEDIA = Object.freeze({
  'movo-christmas-full.webp': 'b65b3bb7dfe26509b8d978d690db27dcf15b0d530c0d72038adfeadb7d25c81a',
  'movo-christmas-full-tall.webp': '5a081c3826444c66db6c9ad1abbf11d0e6ba7f483719d3f28e4fba902b419c04',
  // Unmodified OFL-1.1 Nunito variable subsets from @fontsource-variable/nunito 5.3.1.
  'fonts/nunito-cyrillic-ext.woff2': '88985ca614d50fbe06bf527b0d67703d01cab729d744e41c1b5b6bf67c3a08e5',
  'fonts/nunito-cyrillic.woff2': '63b14e3ef0966785438b8947380dfbcad178cbd3c6a5ed2172672ca0d8b839ac',
  'fonts/nunito-latin-ext.woff2': '2c8d792869818ecb253a46bc3c63c7013df7aac2f69291c3c85e5cdc94160960',
  'fonts/nunito-latin.woff2': 'ba344451eab25b217a165363b1982048a5e5830a0daf36577973955a04cac793',
  'fonts/nunito-vietnamese.woff2': '61e5958cf3c731423456b31739aa454317ea3bdcb205dd87090e94f632c3642b',
  // MOVO's narrated first-party screen recording with synthetic examples.
  // Matching the release artifact does not establish rights or submission approval.
  'movo-guide-v3.mp4': 'd22ecdc6f0db210e57d370f545373f98cc051eaff289109162f83afed513f2ff',
  // Cropped, silent MOVO screen montage supplied for Welcome and its still frame.
  'movo-welcome-v1.mp4': '7d8bc892e8cc222c6244d581cc6fcfb264a81330b40b9d0e777829c38f20bde0',
  'movo-welcome-v1.webp': '16d86603ca86fc05a7e80dfbe2682ebc53061d6bac68a90795cd9ce2c0b540c4',
  // Default tiles and marks never change during a seasonal launcher override.
  ...Object.fromEntries(Object.entries(require('./app-icons/shadow-web.json')).filter(([name]) => name.startsWith('shadow/'))),
  ...Object.fromEntries(Object.entries(require('./app-icons/launcher-icons.json')).map(([name, hash]) => [name.replace(/^public\//, ''), hash])
    .filter(([name]) => name.startsWith('shadow/') || name === 'icon-maskable-512.png' || /^[a-z0-9-]+-plain\.png$/.test(name))),
  // Card pictures and Live loops drawn by scripts/card-art. No photo, stock file or outside picture goes in.
  ...require('./card-art/files.json'),
  // Original generated landscapes and hand-coded weather and festival details.
  // Require a new review for any substitution, including the offline fallback.
  'seasons/autumn-wide.webp': '5f72fdfd58e3b4836bba5bf217c7f7a91f9df852ef04ee43071c31cf253fb429',
  'seasons/christmas-wide.webp': '8c03de5cf1f31d4bc48b9b351bdb644082f2c1b2ad76eaf3e9a3b678343c0482',
  'seasons/spring-wide.webp': 'abb08d311a31266fe69ce0011c5b999c22015c72d677ba29f0c16eb70d537845',
  'seasons/summer-wide.webp': '6c5adc2567fa6e9bfc72f2dab046d36e2c8f46808ded65ca7d24027cdad8edc2',
  'seasons/winter-wide.webp': '38012565d2ed6ef747021121fe57389b304b5e1f30e1e1366924f6617c041200',
  'seasons/autumn-small.webp': 'ca15c65abd1cf1a2aa89c5d0bf4dfadc4b502ed674b9f0833688d2f0bceb6d97',
  'seasons/autumn.webp': 'a725cda61174b5bb3530f1bfdccdadbec89ab8af14e4b6046430094f39417708',
  'seasons/blossoms.svg': '5b9d8e4b554ed37cb68c53d34d968d1f379db085152d7c12c418b3b85dddda12',
  'seasons/crescent.svg': 'b180b158697cfcaaad691dd6bd83f9cebc174851aa9f3b8ca14b0254a2143130',
  'seasons/fireworks.svg': '27017e04f6cf1cfa194b3e977a64ec1297a9d7b0f6cfa047876f3dcb49e187b3',
  'seasons/flurries.svg': 'a5d4fe9a27cbbfd9b0066319622bb4fbb48829e1a172b7373dcf5437dc610f42',
  'seasons/hearts.svg': '25d7755574e14e222224786d8494cb2ddc2edace39638b5e1e5f72298f1b57e7',
  'seasons/lanterns.svg': '64e16a0625b3bf7e23d29b2bb2f41f564cfb9c22637fb01eb25a3e71e76ebc6c',
  'seasons/leaves.svg': 'f49f10f2878467d9ec7298be2d964684a93fd61722e80ba91d9699d7af31bba9',
  'seasons/lights.svg': '85ef35a00201b70a2d3890ab7d2ce32fefe676784670fae72cfd1f8db1c3173f',
  'seasons/moon.svg': '7ad6aea749debd8ecbf1b17ecc95fe37f8f91daa8b668e03fcc931e8361bf703',
  'seasons/north-star.svg': 'ed7cc81f76f224e7a33b978231cd37bed7b1bb7f7f220636ec45fa71fb1cb510',
  'seasons/sand.svg': 'c46063c1babfd5a9aca878ca4a4a08aa8a8ede310791bffbf3d5053b0b32888f',
  'seasons/spring-small.webp': 'fc3783cb881e80dba494df7e7cb2a6354d1a88a39812830450d0830491438e4b',
  'seasons/spring.webp': '64efb5bbe866014404633613ba8a30ddf98111fcb83e0259bac7839b3c3d5f91',
  'seasons/summer-small.webp': 'd3e40a1eca02e61a0a793828f777c65cbcb7b35e1a66cfcb2b5fcdf0f1603d00',
  'seasons/summer.webp': '18ac123625347d2334b7cbb31d310077e3be7be4265e371634eef49cb45d0580',
  'seasons/tumbleweed.svg': '4b5c77513b46a717dafc030f2977eff473381b53f26a66139f0fd76b961c53cb',
  'seasons/winter-small.webp': '9c8f043e6dfabad5eb57b796f39bd11b9266e85df03a701646c57885ed363a6c',
  'seasons/winter.webp': '5fc5d6d5350ad43ed673045d7ac7935cee1a13c7efb595ba5fa46832712e1c04',
});
const REQUIRED = ['nameAndTrademark', 'originalAssetsAndLicenses', 'singleAppStoreRecord', 'storeMetadataAndScreenshots', 'signedDeviceAndLiveBackend'];
function checkBundle(root) {
  const build = path.join(root, 'build');
  const manifest = JSON.parse(fs.readFileSync(path.join(build, 'app-store-assets.json'), 'utf8'));
  if (manifest.policy !== 'original-only' || manifest.approvedByApple !== false) throw Error('app_store_rights: invalid production asset policy');
  for (const dir of EXCLUDED) {
    const folder = path.join(build, dir);
    const walk = current => fs.existsSync(current) && fs.readdirSync(current, { withFileTypes: true }).some(entry => entry.isDirectory() ? walk(path.join(current, entry.name)) : true);
    if (walk(folder)) throw Error('app_store_rights: unreviewed assets remain in ' + dir);
  }
  const ownRootMedia = new Set(['favicon.png', 'favicon.ico', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'email-mark.png']);
  // Require exact generated bytes, with no wildcard or upload exemption.
  for (const [name, expected] of Object.entries(PINNED_MEDIA)) {
    const file = path.join(build, name);
    if (!fs.existsSync(file) || createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== expected) throw Error('app_store_rights: missing or changed pinned media ' + name);
    ownRootMedia.add(name);
  }
  const inspect = (folder, relative = '') => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const name = relative + entry.name;
      if (entry.isDirectory()) inspect(path.join(folder, entry.name), name + '/');
      else if (/\.(?:png|ico|jpe?g|webp|svg|gif|mp[34]|woff2?|ttf)$/i.test(name) && !ownRootMedia.has(name) && !name.startsWith('static/') && !name.startsWith('ocr/')) throw Error('app_store_rights: unlisted media ' + name);
    }
  };
  inspect(build);
  if (fs.readFileSync(path.join(build, 'third-party-notices.txt'), 'utf8').length < 1000) throw Error('app_store_rights: license notices missing');
  // Ensure the compile-time branch really removed the inline trademark artwork chunk.
  const marks = fs.readFileSync(path.join(root, 'src/lib/brandMarks.js'), 'utf8');
  const sample = marks.match(/path: "([^"]{80,})"/)?.[1].slice(0, 80);
  if (sample) for (const file of fs.readdirSync(path.join(build, 'static/js')).filter(name => name.endsWith('.js'))) {
    if (fs.readFileSync(path.join(build, 'static/js', file), 'utf8').includes(sample)) throw Error('app_store_rights: inline trademark artwork remains bundled');
  }
  return true;
}
function hasEvidenceFile(root, relative) {
  if (typeof relative !== 'string' || !relative.startsWith('docs/app-store/evidence/') || relative.includes('..')) return false;
  try {
    // Resolve the checkout first because macOS temporary roots can be aliases.
    const file = path.join(fs.realpathSync(root), relative);
    if (fs.realpathSync(file) !== file) return false;
    const stat = fs.lstatSync(file);
    return stat.isFile() && stat.size > 0;
  } catch {
    return false;
  }
}

function submissionGaps(root, evidence) {
  const gaps = [];
  if (evidence.bundleId !== 'com.nasrinai.movo') gaps.push('canonical bundle ID');
  for (const key of REQUIRED) {
    const item = evidence.reviews?.[key];
    if (item?.status !== 'reviewed' || item.scope === 'apple-owner-approval' || !hasEvidenceFile(root, item.evidence)) gaps.push(key);
  }
  return gaps;
}
function rightsStage(args) {
  if (!args.length) return 'bundle';
  if (args.length === 1 && ['--submission', '--upload'].includes(args[0])) return args[0].slice(2);
  throw Error('usage: check-app-store-rights.cjs [--upload | --submission]');
}

if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  try {
    const stage = rightsStage(process.argv.slice(2));
    checkBundle(root);
    if (stage !== 'bundle') {
      const evidence = JSON.parse(fs.readFileSync(path.join(root, 'docs/app-store/submission-evidence.json'), 'utf8'));
      const gaps = submissionGaps(root, evidence).filter(key => stage !== 'upload' || key !== 'signedDeviceAndLiveBackend');
      if (gaps.length) throw Error('app_store_submission_held: owner/store evidence required: ' + gaps.join(', '));
    }
    console.log('MOVO App Store asset packaging: PASS; Apple approval is not established.');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { checkBundle, submissionGaps, rightsStage };

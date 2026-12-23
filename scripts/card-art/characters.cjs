'use strict';
/*
 * Photographs MOVO's own 3D companions (src/companion/rig) on a clear background for the Characters card pictures.
 *   node scripts/card-art/characters.cjs <folder> [sign ...]
 * Then: node scripts/card-art/render.cjs --characters <folder> characters-01 ...
 */
const fs = require('node:fs');
const path = require('node:path');
const { build } = require('esbuild');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const RIG = process.env.MOVO_COMPANION_RIG || path.join(ROOT, 'src/companion/rig');
const SIZE = 900;
// One fitting moment per character: [action, seconds into it].
const POSES = {
  aries: ['waving', 1.1], taurus: ['happy', 1.6], gemini: ['love', 1.8], cancer: ['welcome', 3], leo: ['cheering', 1.2], virgo: ['happy', 1.2],
  libra: ['waving', 1.5], scorpio: ['focused', 1.6], sagittarius: ['cheering', 1.6], capricorn: ['waving', 1.1], aquarius: ['happy', 2], pisces: ['love', 1.6],
};
const source = `import { WebGLRenderer, Color } from 'three';
import { portrait, loadLight } from ${JSON.stringify(path.join(RIG, 'stage.js'))};
window.photograph = async (sign, action, seconds, size) => {
  await loadLight(sign);
  const canvas = document.createElement('canvas');
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setClearColor(new Color(0), 0); renderer.setSize(size * 2, size * 2, false);
  const view = portrait(renderer, sign, {}); view.rig.layers(22);
  view.draw(action, 0, -.30, .10, false, .12); view.draw(action, seconds, -.30, .10, false, .12);
  const out = document.createElement('canvas'); out.width = out.height = size;
  const c = out.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(canvas, 0, 0, size, size);
  const png = out.toDataURL('image/png').split(',')[1];
  view.dispose(); renderer.dispose(); renderer.forceContextLoss(); return png;
};`;

async function main() {
  const [folder, ...signs] = process.argv.slice(2);
  if (!folder) throw Error('usage: characters.cjs <folder> [sign ...]');
  fs.mkdirSync(folder, { recursive: true });
  const bundle = await build({ stdin: { contents: source, resolveDir: ROOT, loader: 'js' }, bundle: true, write: false, format: 'iife', loader: { '.webp': 'dataurl', '.png': 'dataurl', '.bin': 'dataurl' }, logLevel: 'error' });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    for (const sign of signs.length ? signs : Object.keys(POSES)) {
      fs.writeFileSync(path.join(folder, sign + '.png'), Buffer.from(await page.evaluate(args => window.photograph(...args), [sign, ...POSES[sign], SIZE]), 'base64'));
      console.log(sign);
    }
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });

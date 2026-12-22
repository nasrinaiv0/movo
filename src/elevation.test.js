import fs from 'fs';
import path from 'path';

const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const css = read('Elevation.css').replace(/\/\*[\s\S]*?\*\//g, '');
const block = selector => css.slice(css.indexOf(selector + ' {')).match(/\{([\s\S]*?)\n\}/)[1];
const LEVELS = ['chip', 'tile', 'card', 'float', 'hero', 'well'].map(name => '--depth-' + name);

test('the depth layer loads after every other app stylesheet', () => {
  const sheets = [...read('App.js').matchAll(/^import '(\.\/[^']+\.css)';/gm)].map(m => m[1]);
  expect(sheets[sheets.length - 1]).toBe('./Elevation.css');
});

test('light and dark define the same levels, surfaces and wells', () => {
  const light = block('.movo-app.movo-app');
  const dark = block('.movo-app.movo-app.theme-dark');
  for (const token of [...LEVELS, '--raised', '--raised-lit', '--thumb-lit', '--well', '--tonal', '--lit-top', '--lit-low', '--surface-a']) {
    expect(light).toContain(token + ':');
    expect(dark).toContain(token + ':');
  }
});

test('depth comes from surfaces and shadows, never from a border, a rim or an animated shadow', () => {
  expect(css).not.toMatch(/border(?:-(?:top|bottom|left|right))?:\s*(?!0)[^;]*\b(?:solid|dashed)\b/);
  expect(css).not.toMatch(/(?:transition|animation)[^;]*box-shadow/);
  // A ring is a shadow with no offset and no blur but a spread.
  expect(css).not.toMatch(/(?:^|[\s,:])0 0 0 [\d.]+px/);
  // Shade inside a field stays under its top edge: the spread is negative, so the other sides show no line.
  for (const shade of css.match(/inset [^;]+/g)) if (/px/.test(shade)) expect(shade).toMatch(/^inset 0 \d+px \d+px -\d+px/);
});

test('reduced transparency makes every card solid', () => {
  expect(css).toMatch(/prefers-reduced-transparency: reduce\) \{ \.movo-app[^{]*\{ --surface-a: 1; \}/);
  expect(css).toMatch(/\.ios-reduce-transparency [^{]*\{ --surface-a: 1; \}/);
});

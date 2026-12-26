import fs from 'fs';
import path from 'path';
import { contrastTextForAccent, shadeForAccent } from './lib/accentContrast';
import { DEFAULT_DEPTH, depthLabel, depthOf, reliefFor } from './lib/depth';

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

test('a sheet keeps a solid colour under its gradient, because the iPhone glass is tinted from it', () => {
  expect(css).toMatch(/--sheet-surface: linear-gradient\([^;]*150px\) var\(--pop-bg\);/);
  const swift = fs.readFileSync(path.join(__dirname, '../ios/App/App/SheetGlass.swift'), 'utf8');
  expect(swift).toContain('container.overrideUserInterfaceStyle = dark ? .dark : .light');
});

const luminance = rgb => rgb.map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  .reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
const channels = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);

test.each(['#086b3a', '#2f6bff', '#7c4dff', '#ff8a1f', '#d32f2f', '#f4d81c', '#334155', '#efa1f3', '#808080'])(
  'shading %s never lowers the contrast of the text on it', accent => {
    const plain = channels(accent);
    const ink = channels(contrastTextForAccent(accent));
    const shade = shadeForAccent(accent).split(',').map(Number);
    const shaded = plain.map((v, i) => v * 0.85 + shade[i] * 0.15);
    expect(contrast(shaded, ink)).toBeGreaterThanOrEqual(contrast(plain, ink));
    expect(contrast(shaded, ink)).toBeGreaterThanOrEqual(4.5);
  }
);

test('the accent card shades only with the colour that keeps its text readable', () => {
  const hero = css.match(/--hero-light:([^;]+);/)[1];
  expect(hero.match(/rgba\(/g)).toHaveLength(hero.match(/var\(--accent-shade/g).length);
  expect(read('App.js')).toContain("'--accent-shade': shadeForAccent(accentHex)");
});

test('typing, choosing and keyboard focus stay visible on sheets', () => {
  const states = css.slice(css.lastIndexOf('.sheet-card.selected'));
  for (const rule of ['.sheet-card.selected', ':focus-within', '.sheet-form input', ':focus {', '.sheet-close', ':focus-visible']) expect(states).toContain(rule);
  // Four classes: the resting rule for dropdowns inside .sheet has three plus a two-class branch, and used to win.
  expect(states).toContain('.movo-app.movo-app.movo-app.movo-app :is(.sheet-form input, .sheet-form textarea, .sheet-form select, .sheet select)');
});

describe('Settings → Appearance → Depth and shadows', () => {
  test('starts fairly flat, and a missing or damaged value falls back to that', () => {
    expect(DEFAULT_DEPTH).toBe(30);
    for (const value of [undefined, null, '', 'deep', NaN]) expect(depthOf(value)).toBe(DEFAULT_DEPTH);
    expect([depthOf(-5), depthOf(0), depthOf('45'), depthOf(180)]).toEqual([0, 0, 45, 100]);
    expect([reliefFor(0), reliefFor(30), reliefFor(100)]).toEqual(['0', '0.3', '1']);
    expect([0, 30, 100].map(depthLabel)).toEqual(['Flat', 'Soft', 'Deep']);
  });

  test('one number scales every level, so 0 paints no shadow and no shading', () => {
    expect(css).toMatch(/--relief: \.3;/);
    const levels = [...css.matchAll(/--(?:depth-\w+|elev-card|hero-light|button-light):([^;]+);/g)].map(m => m[1]);
    expect(levels).toHaveLength(16);
    // The last argument of each colour is its strength: scaled, or already zero.
    for (const level of levels) for (const color of level.match(/rgba\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g))
      expect(color).toMatch(/, (?:0|calc\([\d.]+ \* var\(--relief\)\))\)$/);
  });

  test('App.js sets the number from the saved preference', () => {
    expect(read('App.js')).toContain("'--relief': reliefFor(prefs.depth)");
  });
});

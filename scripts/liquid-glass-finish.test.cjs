const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { FILES, finish, run } = require('./liquid-glass-finish.cjs');

const root = path.resolve(__dirname, '..');
const installed = entry => fs.readFileSync(path.join(root, entry.file), 'utf8');

test('the installed package carries the MOVO finish and running it again changes nothing', () => {
  run();
  for (const entry of FILES) assert.equal(finish(installed(entry), entry), installed(entry));
  assert.equal(run(), false);
});

test('no edge light, outline or colour split is left, and presses do not overshoot', () => {
  run();
  const [scene, springs, program] = FILES.map(installed);
  const material = scene.slice(scene.indexOf('// src/core/material.ts'), scene.indexOf('function Ye('));
  const values = [...material.matchAll(/\b(dispersion|shine|sheen|hairline): ([^,\n]+)/g)].map(match => match[2]);
  assert.equal(values.length, 10);
  assert.deepEqual([...new Set(values)], ['0']);
  // The edge shows the refracted page sharp, and the glass adds no colour: both themes.
  assert.deepEqual([...material.matchAll(/\brimSharp: ([^,\n]+)/g)].map(match => match[1]), ['1', '1', '0']); // light, dark, clear
  assert.deepEqual([...material.matchAll(/\bsaturation: ([\d.]+)/g)].map(match => match[1]), ['1', '1', '1']);
  // The drawing program splits colour along `split` and the label spread, and draws its lines with `weight` and `glint`.
  for (const zero of ['split=0.0;', 'seen=lensLabels(seen,at,vec2(0.0));', 'float weight=0.0;', 'float glint=0.0;']) assert.equal(program.split('*/' + zero).length - 1, 2, zero);
  const press = springs.slice(springs.indexOf('/*m0*/'), springs.indexOf('/*m3*/') + 60);
  assert.deepEqual([...press.matchAll(/dampingRatio: ([^,\n]+)/g)].map(match => match[1]), ['1', '1', '1', '1']);
});

test('an unexpected version stops the install and leaves every file alone', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'movo-glass-'));
  try {
    FILES.forEach((entry, i) => {
      const file = path.join(dir, entry.file);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, i ? 'another version' : installed(entry));
    });
    assert.throws(() => run(dir), /Unexpected version/);
    assert.equal(fs.readFileSync(path.join(dir, FILES[1].file), 'utf8'), 'another version');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

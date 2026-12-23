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
  const [scene, springs] = FILES.map(installed);
  const material = scene.slice(scene.indexOf('// src/core/material.ts'), scene.indexOf('function Ye('));
  const values = [...material.matchAll(/\b(dispersion|shine|sheen|hairline): ([^,\n]+)/g)].map(match => match[2]);
  assert.equal(values.length, 10);
  assert.deepEqual([...new Set(values)], ['0']);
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

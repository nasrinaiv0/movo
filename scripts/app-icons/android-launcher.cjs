'use strict';
// CI verifies the PNGs without installing Pillow or granting access to the archive.
// Regenerate with launcher-icons.py. launcher-icons.json holds the reviewed bytes.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const pins = require('./launcher-icons.json');

const res = process.env.MOVO_ICON_TEST_RES || path.resolve(__dirname, '../../android/app/src/main/res');
const densities = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };

function checkIcon(id) {
  const expected = [];
  function png(file, size, type) {
    const data = fs.readFileSync(path.join(res, file));
    assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', file);
    assert.equal(data.readUInt32BE(16), size, file);
    assert.equal(data.readUInt32BE(20), size, file);
    assert.equal(data[25], type, file);
    const digest = createHash('sha256').update(data).digest('hex');
    assert.equal(digest, pins['android/app/src/main/res/' + file], `Unrecognized launcher image ${file}`);
    expected.push(file);
  }

  for (const [density, size] of Object.entries(densities)) {
    png(`mipmap-${density}/${id}.png`, size, 2); // original RGB
    png(`mipmap-${density}/${id}_round.png`, size, 6); // RGBA
  }
  png(`drawable-xxxhdpi/${id}_foreground.png`, 432, 6);
  png(`drawable-xxxhdpi/${id}_backdrop.png`, 432, 2);

  for (const api of [26, 33]) {
    for (const suffix of ['', '_round']) {
      const name = `mipmap-anydpi-v${api}/${id}${suffix}.xml`;
      const xml = fs.readFileSync(path.join(res, name), 'utf8');
      assert.ok(xml.includes(`<background android:drawable="@drawable/${id}_backdrop" />`), name);
      assert.ok(xml.includes(`<foreground android:drawable="@drawable/${id}_foreground" />`), name);
      assert.equal(xml.includes('<monochrome '), api === 33, name);
      if (api === 33) assert.ok(xml.includes('<monochrome android:drawable="@drawable/ic_launcher_monochrome" />'), name);
      expected.push(name);
    }
  }
  // An anydpi legacy XML or an old vector could silently supersede the PNG.
  const actual = [];
  for (const dir of fs.readdirSync(res)) {
    if (!/^(mipmap|drawable)(-|$)/.test(dir)) continue;
    for (const file of fs.readdirSync(path.join(res, dir))) {
      if ([id, id + '_round', id + '_foreground', id + '_backdrop'].includes(path.parse(file).name)) actual.push(dir + '/' + file);
    }
  }
  assert.deepEqual(actual.sort(), expected.sort(), id);
}
/** The same icon without fireworks: one legacy size, and the shared wallet over a flat colour. */
function checkPlainIcon(id) {
  const files = [];
  for (const [suffix, type] of [['', 2], ['_round', 6]]) {
    const png = `mipmap-xxxhdpi/${id}_plain${suffix}.png`;
    const data = fs.readFileSync(path.join(res, png));
    assert.deepEqual([data.readUInt32BE(16), data.readUInt32BE(20), data[25]], [192, 192, type], png);
    assert.equal(createHash('sha256').update(data).digest('hex'), pins['android/app/src/main/res/' + png], png);
    files.push(png);
    for (const api of [26, 33]) {
      const name = `mipmap-anydpi-v${api}/${id}_plain${suffix}.xml`;
      const lit = fs.readFileSync(path.join(res, `mipmap-anydpi-v${api}/${id}${suffix}.xml`), 'utf8');
      const colour = id === 'ic_launcher' ? 'ic_launcher_plain' : 'movo_icon_plain';
      assert.equal(fs.readFileSync(path.join(res, name), 'utf8'), lit.replace(`@drawable/${id}_backdrop`, `@color/${colour}`), name);
      files.push(name);
    }
  }
  const actual = fs.readdirSync(res).filter(dir => /^(mipmap|drawable)(-|$)/.test(dir))
    .flatMap(dir => fs.readdirSync(path.join(res, dir)).filter(file => path.parse(file).name.startsWith(id + '_plain')).map(file => `${dir}/${file}`));
  assert.deepEqual(actual.sort(), files.sort(), id);
}
module.exports = { res, checkIcon, checkPlainIcon };

'use strict';
// MOVO's finish for @moerat/liquid-glass 0.1.0 (MIT). The owner's design rules are glass without rims, outlines or
// colour fringes, and motion without bounce. The package has no option for either, so a few numbers are changed after
// install. Every file is checked against its exact original first: any other version stops the build instead of being
// half changed.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');

const CHUNKS = 'node_modules/@moerat/liquid-glass/dist/chunks/';
const FILES = [
  { // The material: no colour split, no edge light, no outline.
    file: CHUNKS + 'scene-0oCX2wJL.js',
    sha256: 'ef162ebb3a85d9fd69e147f1b02766bc59c33f975bf4c531b1719a350fd39fd1',
    edits: [
      ['dispersion: .22', 'dispersion: 0'],
      ['shine: .125,\n\t\tsheen: .075,\n\t\thairline: .34,', 'shine: 0,\n\t\tsheen: 0,\n\t\thairline: 0,'],
      ['shine: .17,\n\t\tsheen: .055,\n\t\thairline: .34,', 'shine: 0,\n\t\tsheen: 0,\n\t\thairline: 0,'],
      ['shine: i ? .21 : .15,\n\t\thairline: i ? .46 : .38,', 'shine: 0,\n\t\thairline: 0,'],
    ],
  },
  { // A pressed control rises, follows the finger and settles without overshooting.
    file: CHUNKS + 'styles-DdRhgMYB.js',
    sha256: 'f9961634a01617306de79f7bbc35f46762654009a0dcb6163c8eb05fe2cb3983',
    edits: [
      ['dampingRatio: .54,\n\t\t\tresponse: .18', 'dampingRatio: 1,\n\t\t\tresponse: .18'],
      ['dampingRatio: .45,\n\t\t\tresponse: .3\n', 'dampingRatio: 1,\n\t\t\tresponse: .3\n'],
      ['minimumGrow: 5.5,\n\tfollow: {\n\t\tdampingRatio: .82,', 'minimumGrow: 5.5,\n\tfollow: {\n\t\tdampingRatio: 1,'],
      ['response: .14\n\t},\n\tsettle: {\n\t\tdampingRatio: .62,', 'response: .14\n\t},\n\tsettle: {\n\t\tdampingRatio: 1,'],
    ],
  },
];
const hash = text => createHash('sha256').update(text).digest('hex');

/** The finished text of one file. Running it on an already finished file changes nothing. */
function finish(text, { file, sha256, edits }) {
  const swap = (all, from, to) => {
    assert.equal(all.split(from).length, 2, `Expected exactly one match in ${file}: ${from}`);
    return all.replace(from, () => to);
  };
  const mark = `/* MOVO finish: ${edits.length} changes */\n`;
  if (text.startsWith(mark)) {
    const original = edits.reduceRight((all, [from], i) => all.replace(`/*m${i}*/${edits[i][1]}`, () => from), text.slice(mark.length));
    assert.equal(hash(original), sha256, `Unexpected contents in ${file}`);
    return text;
  }
  assert.equal(hash(text), sha256, `Unexpected version of ${file}`);
  return mark + edits.reduce((all, [from, to], i) => swap(all, from, `/*m${i}*/${to}`), text);
}

function run(root = path.resolve(__dirname, '..')) {
  // All files are checked before the first one is written.
  const next = FILES.map(entry => {
    const file = path.join(root, entry.file);
    const before = fs.readFileSync(file, 'utf8');
    return { file, before, after: finish(before, entry) };
  });
  next.forEach(({ file, before, after }) => { if (after !== before) fs.writeFileSync(file, after); });
  return next.some(({ before, after }) => before !== after);
}
module.exports = { finish, run, FILES };
if (require.main === module) console.log('Liquid glass finish: ' + (run() ? 'applied' : 'already applied'));

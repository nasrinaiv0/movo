'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {SIGNS, makeGLB} = require('./rig.cjs');
const destination = process.argv[2];
if (!destination) { console.error('Usage: node scripts/mascot-rig/generate.cjs <new output directory>'); process.exit(1); }
const dir = path.resolve(destination);
// Fail closed on an existing directory; never overwrite another asset collection.
fs.mkdirSync(dir, {recursive:false});
for (const sign of Object.keys(SIGNS)) fs.writeFileSync(path.join(dir, sign + '.glb'), makeGLB(sign), {flag:'wx'});
console.log('Generated 12 procedural prototype GLBs in ' + dir);

'use strict';
/* Records the exact bytes of every card picture and Live loop. check-app-store-rights.cjs refuses an iPhone build with any other file. Run after a reviewed redraw. */
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const folder = path.resolve(__dirname, '../../public/card-art');
const files = fs.readdirSync(folder).filter(name => /^[a-z0-9-]+\.(?:webp|mp4)$/.test(name)).sort();
const record = Object.fromEntries(files.map(name => ['card-art/' + name, createHash('sha256').update(fs.readFileSync(path.join(folder, name))).digest('hex')]));
fs.writeFileSync(path.join(__dirname, 'files.json'), JSON.stringify(record, null, 2) + '\n');
console.log(files.length + ' files recorded');

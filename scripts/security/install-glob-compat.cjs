'use strict';
// Exact-file dev-only compatibility patch for pinned upstream consumers.
// No network, no production code, no changes to Glob or audit metadata.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname,'../..');
const nodeModules = path.join(root,'node_modules');
const glob = path.join(nodeModules,'glob/package.json');
if (!fs.existsSync(glob)) {
  if (process.env.NODE_ENV === 'production' || (process.env.npm_config_omit || '').split(/[ ,\n]+/).includes('dev')) process.exit(0);
  throw Error('Patched development Glob is missing');
}
assert.equal(JSON.parse(fs.readFileSync(glob,'utf8')).version,'14.0.7');
const rimrafHash='c9db3ffef2ac43cd93b4284147cdd4bfb264eec0ad1a3e69109bc0371b128ee7';
const files = {
  '@jest/reporters/build/CoverageReporter.js':'23d48ccceed88a80c91e5c3585761d0cdc3aea8a90da221b57d4635015592c04',
  'jest-config/build/normalize.js':'a4df24a5a93b27c4dcc185b11359e93d3d138f6d983c532de4eceebe2a955057',
  'jest-runtime/build/helpers.js':'da25be8a4c1f71d4d622b4d7fcbb54ad2a3aa6fd28efd07f77a8d11c4efee81a',
  'test-exclude/index.js':'2efc00ea24843849d9c0bf0967b3dc199f6a03fdbd4fc38e417a5317922cc6c5',
  'workbox-build/build/lib/get-file-details.js':'07d791fb99fb8a88d622078a9a47ee6466802add20935a62ea04648173971807',
  'fork-ts-checker-webpack-plugin/lib/eslint-reporter/reporter/EsLintReporter.js':'47f47afc2a2c9775ed5d71897e0d98a24f0163f24707d90f9570f1841ad3f855',
  '@jest/core/node_modules/rimraf/rimraf.js':rimrafHash,
  'flat-cache/node_modules/rimraf/rimraf.js':rimrafHash,
  'webpack-dev-server/node_modules/rimraf/rimraf.js':rimrafHash,
};
const hash = text => createHash('sha256').update(text).digest('hex');
const changes=[];
for(const [name, expected] of Object.entries(files)){
  const file=path.join(nodeModules,name);
  assert.equal(fs.realpathSync(file),file,'Unexpected symlink: '+name);
  const text=fs.readFileSync(file,'utf8');
  const relative=path.relative(path.dirname(file),path.join(__dirname,'glob-legacy-compat.cjs')).split(path.sep).join('/');
  const target='require('+JSON.stringify(relative)+')';
  const pattern=/require\((['"])glob\1\)/g;
  if(hash(text)===expected){
    assert.equal([...text.matchAll(pattern)].length,1,name);
    changes.push([file,text.replace(pattern,target)]);
  }else{
    const original=text.replace(target, name.startsWith('workbox-build/')||name.startsWith('fork-ts-checker-')||name.endsWith('/rimraf.js')?'require("glob")':"require('glob')");
    assert.equal(hash(original),expected,'Unexpected upstream source: '+name);
    assert.equal([...text.matchAll(pattern)].length,0,name);
  }
}
for(const [file,text] of changes)fs.writeFileSync(file,text);
console.log('Glob compatibility: '+Object.keys(files).length+' verified legacy consumers; '+changes.length+' updated');

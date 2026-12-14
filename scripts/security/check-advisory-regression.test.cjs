'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {verify}=require('./check-advisory-regression.cjs');
const lock={lockfileVersion:3,packages:{'':{},'node_modules/resolve-url-loader':{version:'5.0.0',dev:true},'node_modules/postcss':{version:'8.5.32',dev:true},'node_modules/@tootallnate/once':{version:'2.0.1',dev:true},'node_modules/svgo/node_modules/nth-check':{version:'1.0.2',dev:true}}};
const entry={name:'nth-check',severity:'high',nodes:['node_modules/svgo/node_modules/nth-check'],via:[{url:'https://github.com/advisories/GHSA-rp65-9cf3-cjxr',severity:'high'}]};
const make=(entries={})=>{const counts={info:0,low:0,moderate:0,high:0,critical:0,total:Object.keys(entries).length};for(const x of Object.values(entries))counts[x.severity]++;return {auditReportVersion:2,vulnerabilities:entries,metadata:{vulnerabilities:counts}};};
test('accept known findings and reductions',()=>{verify(make({'nth-check':entry}),lock);verify(make(),lock);});
test('reject registry errors and absent counts',()=>{assert.throws(()=>verify({...make(),error:{}},lock));assert.throws(()=>verify({auditReportVersion:2,vulnerabilities:{}},lock));});
test('reject unknown affected package',()=>assert.throws(()=>verify(make({other:{...entry,name:'other'}}),lock)));
test('reject new advisory on known package',()=>assert.throws(()=>verify(make({'nth-check':{...entry,via:[{...entry.via[0],url:'https://github.com/advisories/GHSA-aaaa-bbbb-cccc'}]}}),lock)));
test('reject reintroduced PostCSS advisory',()=>assert.throws(()=>verify(make({'nth-check':{...entry,via:[{...entry.via[0],url:'https://github.com/advisories/GHSA-7fh5-64p2-3v2j'}]}}),lock)));
test('reject severity increase',()=>assert.throws(()=>verify(make({'nth-check':{...entry,severity:'critical'}}),lock)));
test('reject malformed via and inconsistent totals',()=>{assert.throws(()=>verify(make({'nth-check':{...entry,via:[]}}),lock));const x=make();x.metadata.vulnerabilities.total=1;assert.throws(()=>verify(x,lock));});
test('reject reintroduced nested vulnerable version',()=>{const x=structuredClone(lock);x.packages['node_modules/resolve-url-loader/node_modules/postcss']={version:'7.0.39',dev:true};assert.throws(()=>verify(make(),x));});
test('reject dev chain production exposure',()=>{const x=structuredClone(lock);delete x.packages['node_modules/postcss'].dev;assert.throws(()=>verify(make(),x));});
test('reject a new installation path for an already-known advisory',()=>{const x=structuredClone(lock);x.packages['node_modules/nth-check']={version:'1.0.2',dev:true};assert.throws(()=>verify(make({'nth-check':{...entry,nodes:[...entry.nodes,'node_modules/nth-check']}}),x),/new affected path/);});
test('reject a known affected path no longer dev-only',()=>{const x=structuredClone(lock);delete x.packages[entry.nodes[0]].dev;assert.throws(()=>verify(make({'nth-check':entry}),x),/not dev-only/);});
test('reject absent, empty and duplicate affected paths',()=>{for(const nodes of [undefined,[],[...entry.nodes,...entry.nodes]])assert.throws(()=>verify(make({'nth-check':{...entry,nodes}}),lock),/invalid affected paths/);});
test('reject restored once version even if registry report is clean',()=>{const x=structuredClone(lock);x.packages['node_modules/@tootallnate/once'].version='1.1.2';assert.throws(()=>verify(make(),x));});
test('reject restored nested vulnerable once and production exposure',()=>{for(const invalid of [{version:'1.1.2',dev:true},{version:'2.0.1',dev:false}]){const x=structuredClone(lock);x.packages['node_modules/http-proxy-agent/node_modules/@tootallnate/once']=invalid;assert.throws(()=>verify(make(),x));}});
test('reject resolved once advisory and dependent jest finding',()=>{for(const name of ['@tootallnate/once','jest']){assert.throws(()=>verify(make({[name]:{name,severity:'low',nodes:['node_modules/'+name],via:[{url:'https://github.com/advisories/GHSA-vpq2-c234-7xj6',severity:'low'}]}}),lock),/new affected dependency/);}});

test('accept the existing webpack dev-server advisory reported through the optional React Refresh peer', () => {
  const peer = '@pmmmwh/react-refresh-webpack-plugin';
  const peerPath = `node_modules/${peer}`;
  const serverPath = 'node_modules/webpack-dev-server';
  const registryReport = {
    [peer]: { name: peer, severity: 'moderate', nodes: [peerPath], via: ['webpack-dev-server'] },
    'webpack-dev-server': {
      name: 'webpack-dev-server', severity: 'moderate', nodes: [serverPath],
      via: [{ url: 'https://github.com/advisories/GHSA-m28w-2pqf-7qgj', severity: 'moderate' }],
    },
    'react-scripts': {
      name: 'react-scripts', severity: 'moderate', nodes: ['node_modules/react-scripts'],
      via: [peer, 'webpack-dev-server'],
    },
  };
  const manifest = structuredClone(lock);
  manifest.packages[peerPath] = { version: '0.5.17', dev: true };
  manifest.packages[serverPath] = { version: '4.15.2', dev: true };
  manifest.packages['node_modules/react-scripts'] = { version: '5.0.1', dev: true };
  assert.equal(verify(make(registryReport), manifest).moderate, 3);

  registryReport[peer].via = [{ url: 'https://github.com/advisories/GHSA-aaaa-bbbb-cccc', severity: 'moderate' }];
  assert.throws(() => verify(make(registryReport), manifest), /new or regressed advisory/);
  registryReport[peer].via = ['webpack-dev-server'];
  manifest.packages[peerPath].dev = false;
  assert.throws(() => verify(make(registryReport), manifest), /not dev-only/);
});

test('CI requires a clean audit even for historically accepted development advisories', () => {
  const { verifyClean } = require('./check-advisory-regression.cjs');
  assert.equal(verifyClean(make(), lock).total, 0);
  assert.throws(() => verifyClean(make({'nth-check':entry}), lock), /Unresolved development/);
  assert.throws(() => verifyClean({...make(), error:{}}, lock), /invalid registry audit/);
});

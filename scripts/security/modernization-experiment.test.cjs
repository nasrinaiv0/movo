'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { prepare, checkLock, audit, plans } = require('./modernization-experiment.cjs');

// The experiment targets a historical lockfile. Keep its fixture stable as the app upgrades.
const base = {
  dependencies: { 'fixture-runtime': '1.0.0' },
  devDependencies: { 'react-scripts': '5.0.1' },
  overrides: { 'http-proxy-agent@4.0.1': { '@tootallnate/once': '2.0.1' } },
};
const lock = {
  lockfileVersion: 3,
  packages: {
    '': { dependencies: base.dependencies, devDependencies: base.devDependencies },
    'node_modules/fixture-runtime': { version: '1.0.0' },
    'node_modules/@tootallnate/once': { version: '2.0.1', dev: true },
    'node_modules/svgo': { version: '1.3.2', dev: true },
    'node_modules/webpack-dev-server': { version: '4.15.2', dev: true },
  },
};

const targets = [...new Set(Object.values(plans).flatMap(plan => plan.targets))];
const before = {
  auditReportVersion: 2,
  vulnerabilities: { fixture: { via: targets.map(id => ({ url: `https://github.com/advisories/${id}` })) } },
  metadata: { vulnerabilities: { total: 1 } },
};
const prod = { auditReportVersion: 2, vulnerabilities: {}, metadata: { vulnerabilities: { total: 0 } } };

for (const mode of Object.keys(plans)) {
  test(`${mode} manifest changes overrides only`, () => {
    const candidate = prepare(mode, base, lock);
    assert.deepEqual({ ...candidate, overrides: base.overrides }, base);
    assert.deepEqual(candidate.overrides['http-proxy-agent@4.0.1'], { '@tootallnate/once': '2.0.1' });
  });
}

test('reject unknown mode or override conflict', () => {
  assert.throws(() => prepare('bad', base, lock), /invalid experiment/);
  const conflicting = { ...base, overrides: { ...base.overrides, 'react-scripts@5.0.1': {} } };
  assert.throws(() => prepare('svg', conflicting, lock), /existing override requires review/);
});

test('reject production lock drift and no resolution', () => {
  assert.throws(() => checkLock(lock, lock), /no candidate resolution/);
  const candidate = structuredClone(lock);
  candidate.packages['node_modules/fixture-runtime'].version = '0.0.0';
  assert.throws(() => checkLock(lock, candidate), /production graph or root changed/);
});

test('allow dev-only graph change for experiment', () => {
  const candidate = structuredClone(lock);
  candidate.packages['node_modules/svgo'].version = '2.8.4';
  checkLock(lock, candidate);
});

test('reject remaining targets even if audit format valid', () => {
  for (const mode of Object.keys(plans)) {
    assert.throws(() => audit(mode, before, before, prod, lock), /target remains/);
  }
});

test('webpack experiment targets patched middleware rather than vulnerable predecessor', () => {
  assert.equal(plans.webpack.overrides['webpack-dev-server@5.2.6']['webpack-dev-middleware'], '7.4.6');
});

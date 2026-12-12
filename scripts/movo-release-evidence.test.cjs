'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createMovoServer } = require('./serve-movo.cjs');
const { releaseCommit, verifyEvidence, verifyVercel, writeEvidence } = require('./movo-release-evidence.cjs');

const COMMIT = 'a'.repeat(40);
const ART = ['movo-christmas-full.webp', 'movo-christmas-full-tall.webp'];

async function fixture(t, overrides = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'movo-release-test-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const entries = ['static/css/main.abcd.css', 'static/js/main.ef12.js'];
  const files = {
    [entries[0]]: 'body{}', [entries[1]]: 'window.testOnly = true;',
    'asset-manifest.json': JSON.stringify({ entrypoints: entries }),
    'index.html': `<script src="/splash.js"></script><script src="/${entries[1]}"></script><link rel="stylesheet" href="/${entries[0]}"><style>body{background:url('/${ART[0]}'),url('/${ART[1]}')}</style>`,
    'splash.js': 'window.splashFixture = true;', 'sw.js': '/* worker fixture */',
  };
  for (const [file, contents] of Object.entries(files)) {
    const target = path.join(dir, file);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, contents);
  }
  await Promise.all(ART.map(asset => fs.copyFile(path.resolve(__dirname, '../public', asset), path.join(dir, asset))));
  const server = createMovoServer({ buildDir: dir });
  const handler = server.listeners('request')[0];
  server.removeListener('request', handler);
  server.on('request', (req, res) => overrides[req.url] ? overrides[req.url](req, res) : handler(req, res));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  return { dir, url: `http://127.0.0.1:${server.address().port}` };
}

test('built and hosted manifests match the approved SHA, assets and missing-file status', async t => {
  const { dir, url } = await fixture(t);
  const result = await writeEvidence(dir, COMMIT);
  const verified = await verifyEvidence(url, COMMIT);
  assert.equal(verified.length, 8);
  assert.deepEqual(verified, result.files.map(file => file.path));
  await assert.rejects(verifyEvidence(url, 'b'.repeat(40)), /approved commit/);
  await fs.writeFile(path.join(dir, 'splash.js'), 'changed');
  await assert.rejects(verifyEvidence(url, COMMIT), /splash\.js differs/);
});

test('verification rejects a successful HTML rewrite for artwork or a missing asset', async t => {
  const html = (_req, res) => { res.setHeader('Content-Type', 'text/html'); res.end('index.html'); };
  const overrides = { [`/${ART[0]}`]: html };
  const { dir, url } = await fixture(t, overrides);
  await writeEvidence(dir, COMMIT);
  await assert.rejects(verifyEvidence(url, COMMIT), /movo-christmas-full\.webp returned text\/html/);
  delete overrides[`/${ART[0]}`];
  overrides['/movo-release-missing-asset.webp'] = html;
  await assert.rejects(verifyEvidence(url, COMMIT), /Missing WebP returned HTTP 200/);
});

test('Vercel routes missing files to a real 404 before the owner and CRA shell fallbacks', async () => {
  const { rewrites } = require('../vercel.json');
  // Vercel tries files and functions first. Exercise the ordered rules for misses only.
  const rewrite = pathname => rewrites.find(({ source }) => new RegExp(`^${source}$`).test(pathname));
  for (const pathname of [
    '/movo-release-missing-asset.webp', '/wallpapers/absent.webp', '/owner/missing.js',
    '/.well-known/missing.json', '/static/js/main.missing.chunk.js',
  ]) {
    const route = rewrite(pathname);
    assert.equal(route?.statusCode, 404, pathname);
    assert.equal(route.destination, '/404.txt', pathname);
  }
  assert.ok((await fs.stat(path.resolve(__dirname, '../public/404.txt'))).isFile());
  for (const pathname of ['/', '/wallet', '/v1.0/settings', '/api/owner', '/api/missing.json']) {
    assert.equal(rewrite(pathname), undefined, pathname);
  }
  for (const pathname of ['/owner', '/owner/app-experience']) {
    assert.equal(rewrite(pathname)?.destination, '/index.html', pathname);
  }
  for (const pathname of ['/friend', '/privacy', '/security', '/terms']) {
    assert.equal(rewrite(pathname)?.destination, `${pathname}.html`, pathname);
  }
});

test('build evidence rejects absent, malformed or replaced Christmas artwork', async t => {
  const { dir } = await fixture(t);
  await fs.copyFile(path.join(dir, ART[0]), path.join(dir, ART[1]));
  await assert.rejects(writeEvidence(dir, COMMIT), /unexpected dimensions/);
  await fs.writeFile(path.join(dir, ART[1]), '<html>');
  await assert.rejects(writeEvidence(dir, COMMIT), /RIFF\/WebP/);
  await fs.unlink(path.join(dir, ART[1]));
  await assert.rejects(writeEvidence(dir, COMMIT), /ENOENT/);
});

test('build evidence refuses a shell pointing at unrelated or missing startup bundles', async t => {
  const { dir } = await fixture(t);
  const index = path.join(dir, 'index.html');
  const html = await fs.readFile(index, 'utf8');
  await fs.writeFile(index, html.replace('/static/js/main.ef12.js', '/static/js/main.ee11.js'));
  await assert.rejects(writeEvidence(dir, COMMIT), /expected startup bundles/);
  await fs.writeFile(path.join(dir, 'asset-manifest.json'), JSON.stringify({ entrypoints: ['static/js/main.ef12.js'] }));
  await assert.rejects(writeEvidence(dir, COMMIT), /Unexpected application entrypoints/);
});

test('a Git-linked Vercel release requires verifiable source metadata', () => {
  assert.equal(releaseCommit({ VERCEL: '1', VERCEL_GIT_COMMIT_SHA: COMMIT }), COMMIT);
  assert.throws(() => releaseCommit({ VERCEL: '1' }), /did not supply/);
});

test('hosted verification rejects a different project, production target, and unexpected source SHA', async t => {
  const env = { MOVO_VERCEL_READ_TOKEN: 'synthetic-token', MOVO_VERCEL_PROJECT_ID: 'prj_valid', MOVO_VERCEL_TEAM_ID: 'team_valid' };
  const source = { type: 'github', repoId: 1416421136, sha: COMMIT };
  const good = { id: 'dpl_candidate', projectId: 'prj_valid', target: null, readyState: 'READY', source: 'git', gitSource: source, meta: { githubCommitSha: COMMIT } };
  const fetch = t.mock.method(globalThis, 'fetch');
  for (const [override, error] of [
    [{ projectId: 'prj_other' }, /different deployment or project/],
    [{ project: { id: 'prj_other' } }, /different deployment or project/],
    [{ target: 'production' }, /READY preview/],
    [{ alias: ['movo.nasrinai.com'] }, /serves the production/],
    [{ gitSource: undefined }, /missing the canonical MOVO Git source/],
    [{ source: 'cli' }, /missing the canonical MOVO Git source/],
    [{ gitSource: { ...source, repoId: 1 } }, /missing the canonical MOVO Git source/],
    [{ gitSource: { ...source, sha: 'b'.repeat(40) } }, /differs from the approved commit/],
    [{ meta: { githubCommitSha: 'b'.repeat(40) } }, /differs from the approved commit/],
  ]) {
    fetch.mock.mockImplementationOnce(async url => {
      assert.equal(String(url), 'https://api.vercel.com/v13/deployments/dpl_candidate?teamId=team_valid&withGitRepoInfo=true');
      return Response.json({ ...good, ...override });
    });
    await assert.rejects(verifyVercel(good.id, COMMIT, env), error);
  }
  await assert.rejects(verifyVercel('https://movo-git-main-nasrinai-inc.vercel.app', COMMIT, env), /immutable MOVO Preview URL/);
  await assert.rejects(verifyVercel('https://movo.nasrinai.com', COMMIT, env), /immutable MOVO Preview URL/);
  fetch.mock.mockImplementationOnce(async () => Response.json({ ...good, url: 'movo-other-nasrinai-inc.vercel.app' }));
  await assert.rejects(verifyVercel('https://movo-preview-nasrinai-inc.vercel.app', COMMIT, env), /different deployment or project/);
});

test('the exact hosted preview uses separate credentials for deployment metadata and verified public files', async t => {
  const { dir, url } = await fixture(t);
  const origin = 'https://movo-preview-nasrinai-inc.vercel.app';
  await writeEvidence(dir, COMMIT);
  const request = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (target, options) => {
    if (target.hostname === 'api.vercel.com') {
      assert.deepEqual(options.headers, { Authorization: 'Bearer synthetic-token' });
      return Promise.resolve(Response.json({
        id: 'dpl_candidate', project: { id: 'prj_valid' }, target: null, readyState: 'READY', url: new URL(origin).hostname, source: 'git',
        gitSource: { type: 'github', repoId: '1416421136', sha: COMMIT },
      }));
    }
    assert.equal(target.origin, origin);
    assert.deepEqual(options.headers, { 'x-vercel-protection-bypass': 'synthetic-bypass' });
    assert.equal(options.redirect, 'error');
    return request(new URL(target.pathname, url));
  });
  const env = {
    MOVO_VERCEL_READ_TOKEN: 'synthetic-token', MOVO_VERCEL_PROJECT_ID: 'prj_valid', MOVO_VERCEL_TEAM_ID: 'team_valid',
    MOVO_VERCEL_PREVIEW_BYPASS: 'synthetic-bypass',
  };
  for (const reference of ['dpl_candidate', origin]) {
    const verified = await verifyVercel(reference, COMMIT, env);
    assert.equal(verified.origin, origin);
    assert.equal(verified.deploymentId, 'dpl_candidate');
    assert.equal(verified.paths.length, 8);
  }
});

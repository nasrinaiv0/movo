const test = require('node:test');
const assert = require('node:assert/strict');
const { webcrypto } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const origin = 'https://movo.test';
const publicFiles = {
  '/index.html': 'text/html', '/splash.js': 'application/javascript', '/manifest.json': 'application/json',
  '/favicon.png': 'image/png', '/shadow/color-mark.png': 'image/png', '/apple-touch-icon.png': 'image/png', '/icon-192.png': 'image/png',
  '/icon-512.png': 'image/png', '/movo-christmas-full.webp': 'image/webp', '/movo-christmas-full-tall.webp': 'image/webp',
  '/movo-welcome-v1.webp': 'image/webp', '/movo-welcome-v1.mp4': 'video/mp4',
  '/static/js/main.fixture.js': 'application/javascript', '/brands/offline/bank.png': 'image/png',
  '/scrollbars.css': 'text/css', '/fonts/nunito.css': 'text/css', '/fonts/nunito-latin.woff2': 'font/woff2',
  '/static/media/atlas_pisces.abcdef01.webp': 'image/webp', '/static/media/light-pisces.0a1b2c3d.bin': 'application/octet-stream',
  '/static/media/galaxy-pisces.01234567.webp': 'image/webp', '/static/media/pisces.98765432.webp': 'image/webp',
  '/wallpapers/card.webp': 'image/webp', '/ocr/lang/eng.traineddata.gz': 'application/octet-stream',
};
const fixtureName = '/static/js/main.fixture.js';

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'movo-worker-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const dir of ['scripts', 'public', 'build/brands/offline', 'build/wallpapers', 'build/ocr/lang', 'build/static/js', 'build/static/media', 'build/fonts', 'build/shadow']) {
    fs.mkdirSync(path.join(root, dir), { recursive: true });
  }
  fs.copyFileSync(path.join(__dirname, 'build-offline-worker.cjs'), path.join(root, 'scripts/build-offline-worker.cjs'));
  fs.copyFileSync(path.join(__dirname, '../public/sw.js'), path.join(root, 'public/sw.js'));
  const appFile = name => path.join(root, 'build', name);
  fs.writeFileSync(appFile('asset-manifest.json'), JSON.stringify({
    files: { main: fixtureName, 'static/media/light-pisces.bin': '/static/media/light-pisces.0a1b2c3d.bin', 'static/media/atlas_pisces.webp': '/static/media/atlas_pisces.abcdef01.webp', 'static/media/galaxy-pisces.webp': '/static/media/galaxy-pisces.01234567.webp',
      'static/media/pisces.webp': '/static/media/pisces.98765432.webp', 'movo-owner.js': '/static/js/movo-owner.fixture.chunk.js' },
  }));
  for (const name of Object.keys(publicFiles)) fs.writeFileSync(appFile(name), name);
  fs.writeFileSync(appFile('/wallpapers/excluded.html'), 'not artwork');

  const build = () => {
    execFileSync(process.execPath, [path.join(root, 'scripts/build-offline-worker.cjs')]);
    return fs.readFileSync(appFile('sw.js'), 'utf8');
  };
  const worker = build();
  const revision = worker.match(/REVISION = "([a-f0-9]+)"/)[1];
  const listeners = {};
  const cacheContents = new Map();
  const cache = name => {
    if (!cacheContents.has(name)) cacheContents.set(name, new Map());
    return cacheContents.get(name);
  };
  const client = { id: 'app', type: 'window', frameType: 'top-level', url: origin + '/' };
  const owner = { ...client, id: 'owner', url: origin + '/owner' };
  const stub = {
    URL, Response, crypto: webcrypto,
    clients: [client, owner],
    activations: 0,
    caches: {
      keys: async () => [...cacheContents.keys()],
      delete: async name => cacheContents.delete(name),
      match: async (key, { cacheName }) => cacheContents.get(cacheName)?.get(key),
      open: async name => ({
        keys: async () => [...cache(name).keys()].map(key => ({ url: origin + key })),
        match: async key => cache(name).get(key),
        delete: async key => cache(name).delete(new URL(key.url).pathname),
        put: async (key, response) => cache(name).set(key, response),
      }),
    },
    fetch: async (request, options) => {
      const url = new URL(request.url || request);
      if (options) assert.equal(options.credentials, 'omit');
      const response = new Response(fs.readFileSync(appFile(url.pathname)), {
        headers: { 'Content-Type': publicFiles[url.pathname] || 'image/webp' },
      });
      const withUrl = value => {
        Object.defineProperty(value, 'url', { value: url.href });
        return value;
      };
      const clone = response.clone.bind(response);
      response.clone = () => withUrl(clone());
      return withUrl(response);
    },
  };
  stub.self = {
    location: { origin },
    addEventListener: (name, callback) => { listeners[name] = callback; },
    clients: { get: async id => stub.clients.find(item => item.id === id), matchAll: async () => stub.clients, claim: async () => {} },
    skipWaiting: async () => { stub.activations += 1; },
  };
  vm.runInNewContext(worker, stub);
  const dispatch = (name, options) => {
    let result;
    listeners[name]({ ...options, waitUntil: promise => { result = promise; }, respondWith: promise => { result = promise; } });
    return result;
  };
  const request = (url, overrides = {}, clientId = client.id) => dispatch('fetch', {
    clientId,
    request: { method: 'GET', mode: 'cors', url: new URL(url, origin).href, headers: new Headers(), ...overrides },
  });
  return { appFile, build, cache, client, dispatch, owner, request, revision, stub, worker };
}

test('only approved, verified public resources are stored and any packaged content change produces a new revision', async t => {
  const { appFile, build, cache, dispatch, owner, request, revision, stub, worker } = fixture(t);
  await dispatch('install');
  const shell = cache('movo-web-shell-' + revision);
  assert.ok(shell.has('/splash.js'));
  assert.ok(shell.has('/favicon.png'));
  assert.ok(shell.has('/shadow/color-mark.png'));
  assert.ok(shell.has('/movo-christmas-full.webp'));
  assert.ok(shell.has('/movo-christmas-full-tall.webp'));
  assert.ok(shell.has(fixtureName));
  assert.ok(shell.has('/fonts/nunito.css'));
  assert.ok(shell.has('/scrollbars.css'));
  assert.ok(shell.has('/fonts/nunito-latin.woff2'));
  assert.ok(!shell.has('/static/js/movo-owner.fixture.chunk.js'));
  assert.equal(build(), worker);
  for (const name of ['/index.html', '/icon-192.png', '/wallpapers/card.webp']) {
    const prior = build();
    fs.appendFileSync(appFile(name), 'updated');
    assert.notEqual(build(), prior);
  }
  const network = stub.fetch;
  stub.fetch = async () => new Response('owner network');
  assert.equal(await (await request(fixtureName, {}, owner.id)).text(), 'owner network');
  stub.fetch = network;
  for (const url of ['/api/purchases/entitlements', '/wallpapers/card.webp?token=private', '/wallpapers/excluded.html',
    '/static/js/movo-owner.fixture.chunk.js', 'https://other.test' + fixtureName]) assert.equal(request(url), undefined, url);
  for (const overrides of [{ method: 'POST' }, { headers: new Headers({ Authorization: 'Bearer fixture' }) },
    { headers: new Headers({ Range: 'bytes=0-10' }) }]) assert.equal(request(fixtureName, overrides), undefined);
});

test('cache denial and quota fail safely, and rejected installs retain the incumbent shell', async t => {
  const { cache, dispatch, request, revision, stub } = fixture(t);
  const installOpen = stub.caches.open;
  cache('movo-shell-' + 'a'.repeat(16)).set('/index.html', new Response('old'));
  stub.caches.open = async name => ({ ...await installOpen(name), put: async () => { throw Error('quota'); } });
  await assert.rejects(dispatch('install'), /could not be stored/);
  assert.deepEqual(await stub.caches.keys(), ['movo-shell-' + 'a'.repeat(16)]);
  assert.equal(await (await request('/wallpapers/card.webp')).text(), '/wallpapers/card.webp');
  stub.caches.open = async () => { throw Error('storage denied'); };
  stub.caches.match = async () => { throw Error('storage denied'); };
  assert.equal(await (await request(fixtureName)).text(), fixtureName);
  assert.equal(await (await request('/wallpapers/card.webp')).text(), '/wallpapers/card.webp');

  stub.caches.open = installOpen;
  const network = stub.fetch;
  for (const response of [
    new Response('/index.html', { headers: { 'Content-Type': 'text/html', 'Cache-Control': 'private' } }),
    new Response('wrong deployment', { headers: { 'Content-Type': 'text/html' } }),
    new Response('/index.html', { headers: { 'Content-Type': 'application/json' } }),
  ]) {
    Object.defineProperty(response, 'url', { value: origin + '/index.html' });
    stub.fetch = (input, options) => input.pathname === '/index.html' ? response : network(input, options);
    await assert.rejects(dispatch('install'), /could not be stored/);
  }
  assert.ok(!(await stub.caches.keys()).includes('movo-web-shell-' + revision));
});

test('artwork is cached only after verification and the public cache is bounded', async t => {
  const { appFile, build, revision, request, cache, stub } = fixture(t);
  assert.equal(await (await request('/wallpapers/card.webp')).text(), '/wallpapers/card.webp');
  const artCache = 'movo-web-art-' + revision;
  assert.ok(cache(artCache).has('/wallpapers/card.webp'));
  const network = stub.fetch;
  stub.fetch = async () => new Response('private response', { headers: { 'Content-Type': 'text/html' } });
  assert.equal(await (await request('/ocr/lang/eng.traineddata.gz')).text(), 'private response');
  assert.ok(!cache(artCache).has('/ocr/lang/eng.traineddata.gz'));
  stub.fetch = network;
  for (let i = 0; i < 42; i++) fs.writeFileSync(appFile('/wallpapers/' + i + '.webp'), '/wallpapers/' + i + '.webp');
  const next = build();
  const nextCache = 'movo-web-art-' + next.match(/REVISION = "([a-f0-9]+)"/)[1];
  vm.runInNewContext(next, { ...stub });
  await Promise.all(Array.from({ length: 42 }, (_, i) => request('/wallpapers/' + i + '.webp')));
  assert.equal(cache(nextCache).size, 40);
});

test('shell outage fallback returns only public navigation and never substitutes 401/403', async t => {
  const { revision, request, dispatch, stub } = fixture(t);
  await dispatch('install');
  const navigate = (url = '/') => request(url, { mode: 'navigate' });
  for (const status of [402, 429, 500, 502, 503, 504]) {
    stub.fetch = async () => new Response('host unavailable', { status });
    assert.equal(await (await navigate()).clone().text(), '/index.html');
  }
  stub.fetch = async () => { throw Error('network unavailable'); };
  assert.equal(await (await navigate('/index.html')).clone().text(), '/index.html');
  for (const status of [200, 401, 403, 404]) {
    stub.fetch = async () => new Response('actual host response', { status });
    assert.equal((await navigate()).status, status);
  }
  for (const url of ['/api/log', '/owner', '/owner/console', '/friend', '/?code=private', 'https://other.test/']) {
    assert.equal(navigate(url), undefined);
  }
  await stub.caches.delete('movo-web-shell-' + revision);
  stub.fetch = async () => new Response('host disabled', { status: 402 });
  assert.equal((await navigate()).status, 402);
  stub.caches.match = async () => { throw Error('cache denied'); };
  assert.equal((await navigate()).status, 402);
  stub.fetch = async () => { throw Error('network unavailable'); };
  await assert.rejects(navigate(), /network unavailable/);
});

test('activation accepts the exact waiting revision from one customer tab and cleans only recognized old caches', async t => {
  const { cache, client, dispatch, owner, revision, stub } = fixture(t);
  const ask = async (source, data) => {
    let response;
    await dispatch('message', { source, data, ports: [{ postMessage: value => { response = value; } }] });
    return response;
  };
  const activate = { type: 'movo-web-activate', revision };
  assert.equal(await ask(client, { type: 'movo-web-revision' }), revision);
  assert.equal(await ask(owner, activate), undefined);
  assert.equal(await ask(client, { ...activate, revision: 'a'.repeat(24) }), undefined);
  stub.clients.push({ ...client, id: 'other', url: origin + '/?code=fictional' });
  assert.equal(await ask(client, activate), 'other-tabs');
  assert.equal(stub.activations, 0);
  stub.clients.pop();
  assert.equal(await ask(client, activate), 'accepted');
  assert.equal(stub.activations, 1);
  for (const name of ['movo-shell-' + 'a'.repeat(16), 'movo-web-shell-' + 'b'.repeat(24),
    'movo-web-art-' + 'c'.repeat(24), 'movo-web-art-' + revision, 'movo-web-shell-' + revision,
    'other-app', 'movo-shell-device-backup']) cache(name);
  await dispatch('activate');
  assert.deepEqual((await stub.caches.keys()).sort(), [
    'movo-shell-device-backup', 'movo-web-art-' + revision, 'movo-web-shell-' + revision, 'other-app',
  ].sort());
});

test('the welcome still works offline without requiring a video download at install', async t => {
  const { cache, dispatch, revision } = fixture(t);
  await dispatch('install');
  const shell = cache('movo-web-shell-' + revision);
  assert.ok(shell.has('/movo-welcome-v1.webp'));
  assert.ok(!shell.has('/movo-welcome-v1.mp4'));
});

test('the light of a 3D companion is stored only once it is shown, and then works offline', async t => {
  const { cache, dispatch, request, revision, stub } = fixture(t);
  await dispatch('install');
  const name = '/static/media/light-pisces.0a1b2c3d.bin';
  assert.equal(cache('movo-web-shell-' + revision).has(name), false);
  assert.equal(await (await request(name)).text(), name);
  stub.fetch = () => { throw Error('offline'); };
  assert.equal(await (await request(name)).text(), name);
});

test('Galaxy has unique manifest names and uses the verified on-demand artwork cache, including offline reuse', async t => {
  const art = path.join(__dirname, '../src/assets/galaxy-zodiac');
  const files = fs.readdirSync(art).filter(name => name.endsWith('.webp'));
  assert.ok(files.length >= 12);
  const { cache, dispatch, request, revision, stub } = fixture(t);
  await dispatch('install');
  const name = '/static/media/galaxy-pisces.01234567.webp';
  const shell = cache('movo-web-shell-' + revision);
  assert.ok(shell.has('/static/media/pisces.98765432.webp'));
  assert.equal(shell.has(name), false);
  const atlas='/static/media/atlas_pisces.abcdef01.webp';
  assert.equal(shell.has(atlas),false);
  assert.equal(await (await request(atlas)).text(),atlas);
  assert.ok(cache('movo-web-art-' + revision).has(atlas));
  assert.ok(files.every(file => /^galaxy-[a-z-]+\.webp$/.test(file)), 'Galaxy names must not collide with Plush in the CRA manifest');
  assert.equal(request(name + '?private=1'), undefined);
  assert.equal(request(name, { headers: new Headers({ Authorization: 'Bearer fixture' }) }), undefined);
  assert.equal(await (await request(name)).text(), name);
  assert.ok(cache('movo-web-art-' + revision).has(name));
  stub.fetch = () => { throw Error('offline'); };
  assert.equal(await (await request(name)).text(), name);
});

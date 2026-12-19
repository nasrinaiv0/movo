'use strict';

// Exercise the actual locked dev toolchain. Only use a loopback fixture and synthetic data.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const net = require('node:net');
const { once } = require('node:events');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const root = path.resolve(__dirname, '../..');

test('the development server and middleware are patched, pinned and development-only', () => {
  const lock = require('../../package-lock.json').packages;
  for (const [name, version] of [['webpack-dev-server', '5.2.6'], ['webpack-dev-middleware', '7.4.6']]) {
    const packages = Object.entries(lock).filter(([key]) => key.endsWith('node_modules/' + name));
    assert.deepEqual(packages.map(([key, entry]) => [key, entry.version, entry.dev]),
      [['node_modules/' + name, version, true]]);
    assert.equal(require(name + '/package.json').version, version);
  }
});

test('the v5 config retains TLS and the dev middleware behind the built-in request checks', () => {
  const { serverOptions } = require('../start-movo.cjs');
  const tls = { key: 'fixture key', cert: 'fixture cert' };
  const input = {
    https: tls, allowedHosts: 'all', headers: {'Access-Control-Allow-Origin':'*'},
    client: { webSocketURL: { pathname: '/ws' } }, static: { directory: '/dev/null' },
    devMiddleware: { publicPath: '/' }, historyApiFallback: { index: '/' }, compress: true,
    proxy: [{ context: ['/development'], target: 'http://127.0.0.1' }],
    onBeforeSetupMiddleware() {}, onAfterSetupMiddleware() {},
  };
  const options = serverOptions(input, { port: 3035, host: '127.0.0.1' });
  assert.deepEqual(options.server, { type: 'https', options: tls });
  assert.equal(serverOptions({ ...input, https: true }, {}).server, 'https');
  assert.equal(serverOptions({ ...input, https: false }, {}).server, 'http');
  for (const name of ['client','devMiddleware','static','compress','proxy','historyApiFallback']) {
    assert.deepEqual(options[name], input[name]);
  }
  assert.equal(options.allowedHosts, 'auto');
  for (const name of ['headers','https','onBeforeSetupMiddleware','onAfterSetupMiddleware']) {
    assert.ok(!Object.hasOwn(options, name), name);
  }
  const checks = ['host-header-check','cross-origin-header-check'].map(name => ({ name }));
  const ordered = options.setupMiddlewares([...checks, { name: 'webpack-dev-middleware' }, { name: 'connect-history-api-fallback' }], {});
  assert.deepEqual(ordered.slice(0,2), checks);
  assert.deepEqual(ordered.slice(2).map(m => m.name), [
    'movo-source-and-proxy', 'webpack-dev-middleware', 'movo-redirect-and-worker', 'connect-history-api-fallback',
  ]);
  assert.throws(() => options.setupMiddlewares([], {}), /request checks/);
});

async function loopbackPort() {
  const s = net.createServer();
  s.listen(0, '127.0.0.1');
  await once(s, 'listening');
  const { port } = s.address();
  await new Promise(resolve => s.close(resolve));
  return port;
}

test('MOVO serves a compiled app, a deep link, the HMR socket and closes cleanly', { timeout: 180000 }, async t => {
  const port = await loopbackPort();
  const url = 'http://127.0.0.1:' + port;
  const entry = path.join(root,'scripts/start-movo.cjs');
  assert.ok(fs.existsSync(entry));
  const proc = spawn(process.execPath, [entry], {
    cwd: root, stdio: ['ignore','pipe','pipe'],
    env: { PATH: process.env.PATH, HOME:process.env.HOME, TMPDIR:process.env.TMPDIR,
      CI: 'true', BROWSER: 'none', PORT: String(port), HTTPS: 'false', HOST: '127.0.0.1' },
  });
  const ended = once(proc, 'exit');
  t.after(() => { if (proc.exitCode === null && !proc.signalCode) proc.kill('SIGKILL'); });
  let log = '';
  const capture = chunk => { log = (log + chunk).slice(-3000); };
  proc.stdout.on('data', capture);
  proc.stderr.on('data', capture);
  const signal = AbortSignal.any([t.signal, AbortSignal.timeout(150000)]);
  let home;
  while (!home) {
    signal.throwIfAborted();
    assert.equal(proc.exitCode, null, log);
    try { home = await fetch(url, {signal}); }
    catch (e) {
      // The development server briefly binds and releases the port during
      // startup. Retry connection resets only before the first HTTP response.
      if (!['ECONNREFUSED','ECONNRESET'].includes(e.cause?.code)) throw e;
      await delay(120, undefined, {signal});
    }
  }
  assert.equal(home.status, 200, log);
  assert.equal(home.headers.has('access-control-allow-origin'), false);
  const html = await home.text();
  assert.match(html, /<div id="root"/);
  assert.match(html, /static\/js\/bundle\.js/);
  const deep = await fetch(url + '/owner', {signal});
  assert.equal(deep.status,200);
  assert.equal(await deep.text(), html);
  const bundle = await fetch(url + '/static/js/bundle.js', {signal});
  assert.equal(bundle.status,200);
  assert.match(bundle.headers.get('content-type'), /javascript/);
  assert.ok((await bundle.arrayBuffer()).byteLength > 100000, log);
  const sw = await fetch(url + '/service-worker.js', {signal});
  assert.match(sw.headers.get('content-type'), /javascript/);
  assert.match(await sw.text(), /windowClient.navigate/);
  const socket = new (require('ws'))('ws://127.0.0.1:' + port + '/ws', {origin: url});
  t.after(() => socket.terminate());
  const hot = new Promise((resolve,reject) => {
    let enabled = false;
    socket.on('error', reject);
    socket.on('message', data => {
      const msg = JSON.parse(data);
      if (msg.type === 'hot') enabled = true;
      if (msg.type === 'errors') reject(Error('Webpack compilation failed. ' + log));
      if (msg.type === 'ok' || msg.type === 'warnings') resolve(enabled);
    });
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
  assert.equal(await hot, true, 'the socket negotiates Hot Module Replacement');
  const closed = once(socket, 'close', { signal });
  socket.close();
  await closed;
  proc.kill('SIGTERM');
  assert.deepEqual(await ended, [0,null], log);
});

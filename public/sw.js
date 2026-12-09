/* The production build supplies the revision and exact public resource lists. */
if (typeof REVISION !== 'undefined') {
  const shellCache = 'movo-web-shell-' + REVISION;
  const artworkCache = 'movo-web-art-' + REVISION;
  const shell = new Map(SHELL.map(asset => [asset[0], asset]));
  const artwork = new Map(ARTWORK.map(asset => [asset[0], asset]));
  const ownedCache = /^(?:movo-shell-[a-f0-9]{16}|movo-web-(?:shell|art)-[a-f0-9]{24})$/;
  const artworkLimit = 24 * 1024 * 1024;
  const artworkCount = 40;
  let artworkWrite = Promise.resolve();

  function customerWindow(client) {
    if (client?.type !== 'window' || client.frameType === 'nested') return false;
    const url = new URL(client.url);
    return url.origin === self.location.origin && ['/', '/index.html'].includes(url.pathname);
  }

  async function verified(response, asset) {
    const [name, type, size, digest] = asset;
    const mime = response.headers.get('content-type')?.split(';', 1)[0].toLowerCase();
    if (response.status !== 200 || response.redirected || response.url !== new URL(name, self.location.origin).href ||
        /(?:^|,)\s*(?:private|no-store)\b/i.test(response.headers.get('cache-control') || '') ||
        !mime?.includes(type) && !(type === 'gzip' && mime === 'application/octet-stream') ||
        Number(response.headers.get('content-length')) > size) return false;
    const bytes = await response.clone().arrayBuffer();
    if (bytes.byteLength !== size) return false;
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('') === digest;
  }

  function publicFetch(name, fresh = false) {
    return fetch(new URL(name, self.location.origin), {
      credentials: 'omit', redirect: 'error', cache: fresh ? 'reload' : 'default',
    });
  }

  async function installShell() {
    try {
      const cache = await caches.open(shellCache);
      for (let i = 0; i < SHELL.length; i += 12) {
        // Settle the whole batch before removing a partial cache on failure.
        const batch = await Promise.allSettled(SHELL.slice(i, i + 12).map(async asset => {
          const response = await publicFetch(asset[0], true);
          if (!await verified(response, asset)) throw new Error('Public offline resource failed verification.');
          await cache.put(asset[0], response);
        }));
        if (batch.some(result => result.status === 'rejected')) throw new Error('Public offline shell could not be stored.');
      }
    } catch (error) {
      await caches.delete(shellCache).catch(() => {});
      throw error;
    }
  }

  self.addEventListener('install', event => event.waitUntil(installShell()));
  self.addEventListener('activate', event => event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.allSettled(keys.filter(key => ownedCache.test(key) && key !== shellCache && key !== artworkCache)
        .map(key => caches.delete(key)));
    } catch { /* Cache Storage can be unavailable independently of the document. */ }
    await self.clients.claim();
  })()));

  self.addEventListener('message', event => {
    const { data, source } = event;
    const port = event.ports[0];
    if (!port || !customerWindow(source)) return;
    if (data?.type === 'movo-web-revision') {
      port.postMessage(REVISION);
      return;
    }
    if (data?.type !== 'movo-web-activate' || data.revision !== REVISION) return;
    event.waitUntil((async () => {
      try {
        const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        if (windows.some(client => customerWindow(client) && client.id !== source.id)) {
          port.postMessage('other-tabs');
          return;
        }
        if (!windows.some(client => customerWindow(client) && client.id === source.id)) {
          port.postMessage('retry');
          return;
        }
        await self.skipWaiting();
        port.postMessage('accepted');
      } catch {
        port.postMessage('retry');
      }
    })());
  });

  async function match(cacheName, request) {
    try { return await caches.match(request, { cacheName }); } catch { return undefined; }
  }

  async function navigate(request) {
    let response, failure;
    try {
      response = await fetch(request);
      if (response.status !== 402 && response.status !== 429 && response.status < 500) return response;
    } catch (error) { failure = error; }
    const saved = await match(shellCache, '/index.html');
    if (saved) return saved;
    if (response) return response;
    throw failure;
  }

  async function storeArtwork(asset, response) {
    if (asset[2] > artworkLimit || !await verified(response, asset)) return;
    // Serialize mutations so concurrent downloads share the same entry and byte limits.
    const write = artworkWrite.then(async () => {
      const cache = await caches.open(artworkCache);
      const keys = await cache.keys();
      if (keys.some(key => new URL(key.url).pathname === asset[0])) return;
      let bytes = keys.reduce((sum, key) => sum + (artwork.get(new URL(key.url).pathname)?.[2] || 0), 0);
      while (keys.length >= artworkCount || bytes + asset[2] > artworkLimit) {
        const oldest = keys.shift();
        await cache.delete(oldest);
        bytes -= artwork.get(new URL(oldest.url).pathname)?.[2] || 0;
      }
      await cache.put(asset[0], response);
    });
    artworkWrite = write.catch(() => {});
    await artworkWrite;
  }

  async function fromPublicCache(event, name) {
    const client = event.clientId ? await self.clients.get(event.clientId).catch(() => null) : null;
    if (!client || (client.type === 'window' && !customerWindow(client))) return fetch(event.request);
    if (shell.has(name)) return await match(shellCache, name) || fetch(event.request);
    const cached = await match(artworkCache, name);
    if (cached) return cached;
    const response = await publicFetch(name).catch(() => fetch(event.request));
    await storeArtwork(artwork.get(name), response.clone()).catch(() => {});
    return response;
  }

  self.addEventListener('fetch', event => {
    const request = event.request;
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== self.location.origin || url.search || url.hash ||
        request.headers.has('authorization') || request.headers.has('range')) return;
    if (request.referrer?.startsWith(self.location.origin + '/owner/') ||
        request.referrer === self.location.origin + '/owner') return;
    if (request.mode === 'navigate') {
      if (['/', '/index.html'].includes(url.pathname)) event.respondWith(navigate(request));
    } else if (url.pathname !== '/index.html' && (shell.has(url.pathname) || artwork.has(url.pathname))) {
      event.respondWith(fromPublicCache(event, url.pathname));
    }
  });
}

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const open = list.find(client => {
      const url = new URL(client.url);
      return url.origin === self.location.origin && ['/', '/index.html'].includes(url.pathname);
    });
    return open ? open.focus() : self.clients.openWindow('/');
  }));
});

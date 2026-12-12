import { isNativeApp } from './platform';

const CURRENT_CHECK_MS = 60_000;
const REPLY_MS = 8_000;
const revisionPattern = /^[a-f0-9]{24}$/;

function ask(worker, data) {
  return new Promise(resolve => {
    const channel = new MessageChannel();
    const finish = value => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), REPLY_MS);
    channel.port1.onmessage = event => finish(event.data);
    try { worker.postMessage(data, [channel.port2]); } catch { finish(null); }
  });
}

// Each page retains its own refresh choice. A controller change alone never reloads it.
export function watchWebAppUpdates(blocked, publish) {
  if (process.env.NODE_ENV !== 'production' || isNativeApp() || !window.isSecureContext ||
      window.top !== window || !['/', '/index.html'].includes(window.location.pathname)) return undefined;
  let workers;
  try { workers = navigator.serviceWorker; } catch { return undefined; }
  if (!workers) return undefined;

  let registration;
  let installing;
  let controller = workers.controller;
  let replacement;
  let candidate;
  let selection;
  let disposed = false;
  let generation = 0;
  let lastCheck = -Infinity;

  const show = (status = 'ready') => {
    if (!disposed) publish(candidate ? { status, refresh, revision: candidate.revision } : null);
  };

  function finishRefresh(chosen) {
    if (selection !== chosen || disposed) return;
    selection = null;
    if (blocked()) show('work');
    else if (workers.controller === chosen.worker && chosen.worker.state === 'activated') window.location.reload();
    else show('retry');
  }

  async function refresh() {
    if (selection || !candidate || disposed) return;
    if (blocked()) { show('work'); return; }
    const chosen = candidate;
    if (workers.controller === chosen.worker && chosen.worker.state === 'activated') {
      window.location.reload();
      return;
    }
    if (registration.waiting !== chosen.worker) { inspect(); return; }

    selection = chosen;
    show('refreshing');
    const answer = await ask(chosen.worker, { type: 'movo-web-activate', revision: chosen.revision });
    if (selection !== chosen || disposed) return;
    if (answer === 'accepted' && workers.controller === chosen.worker && chosen.worker.state === 'activated') {
      finishRefresh(chosen);
    } else if (answer === 'accepted') {
      // The state/controller events normally complete this earlier.
      setTimeout(() => finishRefresh(chosen), REPLY_MS);
    } else {
      selection = null;
      show(answer === 'other-tabs' ? 'other-tabs' : 'retry');
    }
  }

  function inspect() {
    const scan = ++generation;
    const waiting = registration?.active ? registration.waiting : null;
    const worker = waiting || replacement;
    if (!worker) return;
    if (candidate?.worker === worker) return;
    ask(worker, { type: 'movo-web-revision' }).then(revision => {
      if (disposed || scan !== generation || !revisionPattern.test(revision || '') ||
          (registration?.waiting !== worker && workers.controller !== worker)) return;
      candidate = { worker, revision };
      show();
    });
  }

  function inspectState() {
    if (selection && workers.controller === selection.worker && selection.worker.state === 'activated') {
      finishRefresh(selection);
      return;
    }
    inspect();
  }

  function observeInstalling() {
    installing?.removeEventListener('statechange', inspectState);
    installing = registration.installing;
    installing?.addEventListener('statechange', inspectState);
    inspect();
  }

  function onController() {
    const next = workers.controller;
    if (next !== controller) {
      controller?.removeEventListener('statechange', inspectState);
      if (controller && next) replacement = next;
      controller = next;
      controller?.addEventListener('statechange', inspectState);
    }
    inspectState();
  }

  function check() {
    const now = Date.now();
    if (!registration || document.visibilityState !== 'visible' || now - lastCheck < CURRENT_CHECK_MS) return;
    lastCheck = now;
    inspect();
    registration.update().catch(() => {});
  }

  controller?.addEventListener('statechange', inspectState);
  workers.addEventListener('controllerchange', onController);
  workers.register('/sw.js', { scope: '/', updateViaCache: 'none' }).then(result => {
    if (disposed) return;
    registration = result;
    registration.addEventListener('updatefound', observeInstalling);
    observeInstalling();
    check();
  }).catch(() => {});
  document.addEventListener('visibilitychange', check);
  window.addEventListener('focus', check);
  window.addEventListener('online', check);
  const timer = setInterval(check, CURRENT_CHECK_MS);
  return () => {
    disposed = true;
    clearInterval(timer);
    registration?.removeEventListener('updatefound', observeInstalling);
    installing?.removeEventListener('statechange', inspectState);
    controller?.removeEventListener('statechange', inspectState);
    workers.removeEventListener('controllerchange', onController);
    document.removeEventListener('visibilitychange', check);
    window.removeEventListener('focus', check);
    window.removeEventListener('online', check);
  };
}

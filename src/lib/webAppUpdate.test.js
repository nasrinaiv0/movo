import { isNativeApp } from './platform';
import { watchWebAppUpdates } from './webAppUpdate';

jest.mock('./platform', () => ({ isNativeApp: jest.fn() }));

const revision = '0'.repeat(24);
function serviceWorker() {
  const worker = Object.assign(new EventTarget(), {
    state: 'installed',
    postMessage: jest.fn(({ type }, [port]) => {
      port.postMessage(type === 'movo-web-revision' ? revision : 'other-tabs');
    }),
  });
  return worker;
}
const tick = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

let registration, workers, publish, blocked, stop, originalEnvironment, originalChannel;

beforeEach(() => {
  originalEnvironment = process.env.NODE_ENV;
  originalChannel = global.MessageChannel;
  process.env.NODE_ENV = 'production';
  isNativeApp.mockReturnValue(false);
  Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });
  registration = Object.assign(new EventTarget(), { active: null, waiting: null, update: jest.fn(async () => {}) });
  workers = Object.assign(new EventTarget(), { controller: null, register: jest.fn(async () => registration) });
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: workers });
  global.MessageChannel = class {
    port1 = { close: jest.fn() };
    port2 = { postMessage: data => this.port1.onmessage?.({ data }) };
  };
  publish = jest.fn();
  blocked = jest.fn(() => false);
});

afterEach(() => {
  stop?.();
  stop = undefined;
  process.env.NODE_ENV = originalEnvironment;
  global.MessageChannel = originalChannel;
  delete window.isSecureContext;
  delete navigator.serviceWorker;
  window.history.replaceState(null, '', '/');
});

test('registration is for customer web rather than native, owner or invitation pages', async () => {
  isNativeApp.mockReturnValue(true);
  assertNoRegistration();
  isNativeApp.mockReturnValue(false);
  for (const path of ['/owner', '/owner/settings', '/friend']) {
    window.history.replaceState(null, '', path);
    assertNoRegistration();
  }
  window.history.replaceState(null, '', '/');
  stop = watchWebAppUpdates(blocked, publish);
  await tick();
  expect(workers.register).toHaveBeenCalledWith('/sw.js', { scope: '/', updateViaCache: 'none' });

  function assertNoRegistration() {
    expect(watchWebAppUpdates(blocked, publish)).toBeUndefined();
    expect(workers.register).not.toHaveBeenCalled();
  }
});

test('first install has no refresh prompt and an exact waiting revision requests activation only after consent', async () => {
  const first = serviceWorker();
  registration.waiting = first;
  stop = watchWebAppUpdates(blocked, publish);
  await tick();
  expect(first.postMessage).not.toHaveBeenCalled();
  expect(publish).not.toHaveBeenCalled();
  workers.controller = registration.active = first;
  registration.waiting = null;
  workers.dispatchEvent(new Event('controllerchange'));
  expect(publish).not.toHaveBeenCalled();

  const update = serviceWorker();
  registration.waiting = update;
  registration.dispatchEvent(new Event('updatefound'));
  await tick();
  expect(publish).toHaveBeenLastCalledWith({ status: 'ready', refresh: expect.any(Function), revision });
  const { refresh } = publish.mock.calls.at(-1)[0];
  blocked.mockReturnValue(true);
  await refresh();
  expect(publish).toHaveBeenLastCalledWith({ status: 'work', refresh, revision });
  expect(update.postMessage).toHaveBeenCalledTimes(1);
  blocked.mockReturnValue(false);
  await refresh();
  expect(update.postMessage).toHaveBeenLastCalledWith({ type: 'movo-web-activate', revision }, expect.any(Array));
  expect(publish).toHaveBeenLastCalledWith({ status: 'other-tabs', refresh, revision });
});

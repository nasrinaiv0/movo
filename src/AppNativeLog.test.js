import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { seedPreferenceFixture } from './testPreferenceFixtures';
import { getCurrentSession } from './lib/financeRepository';
import App from './App';

const launch = 'movo://log?src=siri_shortcut&amount=12.34&merchant=Simulator%20Test';
let mockOpen, mockAuth;
jest.mock('@capacitor/app', () => ({
  App: {
    addListener: async (name, handler) => {
      if (name === 'appUrlOpen') mockOpen = handler;
      return { remove() {} };
    },
    getLaunchUrl: async () => ({ url: launch }),
  },
}));
jest.mock('./lib/native', () => {
  const native = jest.requireActual('./lib/native');
  return { ...native, listenForAppUrls: callbacks => {
    // Exercise the real Capacitor URL listener without enabling unrelated native services.
    const platform = jest.spyOn(require('./lib/platform'), 'isNativeApp').mockReturnValueOnce(true);
    try { return native.listenForAppUrls(callbacks); } finally { platform.mockRestore(); }
  } };
});
jest.mock('./lib/supabaseClient', () => ({
  supabaseConfigured: true,
  supabase: { auth: { onAuthStateChange: handler => {
    mockAuth = handler;
    return { data: { subscription: { unsubscribe() {} } } };
  } } },
}));
jest.mock('./lib/financeRepository', () => ({
  ...jest.requireActual('./lib/financeRepository'), getCurrentSession: jest.fn(),
}));

global.IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = jest.fn();
let container, root, restore;
const offer = () => container.querySelector('.plan-offer-sheet h2');
beforeEach(async () => {
  window.localStorage.clear();
  seedPreferenceFixture(null, JSON.stringify({
    onboarded: true, tutorialSeen: true, planWelcomeSeen: true, logsSeenAt: new Date().toISOString(),
  }));
  getCurrentSession.mockReturnValue(new Promise(resolve => { restore = resolve; }));
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(<App />); });
});
afterEach(async () => {
  await act(async () => { restore(null); root.unmount(); });
  container.remove();
  window.localStorage.clear();
  window.history.replaceState({}, '', '/');
});

test('cold and warm guest payment links use the Platinum gate without navigating the WebView', async () => {
  expect(window.location.hash).toBe('');
  expect(offer()).toBeNull();
  await act(async () => { restore(null); });
  expect(offer()?.textContent).toContain('Unlock with Platinum');
  expect(container.querySelector('[aria-label="Log this payment?"]')).toBeNull();
  expect(container.textContent).not.toContain('Simulator Test');
  await act(async () => { container.querySelector('[aria-label="Close MOVO plans"]').click(); });
  await act(async () => { root.render(<App />); });
  expect(offer()).toBeNull();
  const before = window.history.length;
  await act(async () => { mockOpen({ url: 'movo://log?amount=34&k=fake' }); });
  expect(offer()?.textContent).toContain('Unlock with Platinum');
  expect(window.history.length).toBe(before);
  expect(window.location.hash).toBe('');
});

test('sign-out during restore discards the native payment before the next session', async () => {
  await act(async () => { mockAuth('SIGNED_OUT', null); restore(null); });
  expect(offer()).toBeNull();
  expect(container.querySelector('[aria-label="Log this payment?"]')).toBeNull();
  expect(window.location.hash).toBe('');
});

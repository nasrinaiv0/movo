import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { BellActivity, RootHeader } from './ui';
import { readChrome } from '../lib/nativeChrome';

global.IS_REACT_ACT_ENVIRONMENT = true;

test('bell rings once per new arrival, including a second unseen alert, and stays quiet on navigation', () => {
  const host = document.createElement('main');
  host.className = 'screen';
  document.body.append(host);
  const root = createRoot(host);
  const render = (ids, view = 'Menu', owner = 'a') => {
    const activity = { owner, ids: new Set(ids), fresh: ids.map(id => ({ id })) };
    act(() => root.render(<BellActivity.Provider value={activity}>
      <RootHeader key={view} title={view} unread={!!ids.length} onBell={() => {}} />
    </BellActivity.Provider>));
    return host.querySelector('.notification-bell').dataset.bellPulse;
  };
  try {
    expect(render(['old'])).toBeUndefined();
    expect(render(['one', 'old'])).toBe('1');
    expect(render(['one', 'old'])).toBe('1');
    expect(render(['two', 'one', 'old'])).toBe('2');
    expect(readChrome(document).top.actions.find(a => a.dot).pulse).toBe('2');
    expect(render(['two', 'one'])).toBe('2');
    expect(render(['two', 'one'], 'Wallet')).toBeUndefined();
    expect(render(['new owner'], 'Wallet', 'b')).toBeUndefined();
    expect(render([], 'Wallet', 'b')).toBeUndefined();
    expect(host.querySelector('.red-dot')).toBeNull();
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

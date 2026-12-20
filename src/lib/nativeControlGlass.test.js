import { startControlGlass } from './nativeControlGlass';

let app, bridge, stop;
const flush = async (ms = 28) => {
  await Promise.resolve();
  jest.advanceTimersByTime(ms);
  for (let n = 0; n < 6; n++) await Promise.resolve();
};
const messages = () => bridge.setControlGlass.mock.calls.map(([value]) => value);
const last = () => messages().at(-1);
beforeEach(() => {
  jest.useFakeTimers('modern');
  document.documentElement.classList.add('ios-control-glass');
  document.body.innerHTML = `<div class="movo-app glass-on theme-dark">
    <div class="wallet-chip-bar"><div class="chip-row"><button data-chip aria-pressed="true">All</button></div></div>
    <button>Private account name</button><input placeholder="Private hint" value="123456" />
    <input type="password" value="Private password" /><textarea>Private note</textarea>
    <select><option>Private choice</option></select><span class="skeleton-line"></span>
    <button class="toggle" role="switch"><span class="toggle-track"></span></button>
    <div hidden><button>Off</button></div><button disabled>Disabled</button>
    <input type="checkbox" /><nav class="bottom-nav"><button>Dock</button></nav></div>`;
  app = document.querySelector('.movo-app');
  Array.from(app.querySelectorAll('*')).forEach((node,i) => {
    node.getBoundingClientRect = () => ({ left: 8, top: i*24, width: 82, height: 22 });
  });
  bridge = { setControlGlass: jest.fn(async () => ({ shown: true })) };
});

afterEach(() => {
  stop?.();
  document.body.innerHTML = '';
  document.documentElement.className = '';
  jest.useRealTimers();
});

test('mirrors only geometry and static Wallet labels, with a single accessible web action', async () => {
  stop = startControlGlass(bridge);
  await flush();
  expect(last().dark).toBe(true);
  expect(last().controls.map(c => c.kind)).toEqual(['filter','button','field','field','field','field','placeholder','switch']);
  expect(last().controls[0]).toMatchObject({ title:'All', selected:true, x:8, width:82 });
  expect(JSON.stringify(messages())).not.toMatch(/Private|123456|Disabled|Dock|Off/);
  const wallet = app.querySelector('button[data-chip]');
  expect(wallet.hasAttribute('data-native-filter')).toBe(true);
  expect(wallet.textContent).toBe('All');
  expect(wallet.hasAttribute('aria-hidden')).toBe(false);
  wallet.setAttribute('aria-pressed','false');
  await flush();
  expect(last().controls[0].selected).toBe(false);
  wallet.dispatchEvent(new Event('pointerdown', { bubbles:true }));
  await flush();
  expect(last().controls[0].pressed).toBe(true);
  document.dispatchEvent(new Event('pointercancel'));
  await flush();
  expect(last().controls[0].pressed).toBe(false);
});

test('scroll restores web content immediately and accessibility and app settings take precedence', async () => {
  stop = startControlGlass(bridge);
  await flush();
  const wallet = app.querySelector('button[data-chip]');
  app.dispatchEvent(new Event('scroll'));
  expect(wallet.hasAttribute('data-native-filter')).toBe(false);
  await flush();
  expect(last().controls).toEqual([]);
  await flush(155);
  expect(wallet.hasAttribute('data-native-filter')).toBe(true);
  document.documentElement.classList.add('ios-reduce-transparency');
  await flush();
  expect(last().controls).toEqual([]);
  expect(wallet.hasAttribute('data-native-filter')).toBe(false);
  document.documentElement.classList.remove('ios-reduce-transparency');
  await flush();
  expect(wallet.hasAttribute('data-native-filter')).toBe(true);
  app.classList.remove('glass-on');
  await flush();
  expect(last().controls).toEqual([]);
  expect(wallet.hasAttribute('data-native-filter')).toBe(false);
});

test('only the visible foreground is drawn, never covered, clipped or inert controls', async () => {
  const modal = document.createElement('div');
  modal.className = 'sheet-backdrop';
  modal.innerHTML = '<section class="sheet"><button>Done</button><button>Clipped</button><button inert>Inactive</button></section>';
  app.appendChild(modal);
  for (const [i,button] of Array.from(modal.querySelectorAll('button')).entries()) {
    button.getBoundingClientRect = () => ({ left:8, top:i===1 ? -99 : 100, width:152, height:44 });
  }
  stop = startControlGlass(bridge);
  await flush();
  expect(last().controls).toHaveLength(1);
  expect(last().controls[0].width).toBe(152);
});

test('a declined, failed or stale acknowledgement cannot hide the Wallet labels', async () => {
  let resolve;
  bridge.setControlGlass.mockResolvedValueOnce({ shown:false }).mockRejectedValueOnce(new Error('older binary'))
    .mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  const wallet = app.querySelector('button[data-chip]');
  stop = startControlGlass(bridge);
  await flush();
  expect(wallet.hasAttribute('data-native-filter')).toBe(false);
  wallet.setAttribute('aria-pressed','false');
  await flush();
  expect(wallet.hasAttribute('data-native-filter')).toBe(false);
  wallet.setAttribute('aria-pressed','true');
  await flush();
  stop();
  resolve({ shown:true });
  await flush();
  expect(last().controls).toEqual([]);
  expect(wallet.hasAttribute('data-native-filter')).toBe(false);
});

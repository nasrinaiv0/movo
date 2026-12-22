import { startControlGlass } from './nativeControlGlass';
import { iconPng } from './nativeIcon';
import { CHAT_SHORTCUT_LABELS, MOVO_FINANCIAL_SUGGESTIONS } from './movoPrompts';

jest.mock('./nativeIcon', () => ({ iconPng: jest.fn() }));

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
  iconPng.mockResolvedValue('icon');
  document.documentElement.classList.add('ios-control-glass');
  document.body.innerHTML = `<div class="movo-app glass-on theme-dark">
    <div class="wallet-chip-bar"><div class="chip-row"><button data-chip aria-pressed="true">All</button></div></div>
    <button class="link-button strong">All themes <svg></svg></button>
    <button>Sign up</button><button>Sign in</button><div role="button">See all</div>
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

test('header icons never acquire glass during startup, native handoff or web fallback', async () => {
  const header = document.createElement('header');
  header.className = 'screen-header';
  header.innerHTML = '<button class="back-button">Back</button><div class="header-actions">' +
    '<button class="round-button">Sort and view options</button>' +
    '<button class="round-button">Notifications<i class="red-dot"></i></button>' +
    '<button class="round-button header-add-action">New account</button></div>';
  app.prepend(header);
  for (const [index, b] of [...header.querySelectorAll('button')].entries()) {
    b.getBoundingClientRect = () => ({ left: 500 + index * 44, top: 5, width: 44, height: 44 });
  }
  stop = startControlGlass(bridge);
  for (const native of [false, true, false]) {
    document.documentElement.classList.toggle('native-chrome', native);
    header.querySelector('.round-button').dispatchEvent(new Event('pointerdown', { bubbles:true }));
    await flush();
    expect(last().controls.some(c => c.x >= 500)).toBe(false);
    expect(last().controls[0].kind).toBe('filter');
  }
});

test('Wallet glass leaves links, form controls, switches and labels alone', async () => {
  stop = startControlGlass(bridge);
  await flush();
  expect(last().dark).toBe(true);
  expect(last().controls.map(c => c.kind)).toEqual(['filter']);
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

test('ordinary screens never request material for link buttons or lookalike labels', async () => {
  app.querySelector('.wallet-chip-bar').remove();
  stop = startControlGlass(bridge);
  await flush();
  app.querySelector('.link-button').dispatchEvent(new Event('pointerdown', { bubbles:true }));
  await flush();
  expect(bridge.setControlGlass).not.toHaveBeenCalled();
});

function showActions(html) {
  app.innerHTML = html;
  app.style.cssText = '--accent: #086b3a; --on-accent: #ffffff';
  Array.from(app.querySelectorAll('button')).forEach((node, i) => {
    node.getBoundingClientRect = () => ({ left: 12, top: i * 54, width: 296, height: 48 });
  });
}

test('Welcome mirrors just the two account choices with their icons and accessible web targets', async () => {
  showActions(`<div class="movo-intro" role="dialog" aria-modal="true"><div class="intro-options">
    <button class="intro-signup"><svg></svg><span>Sign up</span></button>
    <button class="intro-signin"><svg></svg><span>Sign in</span></button>
    <button class="intro-device">Continue with this device only</button>
    </div><button class="link-button">Privacy Policy</button></div>`);
  stop = startControlGlass(bridge);
  await flush();
  expect(last().controls).toMatchObject([
    { kind:'signup', title:'Sign up', icon:'icon' },
    { kind:'signin', title:'Sign in', icon:'icon' },
  ]);
  expect(app.querySelectorAll('[data-native-action]')).toHaveLength(2);
  expect(app.querySelector('.intro-signin').textContent).toBe('Sign in');
  expect(app.querySelector('.intro-signin').hasAttribute('aria-hidden')).toBe(false);
  document.documentElement.classList.add('ios-reduce-transparency');
  await flush();
  expect(app.querySelector('[data-native-action]')).toBeNull();
  expect(last().controls).toEqual([]);
});

test('auth mirrors fixed provider and email actions only, never credentials, OTP or busy state', async () => {
  showActions(`<section class="auth-card">
    <button class="auth-back">Back</button>
    <div class="auth-providers">
      <button class="auth-provider auth-apple">Continue with <svg></svg></button>
      <button class="auth-provider auth-google">Continue with <svg></svg></button>
    </div>
    <form class="auth-form"><input type="email" value="private@example.test" />
      <button class="auth-submit">Email me a code</button>
    </form>
    <button class="auth-local">Continue locally</button>
  </section>`);
  stop = startControlGlass(bridge);
  await flush();
  expect(last().controls).toMatchObject([
    { kind:'apple', title:'Continue with {brand}', icon:'icon' },
    { kind:'google', title:'Continue with {brand}', icon:'icon' },
    { kind:'email', title:'Email me a code', fill:'#086b3a', ink:'#ffffff' },
  ]);
  expect(iconPng).toHaveBeenCalledWith(app.querySelector('.auth-google svg'), true);
  app.querySelector('.auth-apple').disabled = true;
  app.querySelector('.auth-google').textContent = 'Please wait…';
  app.querySelector('form').classList.add('auth-code-form');
  app.querySelector('.auth-submit').textContent = '654321';
  await flush();
  expect(last().controls).toEqual([]);
  expect(app.querySelector('[data-native-action]')).toBeNull();
  expect(JSON.stringify(messages())).not.toMatch(/private|example|654321|Please wait|Continue locally/);
});

test('moving buttons stay in WebKit until their screen and group have settled', async () => {
  showActions('<div class="movo-intro"><div class="intro-options"><button class="intro-signin"><svg></svg>Sign in</button></div></div>');
  const group = app.querySelector('.intro-options');
  group.getAnimations = () => [{ playState:'running' }];
  stop = startControlGlass(bridge);
  await flush();
  expect(bridge.setControlGlass).not.toHaveBeenCalled();
  group.getAnimations = () => [];
  group.dispatchEvent(new Event('animationend', { bubbles:true }));
  await flush();
  expect(last().controls[0].kind).toBe('signin');
  expect(app.querySelector('[data-native-action]')).not.toBeNull();
});

test('missing artwork leaves the original button visible', async () => {
  showActions('<div class="movo-intro"><div class="intro-options"><button class="intro-signin"><svg></svg>Sign in</button></div></div>');
  iconPng.mockResolvedValueOnce(undefined);
  stop = startControlGlass(bridge);
  await flush();
  expect(app.querySelector('[data-native-action]')).toBeNull();
  expect(messages().flatMap(m => m.controls)).toEqual([]);
});

test('leaving Welcome during rasterization keeps stale artwork off the next screen', async () => {
  showActions('<div class="movo-intro"><div class="intro-options"><button class="intro-signin"><svg></svg>Sign in</button></div></div>');
  let resolve;
  iconPng.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  stop = startControlGlass(bridge);
  await flush();
  expect(app.querySelector('[data-native-action]')).toBeNull();
  app.replaceChildren();
  await flush();
  resolve('late');
  await flush();
  expect(messages().flatMap(m => m.controls)).toEqual([]);
});

test('sheets and confirmations restore web filters without decorating any foreground controls', async () => {
  stop = startControlGlass(bridge);
  await flush();
  const wallet = app.querySelector('[data-chip]');
  expect(wallet.hasAttribute('data-native-filter')).toBe(true);
  const modal = document.createElement('div');
  modal.className = 'sheet-backdrop';
  modal.innerHTML = '<section class="sheet"><button>Done</button><button class="link-button">All themes</button></section>';
  app.appendChild(modal);
  for (const button of modal.querySelectorAll('button')) {
    button.getBoundingClientRect = () => ({ left:8, top:100, width:152, height:44 });
  }
  await flush();
  expect(wallet.hasAttribute('data-native-filter')).toBe(false);
  expect(last().controls).toEqual([]);
  modal.className = 'confirm-layer';
  await flush();
  expect(last().controls).toEqual([]);
  modal.remove();
  await flush();
  expect(wallet.hasAttribute('data-native-filter')).toBe(true);
});

test('clipped, hidden, inert or non-label chips stay in WebKit', async () => {
  const row = app.querySelector('.chip-row');
  row.insertAdjacentHTML('beforeend', '<button data-chip>Clipped</button><button data-chip hidden>Hidden</button>' +
    '<button data-chip inert>Inactive</button><button data-chip><svg></svg>Custom</button>');
  for (const button of row.querySelectorAll('button:not([aria-pressed])')) {
    button.getBoundingClientRect = () => ({ left:8, top:button.textContent === 'Clipped' ? -99 : 100, width:152, height:44 });
  }
  stop = startControlGlass(bridge);
  await flush();
  expect(last().controls.map(c => c.title)).toEqual(['All']);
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

describe('NasrinAI', () => {
  const boxes = { suggestion: 300, shortcut: 80, circle: 34 };
  function showChat({ draft = '', extra = '' } = {}) {
    const rows = MOVO_FINANCIAL_SUGGESTIONS.map(({ label }) => `<button data-k="suggestion"><span>${label}</span><svg></svg></button>`).join('');
    const chips = ['Expense', 'Income', 'Transfer', 'Scan receipt'].map(label => `<button data-k="shortcut"><svg></svg>${label}</button>`).join('');
    app.innerHTML = `<section class="movo-ai-chat"><div class="movo-ai-welcome"><div class="movo-ai-suggestions">${rows}</div></div>
      <article class="movo-ai-message"><p>Private balance 98,765</p><button class="link-button">Private reply</button></article>
      <form class="movo-ai-composer"><div class="movo-ai-shortcuts">${chips}${extra}</div><textarea>${draft}</textarea>
      <div class="movo-ai-composer-bar"><button data-k="circle" class="movo-ai-circle movo-ai-attach"><svg></svg></button>
      <button data-k="circle" class="movo-ai-circle" aria-pressed="false"><svg></svg></button>
      <button data-k="circle" class="movo-ai-circle movo-ai-send" ${draft ? '' : 'disabled'}><svg></svg></button></div></form></section>`;
    app.style.cssText = '--accent: #086b3a; --on-accent: #ffffff; --accent-ink: #0a7a44';
    app.querySelector('.movo-ai-shortcuts').getBoundingClientRect = () => ({ left: 10, right: 370, top: 500, width: 360, height: 36 });
    const seen = {};
    for (const node of app.querySelectorAll('button[data-k]')) {
      const kind = node.dataset.k, i = seen[kind] = (seen[kind] ?? -1) + 1, width = boxes[kind];
      const left = kind === 'suggestion' ? 20 : 10 + i * (width + 6), top = kind === 'suggestion' ? 100 + i * 60 : kind === 'shortcut' ? 500 : 600;
      node.getBoundingClientRect = () => ({ left, top, right: left + width, width, height: kind === 'suggestion' ? 50 : 34 });
    }
  }

  test('its fixed buttons become native; the draft, replies and a half-faded shortcut never do', async () => {
    showChat({ draft: 'Private draft 4321' });
    stop = startControlGlass(bridge);
    await flush();
    expect(last().controls.map(c => c.kind)).toEqual(['suggestion', 'suggestion', 'suggestion', 'suggestion', 'shortcut', 'shortcut', 'shortcut', 'circle', 'circle', 'send']);
    expect(last().controls.map(c => c.title)).toEqual(expect.arrayContaining(['Briefing', 'Expense', 'Income', 'Transfer']));
    expect(last().controls.at(-1)).toMatchObject({ fill: '#086b3a', ink: '#ffffff', enabled: true });
    expect(JSON.stringify(messages())).not.toMatch(/Private|4321|98,765|Scan receipt/);
    expect(app.querySelector('.movo-ai-send').hasAttribute('data-native-action')).toBe(true);
    app.dispatchEvent(new Event('scroll'));
    expect(app.querySelector('[data-native-action]')).toBeNull();
  });

  test('an empty message shows Send as unavailable and a listening microphone as active', async () => {
    showChat();
    stop = startControlGlass(bridge);
    await flush();
    expect(last().controls.at(-1)).toMatchObject({ kind: 'send', enabled: false });
    app.querySelector('.movo-ai-circle[aria-pressed]').setAttribute('aria-pressed', 'true');
    await flush();
    expect(last().controls.at(-2)).toMatchObject({ kind: 'circle', selected: true, glyph: '#0a7a44' });
  });

  test('unknown shortcut text, a spinner and a wrapped suggestion stay on the web page', async () => {
    showChat();
    app.querySelector('.movo-ai-shortcuts button').lastChild.textContent = 'Private account';
    app.querySelector('.movo-ai-attach').innerHTML = '<span class="spinner"></span>';
    app.querySelector('.movo-ai-suggestions span').getBoundingClientRect = () => ({ height: 60 });
    stop = startControlGlass(bridge);
    await flush();
    expect(last().controls.map(c => c.kind)).toEqual(['shortcut', 'shortcut', 'circle', 'send']);
    expect(JSON.stringify(messages())).not.toMatch(/Private/);
  });

  test('the shortcuts follow the message box as it grows, with no other change to the page', async () => {
    const watched = new Map();
    window.ResizeObserver = class {
      constructor(callback) { this.callback = callback; }
      observe(node) { watched.set(node, this.callback); }
      unobserve(node) { watched.delete(node); }
      disconnect() { watched.clear(); }
    };
    try {
      showChat({ draft: 'Private draft' });
      stop = startControlGlass(bridge);
      await flush();
      const composer = app.querySelector('.movo-ai-composer');
      const chip = app.querySelector('.movo-ai-shortcuts button');
      expect(last().controls.find(c => c.title === 'Expense').y).toBe(500);
      chip.getBoundingClientRect = () => ({ left: 10, right: 90, top: 440, width: 80, height: 34 });
      watched.get(composer)();
      await flush();
      expect(last().controls.find(c => c.title === 'Expense').y).toBe(440);
      app.innerHTML = '';
      await flush();
      expect(watched.has(composer)).toBe(false);
    } finally { delete window.ResizeObserver; }
  });

  test('Wallet filters stay native beside an open chat', async () => {
    showChat();
    app.insertAdjacentHTML('afterbegin', '<div class="wallet-chip-bar"><div class="chip-row">' + ['All', 'Cards', 'Banks', 'E-Wallets', 'Others'].map(n => `<button data-chip aria-pressed="false">${n}</button>`).join('') + '</div></div>');
    app.querySelectorAll('[data-chip]').forEach((node, i) => { node.getBoundingClientRect = () => ({ left: 8 + i * 60, top: 40, width: 56, height: 34 }); });
    stop = startControlGlass(bridge);
    await flush();
    expect(last().controls.filter(c => c.kind === 'filter')).toHaveLength(5);
    expect(last().controls.filter(c => c.kind === 'suggestion')).toHaveLength(4);
  });

  test('a suggestion partly under the composer is left alone', async () => {
    showChat();
    const rows = [...app.querySelectorAll('.movo-ai-suggestions button')];
    const nodes = [...app.querySelectorAll('button[data-k]')];
    document.elementFromPoint = (x, y) => (y > 300 && y < 400 ? app : nodes.find(node => {
      const box = node.getBoundingClientRect();
      return x >= box.left && x <= box.left + box.width && y >= box.top && y <= box.top + box.height;
    }));
    try {
      stop = startControlGlass(bridge);
      await flush();
      expect(rows.map(row => row.hasAttribute('data-native-action'))).toEqual([true, true, true, false]);
    } finally { delete document.elementFromPoint; }
  });

  test('the native allowlists match the app and the Swift limit', () => {
    const read = file => require('fs').readFileSync(require('path').join(__dirname, file), 'utf8');
    const block = read('../App.js').match(/const chatShortcuts = \[([\s\S]*?)\n {2}\];/)[1];
    expect([...block.matchAll(/label: '([^']+)'/g)].map(m => m[1])).toEqual(CHAT_SHORTCUT_LABELS);
    const swift = read('../../ios/App/App/ControlGlass.swift');
    expect(swift).toContain('(1...20).contains(items.count)');
    expect(swift).toContain('kind == "circle" && fill == nil ? UIButton.Configuration.plain()');
    for (const kind of ['suggestion', 'shortcut', 'circle', 'send']) expect(swift).toContain(`"${kind}"`);
    // Every shortcut and suggestion plus the three composer buttons must fit in one message.
    expect(CHAT_SHORTCUT_LABELS.length + MOVO_FINANCIAL_SUGGESTIONS.length + 3).toBeLessThanOrEqual(20);
  });
});

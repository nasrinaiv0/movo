import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { LensContext } from '../components/DockRefraction';
import GlassLayer from './GlassLayer';
import * as engine from './engine';
import { isDrawn, mountGlass, pressTransform } from './layer';

// A stand-in for the package: it records which elements are glass and lets a test step a press by hand.
function fakeKit() {
  const surfaces = new Map(); let tick = null; const scene = {
    reducedMotion: false, destroyed: false, requestFrame() {},
    addSurface(el, options) { surfaces.set(el, options); return { remove: () => surfaces.delete(el) }; },
    animate(fn) { tick = fn; return () => { tick = null; }; },
    destroy() { this.destroyed = true; },
  };
  const machine = { pressed: false, size() {}, press() { this.pressed = true; }, move() {}, release() { this.pressed = false; }, advance() { return { body: { x: -2, y: -1, width: 104, height: 42 }, moving: this.pressed }; } };
  return { surfaces, scene, step: () => tick?.(0, 1 / 60), kit: { createGlassScene: () => scene, createPressMachine: () => machine } };
}
const frame = () => new Promise(resolve => { requestAnimationFrame(() => setTimeout(resolve)); });
const names = surfaces => [...surfaces.keys()].map(el => el.dataset.glass).sort();
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root;
beforeEach(() => {
  root = document.createElement('div');
  root.innerHTML = '<main><button class="primary-button">Add</button><div class="card">Card</div></main><nav class="bottom-nav"></nav>';
  document.body.append(root);
});
afterEach(() => root.remove());

test('only the floating parts are glass, and buttons inside a sheet keep their fill', async () => {
  const { kit, surfaces } = fakeKit();
  const layer = mountGlass(kit, root);
  expect(names(surfaces)).toEqual(['dock', 'primary']);
  root.insertAdjacentHTML('beforeend', '<div class="sheet-backdrop"><div class="sheet"><button class="sheet-close">x</button><button class="primary-button">Save</button><button class="danger-button">Delete</button></div></div>');
  await frame(); await frame();
  expect(names(surfaces)).toEqual(['close', 'dock', 'primary', 'sheet']);
  root.querySelector('.sheet-backdrop').remove();
  await frame(); await frame();
  expect(names(surfaces)).toEqual(['dock', 'primary']);
  layer.destroy();
  expect(surfaces.size).toBe(0);
  expect(root.querySelector('[data-glass]')).toBeNull();
});

test('a header\'s buttons share one capsule; Back, a search field and an empty header stay bare', async () => {
  const { kit, surfaces } = fakeKit();
  root.innerHTML = '<main><header class="screen-header"><div><button class="round-button back-button">Back</button></div><h1>Wallet</h1><div class="header-actions" id="shared"><div class="header-utility-group"><button class="round-button">Find</button></div><button class="round-button">Add</button></div></header>'
    + '<header class="screen-header"><div class="header-actions" id="empty"></div></header><header class="screen-header"><div class="header-actions" id="field"><input></div></header>'
    + '<header class="screen-header home-header"><div class="header-actions"><div class="header-utility-group home-utility-pill" id="home"><button class="round-button">Find</button></div></div></header>'
    + '<header class="movo-ai-chat-header"><div class="movo-ai-header-actions" id="chat"><button class="movo-ai-reset">New</button></div></header></main>';
  const layer = mountGlass(kit, root);
  expect([...surfaces.keys()].map(el => el.id).sort()).toEqual(['chat', 'home', 'shared']);
  layer.destroy();
});

test('a part keeps its own look until its glass picture has arrived', async () => {
  const { kit } = fakeKit();
  const layer = mountGlass(kit, root), button = root.querySelector('button'), canvas = document.createElement('canvas');
  canvas.setAttribute('data-lg-canvas', ''); button.prepend(canvas); // a canvas nothing was drawn into is 300 by 150
  button.setAttribute('data-lg-entered', '');
  await frame(); await frame();
  expect(button.hasAttribute('data-glass-drawn')).toBe(false);
  expect(isDrawn(button, 500)).toBe(true); // a browser that never reports the size still gets its glass
  canvas.width = 178; canvas.height = 70;
  await frame(); await frame();
  expect(button.hasAttribute('data-glass-drawn')).toBe(true);
  layer.destroy();
  expect(button.hasAttribute('data-glass-drawn')).toBe(false);
});

test('an alert is glass, its layer behind is left out of the picture, and its buttons keep their fill', async () => {
  const { kit, surfaces } = fakeKit();
  const layer = mountGlass(kit, root);
  root.insertAdjacentHTML('beforeend', '<div class="confirm-layer"><div class="confirm-backdrop" data-lg-ignore=""></div><section class="confirm-dialog"><div class="confirm-actions"><button class="confirm-cancel">Cancel</button><button class="confirm-accept danger">Delete</button></div></section></div>');
  await frame(); await frame();
  expect(names(surfaces)).toEqual(['alert', 'dock', 'primary']);
  layer.destroy();
});

test('a disabled primary action is not glass until it can be used', async () => {
  const { kit, surfaces } = fakeKit(); const button = root.querySelector('button'); button.disabled = true;
  const layer = mountGlass(kit, root);
  expect(names(surfaces)).toEqual(['dock']);
  button.disabled = false; await frame(); await frame();
  expect(names(surfaces)).toEqual(['dock', 'primary']);
  layer.destroy();
});

test('a press lasts through a focus change, ends when the finger lifts, and leaves nothing behind', () => {
  const { kit, step } = fakeKit(); const button = root.querySelector('button');
  Object.defineProperties(button, { offsetWidth: { value: 100 }, offsetHeight: { value: 40 } });
  button.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 40 });
  const layer = mountGlass(kit, root);
  const send = (type, target) => { const e = new MouseEvent(type, { bubbles: true, button: 0 }); Object.defineProperty(e, 'pointerId', { value: 1 }); target.dispatchEvent(e); };
  send('pointerdown', button); step();
  expect(button.style.transform).toBe(pressTransform({ x: -2, y: -1, width: 104, height: 42 }, 100, 40));
  button.dispatchEvent(new FocusEvent('blur')); step();
  expect(button.style.transform).not.toBe('');
  send('pointerup', window); step();
  expect(button.style.transform).toBe('');
  expect(button.hasAttribute('data-glass-held')).toBe(false);
  layer.destroy();
});

test('a control at rest has no transform', () => {
  expect(pressTransform({ x: 0, y: 0, width: 100, height: 40 }, 100, 40)).toBe('');
});

test('one renderer follows the latest theme and clarity, even during import, and stops on a worker failure', async () => {
  const { kit, scene } = fakeKit();
  const create = jest.spyOn(kit, 'createGlassScene');
  scene.configure = jest.fn();
  let ready;
  const loaded = new Promise(resolve => { ready = resolve; });
  const support = jest.spyOn(engine, 'glassEngineSupported').mockReturnValue(true);
  const load = jest.spyOn(engine, 'loadGlassEngine').mockReturnValue(loaded);
  const view = createRoot(root);
  const render = (appearance, clarity, on = true) => act(() => {
    view.render(<div className="movo-app"><LensContext.Provider value={on}>
      <GlassLayer appearance={appearance} clarity={clarity} /><nav className="bottom-nav" />
    </LensContext.Provider></div>);
  });
  try {
    render('light', .25);
    render('dark', .75);
    await act(async () => { ready(kit); await loaded; });
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ appearance: 'dark', tintAmount: .25 }));
    for (const value of [.12, .25, .6, .75, 1]) render('light', value);
    await frame();
    expect(load).toHaveBeenCalledTimes(1);
    expect(scene.destroyed).toBe(false);
    expect(scene.configure).toHaveBeenLastCalledWith({ appearance: 'light', tintAmount: 0 });
    const nav = root.querySelector('nav');
    nav.setAttribute('data-lg-entered', '');
    await frame();
    expect(nav.hasAttribute('data-glass-drawn')).toBe(true);
    scene.error = 'Context lost';
    nav.setAttribute('data-lg-fallback', '');
    await frame();
    expect(root.querySelector('[data-glass-engine], [data-glass-drawn]')).toBeNull();
    expect(scene.destroyed).toBe(true);
    render('dark', .25, false);
    expect(create).toHaveBeenCalledTimes(1);
  } finally {
    act(() => view.unmount());
    support.mockRestore(); load.mockRestore();
  }
});

test('waiting for a first frame is idle and text edits and engine canvases do not rescan the app', async () => {
  const { kit } = fakeKit();
  const query = jest.spyOn(root, 'querySelectorAll');
  const layer = mountGlass(kit, root);
  const raf = jest.spyOn(window, 'requestAnimationFrame');
  try {
    root.querySelector('.card').textContent = 'Updated balance';
    const canvas = document.createElement('canvas');
    canvas.setAttribute('data-lg-canvas', '');
    root.querySelector('nav').prepend(canvas);
    await frame(); await frame();
    expect(raf.mock.calls.filter(([fn]) => fn.name === 'lookForGlass')).toHaveLength(0);
    expect(query).toHaveBeenCalledTimes(1);
  } finally {
    raf.mockRestore(); layer.destroy(); query.mockRestore();
  }
});

test('without the graphics support it needs, or with Liquid Glass off, the present look stays', () => {
  expect(engine.glassEngineSupported(null)).toBe(false);
  expect(engine.glassEngineSupported({ Worker: function Worker() {} })).toBe(false);
  const view = createRoot(root);
  for (const on of [false, true]) {
    act(() => view.render(<div className="movo-app"><LensContext.Provider value={on}><GlassLayer /></LensContext.Provider></div>));
    expect(root.querySelector('[data-glass-engine]')).toBeNull();
  }
  act(() => view.unmount());
});

test('Android can use a live backdrop without starting the scene worker, and cleans up when glass turns off', async () => {
  const { kit } = fakeKit();
  const create = jest.spyOn(kit, 'createGlassScene');
  const support = jest.spyOn(engine, 'glassEngineSupported').mockReturnValue(true);
  const load = jest.spyOn(engine, 'loadGlassEngine').mockResolvedValue(kit);
  const previous = window.CSS;
  window.CSS = { supports: key => key === 'backdrop-filter' };
  const view = createRoot(root);
  const render = on => act(async () => {
    view.render(<div className="movo-app platform-android layout-phone"><LensContext.Provider value={on}>
      <GlassLayer android appearance="light" clarity={.55} />
      <header className="screen-header"><div className="header-actions"><button className="round-button">Add</button></div></header>
      <div className="search-overlay"><div className="search-bar"><input /></div></div>
      <main><button disabled className="primary-button">Add</button></main>
    </LensContext.Provider></div>);
  });
  try {
    await render(true);
    expect(create).not.toHaveBeenCalled();
    expect(root.querySelector('[data-android-glass]')).not.toBeNull();
    expect(root.querySelector('[data-glass="header"]')).not.toBeNull();
    expect(root.querySelector('[data-glass="search"]')).not.toBeNull();
    expect(root.querySelector('input[data-glass], [disabled][data-glass]')).toBeNull();
    await render(false);
    expect(root.querySelector('[data-android-glass], [data-glass], [data-lens]')).toBeNull();
  } finally {
    act(() => view.unmount());
    support.mockRestore(); load.mockRestore(); window.CSS = previous;
  }
});

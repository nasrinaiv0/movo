import { attachDockLens, dockRoom, dockSegments, dockShapes, rgbaOf } from './dockLens';

const box = (el, x, y, width, height) => Object.defineProperties(el, {
  offsetLeft: { value: x }, offsetTop: { value: y }, offsetWidth: { value: width }, offsetHeight: { value: height },
});
function bar() {
  const nav = document.createElement('nav');
  nav.innerHTML = '<span class="nav-pill" style="--idx: 0; background-color: rgba(120, 120, 128, 0.2)"></span>' + '<button class="nav-item"></button>'.repeat(5);
  document.body.append(nav);
  box(nav, 0, 0, 374, 56); box(nav.firstChild, 5, 5, 72, 46);
  nav.getBoundingClientRect = () => ({ left: 14, top: 500, width: 374, height: 56 });
  return { nav, pill: nav.firstChild };
}
// A stand-in for the package: the machine reports what it was told, and `step` draws one frame.
function fakeKit() {
  const calls = []; const updates = []; const drawn = []; let tick = null;
  const machine = {
    touching: false, selected: 0, moving: false,
    press(at, point) { this.touching = true; calls.push(['press', at, point]); }, move(point) { calls.push(['move', point]); },
    release() { this.touching = false; this.moving = true; }, select(to) { this.selected = to; calls.push(['select', to]); }, layout() {},
    advance() { return { pillAlpha: 1, moving: this.moving }; },
  };
  const scene = { reducedMotion: false, appearance: 'light', requestFrame() {}, animate(fn) { tick = fn; return () => { tick = null; }; } };
  const surface = { update: options => updates.push(options), setShapes: shapes => drawn.push(shapes) };
  const kit = {
    lensRoom: () => ({ lensHeight: 67, overhang: 81 }), createLensMachine: () => machine,
    lensShapes: frame => [{ role: 'body', light: 1 }, { role: 'pill', alpha: frame.pillAlpha }, { role: 'lens', lift: 1 }],
  };
  return { kit, scene, surface, machine, calls, updates, drawn, step: () => tick?.(0, 1 / 60), running: () => !!tick };
}
const settled = () => new Promise(resolve => { setTimeout(resolve); });
afterEach(() => { document.body.innerHTML = ''; });

test('colours are read as channels, and tabs step from either side', () => {
  expect(rgbaOf('rgba(255, 0, 51, 0.5)')).toEqual([1, 0, 0.2, 0.5]);
  expect(rgbaOf('rgb(0 0 0)')).toEqual([0, 0, 0, 1]);
  expect(rgbaOf('linear-gradient(red, blue)')).toBeNull();
  const { pill } = bar();
  expect(dockSegments(pill, 3, false).map(tab => tab.x)).toEqual([5, 77, 149]);
  expect(dockSegments(pill, 3, true).map(tab => tab.x)).toEqual([5, -67, -139]);
});

test('holding never lights up the whole bar, and the lens is lit on dark only', () => {
  const shapes = [{ role: 'body', light: 1 }, { role: 'pill' }, { role: 'lens', lift: 0.5 }];
  expect(dockShapes(shapes, [0, 0, 0, 1], false)).toEqual([{ role: 'body', light: 0 }, { role: 'pill', tint: [0, 0, 0, 1] }, { role: 'lens', lift: 0.5, light: 0 }]);
  expect(dockShapes(shapes, null, true)[2].light).toBe(0.25);
});

test('the icons move into the glass only while the bar is held and comes to rest', () => {
  const { nav, pill } = bar(); const fake = fakeKit();
  const detach = attachDockLens(fake.kit, fake.scene, nav, fake.surface);
  fake.step();
  expect(fake.updates).toEqual([]);
  // At rest the page's own pill shows, and it is never part of the glass's picture. The glass keeps an unseen trace of
  // it (the engine drops shapes below .001), so its lens program is ready for the first touch.
  expect(fake.drawn[fake.drawn.length - 1][1].alpha).toBeGreaterThan(0.001);
  expect(fake.drawn[fake.drawn.length - 1][1].alpha).toBeCloseTo(0, 2);
  expect(pill.hasAttribute('data-lg-ignore')).toBe(true);
  pill._movoLens.hold(1, 114); fake.step();
  expect(fake.drawn[fake.drawn.length - 1][1].alpha).toBe(1);
  expect(fake.calls[0]).toEqual(['press', 1, { x: 100, y: 28 }]);
  expect(fake.updates).toEqual([{ labelsInGlass: true }]);
  expect(nav.hasAttribute('data-glass-icons')).toBe(true);
  pill._movoLens.release(3); fake.step();
  expect(fake.updates).toHaveLength(1);
  expect(fake.calls).toContainEqual(['select', 3]);
  fake.machine.moving = false; fake.step(); fake.step();
  expect(fake.updates).toEqual([{ labelsInGlass: true }, { labelsInGlass: false }]);
  expect(nav.hasAttribute('data-glass-icons')).toBe(false);
  expect(fake.drawn[fake.drawn.length - 1][1].alpha).toBeCloseTo(0, 2);
  detach();
  expect(pill.hasAttribute('data-lg-ignore')).toBe(false);
  expect(pill._movoLens).toBeUndefined();
  expect(nav.hasAttribute('data-glass-lens')).toBe(false);
  expect(fake.running()).toBe(false);
  expect(fake.drawn[fake.drawn.length - 1]).toEqual([]);
});

test('the lens follows a page that changes by itself, and a hidden selection is not drawn', async () => {
  const { nav, pill } = bar(); const fake = fakeKit();
  const detach = attachDockLens(fake.kit, fake.scene, nav, fake.surface);
  pill.style.setProperty('--idx', '4'); await settled();
  expect(fake.calls).toEqual([['select', 4]]);
  pill.classList.add('hidden'); fake.step();
  expect(fake.drawn[fake.drawn.length - 1][1].alpha).toBeCloseTo(0, 2);
  // A page change without a finger moves the page's own pill; the lens is only put in place for the next hold.
  expect(fake.updates).toEqual([]);
  detach();
});

test('an idle lens keeps its shape on scroll and refreshes its tint when appearance changes', () => {
  const { nav, pill } = bar(); const fake = fakeKit();
  const animate = jest.spyOn(fake.scene, 'animate');
  const detach = attachDockLens(fake.kit, fake.scene, nav, fake.surface);
  fake.step(); fake.step(); fake.step();
  expect(fake.drawn).toHaveLength(1);
  expect(animate).toHaveBeenCalledWith(expect.any(Function), { movesLayout: false });
  pill.style.backgroundColor = 'rgba(255, 255, 255, 0.2)';
  fake.scene.appearance = 'dark'; fake.step();
  expect(fake.drawn).toHaveLength(2);
  expect(fake.drawn[1][1].tint).toEqual([1, 1, 1, 0.2]);
  detach();
});

test('a bar that has not been laid out gets no lens', () => {
  const nav = document.createElement('nav'); nav.innerHTML = '<span class="nav-pill"></span><button class="nav-item"></button>';
  const fake = fakeKit();
  expect(dockRoom(fake.kit, nav)).toBeNull();
  expect(attachDockLens(fake.kit, fake.scene, nav, fake.surface)).toBeNull();
});

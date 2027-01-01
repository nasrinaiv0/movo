// The bottom bar's selection while a finger holds it: the engine lifts the quiet pill into a clear, magnifying lens, as
// in UIKit's tab bar. At rest the page's own pill and icons show, so a slow phone can never lose them. lib/dockGlide.js still decides where the selection goes; it finds
// this driver on the pill (`_movoLens`) and hands it the drawing.

/** A computed CSS colour as the engine's 0..1 channels; null for anything it cannot read. */
export function rgbaOf(text) {
  const n = /^rgba?\(([^)]+)\)$/.exec(text || '')?.[1].split(/[\s,/]+/).map(Number);
  return n && n.length >= 3 && n.every(Number.isFinite) ? [n[0] / 255, n[1] / 255, n[2] / 255, n[3] ?? 1] : null;
}

/** Each tab's resting pill inside the bar, from the pill's own box and its whole-width steps. */
export function dockSegments(pill, count, rtl) {
  return Array.from({ length: count }, (_, i) => ({
    x: pill.offsetLeft + (rtl ? -i : i) * pill.offsetWidth, y: pill.offsetTop, width: pill.offsetWidth, height: pill.offsetHeight,
  }));
}

const RESTING_PILL = [0.47, 0.47, 0.5, 0.16];
// An invisible trace of the pill at rest makes the engine compile its lens program up front; without any pill it would
// start on the first touch, and the first lens would come late.
const TRACE = 0.0015;
const restingIndex = pill => Number.parseInt(pill.dataset.glideAt ?? pill.style.getPropertyValue('--idx'), 10) || 0;

const barLayout = nav => {
  const pill = nav.querySelector('.nav-pill'), items = nav.querySelectorAll('.nav-item');
  return pill?.offsetWidth && items.length ? {
    bar: { x: 0, y: 0, width: nav.offsetWidth, height: nav.offsetHeight }, dpr: window.devicePixelRatio || 1,
    segments: dockSegments(pill, items.length, getComputedStyle(nav).direction === 'rtl'),
  } : null;
};

/** The room the lifted lens needs around the bar, known before its glass is made so the canvas never has to grow. */
export function dockRoom(kit, nav) {
  const layout = barLayout(nav);
  return layout ? kit.lensRoom(layout, 'tabBar') : null;
}

const DARK_LENS_LIGHT = 0.5; // on a near-black bar the lens needs a little light of its own to be seen

/** MOVO's take on one frame: the pill has the bar's own highlight colour and holding never lights up the whole bar. */
export function dockShapes(shapes, colour, dark) {
  return shapes.map(shape => {
    if (shape.role === 'pill') return { ...shape, tint: colour };
    if (shape.role === 'lens') return { ...shape, light: dark ? DARK_LENS_LIGHT * shape.lift : 0 };
    return { ...shape, light: 0 };
  });
}

export function attachDockLens(kit, scene, nav, surface) {
  const pill = nav.querySelector('.nav-pill');
  let layout = barLayout(nav);
  if (!layout) return null;
  const machine = kit.createLensMachine(layout, restingIndex(pill), { profile: 'tabBar', reducedMotion: () => scene.reducedMotion });
  let appearance, colour, settled = false;

  // The pill and the icons are drawn in the glass only from a touch until the lens has settled, so it can magnify them.
  pill.setAttribute('data-lg-ignore', ''); // the page's own pill is never part of the glass's picture
  let inGlass = false;
  const labels = on => { if (on !== inGlass) { inGlass = on; nav.toggleAttribute('data-glass-icons', on); surface.update({ labelsInGlass: on }); } };

  const stop = scene.animate((now, dt) => {
    if (appearance !== scene.appearance || !colour) {
      appearance = scene.appearance;
      const computed = rgbaOf(getComputedStyle(pill).backgroundColor);
      colour = computed && computed[3] > 0 ? computed : RESTING_PILL;
      settled = false;
    }
    if (settled && !inGlass) return false;
    const frame = machine.advance(dt, now);
    settled = !machine.touching && !frame.moving;
    if (settled) labels(false);
    const hidden = !inGlass || (pill.classList.contains('hidden') && !machine.touching);
    surface.setShapes(dockShapes(kit.lensShapes(hidden ? { ...frame, pillAlpha: TRACE } : frame, { bar: 'capsule', segment: null, restBar: layout.bar }), colour, scene.appearance === 'dark'), 'lens');
    return frame.moving;
  }, { movesLayout: false });
  const point = x => { const box = nav.getBoundingClientRect(); return { x: x - box.left, y: box.height / 2 }; };
  const select = to => {
    if (to === machine.selected && !inGlass) return;
    if (to !== machine.selected) machine.select(to, inGlass);
    settled = false;
    scene.requestFrame();
  };
  pill._movoLens = {
    hold(at, x) { labels(true); machine.press(at, point(x), performance.now()); scene.requestFrame(); },
    move(x) { machine.move(point(x)); scene.requestFrame(); },
    // The bar decides where a release lands (over the Plus it goes back), so the lens only follows.
    release(to) { machine.release(true, performance.now()); select(to); },
    select,
  };
  nav.setAttribute('data-glass-lens', '');

  // React moves the pill too: the page changed by itself, or the chat hid the selection.
  const follow = new MutationObserver(() => { if (!machine.touching) select(restingIndex(pill)); });
  follow.observe(pill, { attributes: true, attributeFilter: ['style', 'class', 'data-glide-at'] });
  const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    layout = barLayout(nav) || layout;
    settled = false;
    machine.layout(layout);
    surface.update(kit.lensRoom(layout, 'tabBar'));
    scene.requestFrame();
  }) : null;
  resize?.observe(nav);
  return () => {
    follow.disconnect(); resize?.disconnect(); stop();
    delete pill._movoLens;
    pill.removeAttribute('data-lg-ignore');
    nav.removeAttribute('data-glass-lens'); nav.removeAttribute('data-glass-icons');
    surface.setShapes([], 'lens');
  };
}

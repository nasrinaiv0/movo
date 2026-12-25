import { GLASS_PARTS, PRESSABLE } from './parts';

/** The press frame as one transform of the whole control: its glass, its label and its icon move together. */
export function pressTransform(body, width, height) {
  const x = body.x + (body.width - width) / 2, y = body.y + (body.height - height) / 2;
  if (!x && !y && body.width === width && body.height === height) return '';
  return `translate3d(${x}px,${y}px,0) scale(${body.width / width},${body.height / height})`;
}

const UNDRAWN = [300, 150]; // the size of a canvas nothing has been drawn into yet
const LONGEST_WAIT = 90; // frames; for a browser that does not report the drawn size on the page

/** True once a surface's own picture is on the page. The kit's `data-lg-entered` only says that a frame was sent. */
export function isDrawn(el, frames) {
  if (!el.hasAttribute('data-lg-entered')) return false;
  const before = el.previousElementSibling;
  const canvas = el.querySelector(':scope > canvas[data-lg-canvas]') || (before?.matches('canvas[data-lg-canvas]') ? before : null);
  return !canvas || canvas.width !== UNDRAWN[0] || canvas.height !== UNDRAWN[1] || frames > LONGEST_WAIT;
}

/**
 * Draws glass behind every part in the table, for as long as each part is on the page.
 * @returns {{ destroy(): void, scene: object }}
 */
export function mountGlass(kit, root, { appearance, tintAmount, parts = GLASS_PARTS } = {}) {
  const scene = kit.createGlassScene({ root, appearance, tintAmount, material: 'regular' });
  const held = new Map();
  let frame = 0, look = 0;

  const drop = (el, entry) => { entry.detach?.(); entry.surface.remove(); el.removeAttribute('data-glass'); el.removeAttribute('data-glass-drawn'); };
  // Each part keeps its CSS look until its glass can be seen, so nothing is ever bare in between.
  const lookForGlass = () => {
    look = 0;
    let waiting = false;
    for (const [el, entry] of held) {
      if (entry.drawn) continue;
      if (el.hasAttribute('data-lg-entered')) entry.frames += 1;
      if (isDrawn(el, entry.frames)) { entry.drawn = true; el.setAttribute('data-glass-drawn', ''); } else waiting = true;
    }
    if (waiting) look = requestAnimationFrame(lookForGlass);
  };
  const sync = () => {
    frame = 0;
    const wanted = new Map();
    for (const part of parts) for (const el of root.querySelectorAll(part.match)) if (!wanted.has(el)) wanted.set(el, part);
    for (const [el, entry] of held) if (wanted.get(el) !== entry.part) { drop(el, entry); held.delete(el); }
    for (const [el, part] of wanted) {
      if (held.has(el)) continue;
      el.setAttribute('data-glass', part.name);
      const surface = scene.addSurface(el, { ...part.options, ...part.room?.(kit, el) });
      held.set(el, { part, surface, drawn: false, frames: 0, detach: part.attach?.(kit, scene, el, surface) });
    }
    if (!look && held.size) look = requestAnimationFrame(lookForGlass);
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(sync); };
  const watch = new MutationObserver(schedule);
  watch.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'disabled'] });
  sync();

  // Press: the control rises and follows the finger a little, then settles. One control at a time.
  let letGo = null;
  const down = event => {
    if (event.button !== 0 || scene.reducedMotion) return;
    const el = event.target.closest?.(PRESSABLE);
    if (!el || el.matches(':disabled,[aria-disabled="true"]')) return;
    letGo?.();
    const width = el.offsetWidth, height = el.offsetHeight, box = el.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const machine = kit.createPressMachine({ scale: 1.04, pullLimit: 12, reducedMotion: () => scene.reducedMotion });
    machine.size(width, height);
    machine.press();
    const move = e => { if (e.pointerId === event.pointerId) { machine.move({ x: (e.clientX - box.left) * width / box.width, y: (e.clientY - box.top) * height / box.height }); scene.requestFrame(); } };
    // A blur also reaches the window when focus moves between two controls; only the window's own counts.
    const up = e => { if (e.type === 'blur' ? e.target === window : e.pointerId === event.pointerId) { off(); machine.release(); scene.requestFrame(); } };
    const off = () => { window.removeEventListener('pointermove', move, true); for (const t of ['pointerup', 'pointercancel', 'blur']) window.removeEventListener(t, up, true); };
    window.addEventListener('pointermove', move, true);
    for (const t of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(t, up, true);
    el.setAttribute('data-glass-held', '');
    const stop = scene.animate((now, dt) => {
      const next = machine.advance(dt);
      el.style.transform = pressTransform(next.body, width, height);
      if (!machine.pressed && !next.moving) letGo?.();
      return next.moving;
    });
    letGo = () => { letGo = null; off(); stop(); el.style.transform = ''; el.removeAttribute('data-glass-held'); };
  };
  root.addEventListener('pointerdown', down);

  return {
    scene,
    destroy() {
      root.removeEventListener('pointerdown', down);
      watch.disconnect();
      if (frame) cancelAnimationFrame(frame);
      if (look) cancelAnimationFrame(look);
      letGo?.();
      for (const [el, entry] of held) drop(el, entry);
      held.clear();
      scene.destroy();
    },
  };
}

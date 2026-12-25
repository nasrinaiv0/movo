// Pulling a sheet down by its content, the way UIKit sheets work: once everything under the finger is scrolled to the
// top, a downward pull moves the sheet itself. Web and Android only; the caller owns the movement and the dismissal.

// These keep their own drag: sliders, switches, text being edited, and anything that already claims sideways drags.
const OWN_DRAG = 'input[type="range"], [role="slider"], [role="switch"], [contenteditable="true"], [data-no-edge-swipe], canvas, .sheet-handle';
const CLEARLY_DOWN = 1.2; // how much steeper than sideways a pull has to be

/** True when nothing between the touched element and the sheet still has content above it. */
export function scrolledToTop(target, sheet) {
  for (let node = target; node; node = node.parentElement) {
    if (node.scrollTop > 0) return false;
    if (node === sheet) return true;
  }
  return false;
}

/** How far a pull past the end moves: it follows at first, then resists, and never passes `limit`. */
export function rubberBand(distance, limit) {
  return distance > 0 && limit > 0 ? (1 - 1 / (distance * 0.55 / limit + 1)) * limit : 0;
}

/**
 * Watches touches on `sheet` and hands a claimed pull to `on.grab(y, time)`, `on.pull(y, time)` and `on.drop(time)`.
 * The decision is made on the first move: later the browser has started its own scroll and cannot be stopped.
 * @returns {() => void} stops watching
 */
export function watchSheetPull(sheet, on) {
  let start = null, pulling = false;
  const end = event => { if (pulling) on.drop(event.timeStamp); start = null; pulling = false; };
  const touchstart = event => {
    if (event.touches.length !== 1) { end(event); return; }
    const editing = document.activeElement === event.target && event.target.matches('input, textarea');
    start = editing || event.target.closest?.(OWN_DRAG) ? null : { x: event.touches[0].clientX, y: event.touches[0].clientY, target: event.target };
  };
  const touchmove = event => {
    if (!start) return;
    const { clientX, clientY } = event.touches[0];
    if (!pulling) {
      const down = clientY - start.y, across = Math.abs(clientX - start.x);
      if (!down && !across) return;
      if (down <= 0 || down < across * CLEARLY_DOWN || !event.cancelable || !scrolledToTop(start.target, sheet)) { start = null; return; }
      pulling = true;
      on.grab(clientY, event.timeStamp);
    }
    event.preventDefault();
    on.pull(clientY, event.timeStamp);
  };
  sheet.addEventListener('touchstart', touchstart, { passive: true });
  sheet.addEventListener('touchmove', touchmove, { passive: false });
  sheet.addEventListener('touchend', end);
  sheet.addEventListener('touchcancel', end);
  return () => {
    sheet.removeEventListener('touchstart', touchstart);
    sheet.removeEventListener('touchmove', touchmove);
    sheet.removeEventListener('touchend', end);
    sheet.removeEventListener('touchcancel', end);
  };
}

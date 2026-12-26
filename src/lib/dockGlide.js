import { canAnimate } from './motion';
import { nativePlatform } from './platform';

/*
 * The bottom bar's highlight and the chip rows' selection glide like a drop of glass (owner, 2026-12-15): while it
 * travels it stretches toward the item it is heading for, lifts slightly and passes over the labels as a clear lens,
 * then settles back to its resting size behind the new item. The bar follows the chip glass exactly (owner,
 * 2026-12-15: "the glass effect must follow" the chip row): it stays inside the bar instead of swelling out of it.
 * Web and Android only: the iPhone app draws its own native dock.
 *
 * On the compositor (transform, opacity and a registered `--glide` only), ease-out, no overshoot: the CSS `transform`
 * transition moves the highlight and a one-shot `scale` animation stretches it along the way.
 */
export const GLIDE_MS = 440;
// One curve for the slide (CSS `transform` transition, App.css) and the glide, so the drop and the stretch move as
// one piece: a quick, soft start and a long, calm settle, with no overshoot.
export const GLIDE_EASE = 'cubic-bezier(.32,.72,0,1)';
const MAX_STRETCH = 0.3;
const STEP_STRETCH = 0.1;
const LIFT = 1.06;

/**
 * Keyframes for the highlight moving `distance` tabs (0 = no movement): the stretch (`scale`) and `--glide`, which
 * fades the clear lens in and back out (App.css mixes the resting highlight with the lens by it), so the highlight
 * never snaps between its resting tint and the lens.
 */
export function glideFrames(distance) {
  const steps = Math.abs(Math.trunc(Number(distance) || 0));
  if (!steps) return [];
  const stretch = 1 + Math.min(MAX_STRETCH, STEP_STRETCH * (steps + 1));
  return [
    { scale: '1 1', '--glide': 0, offset: 0, easing: 'cubic-bezier(.33,0,.2,1)' },
    { scale: `${stretch.toFixed(3)} ${LIFT}`, '--glide': 1, offset: 0.3, easing: 'cubic-bezier(.25,.1,.25,1)' },
    { '--glide': 1, offset: 0.7, easing: 'ease-out' },
    { scale: '1 1', '--glide': 0, offset: 1 },
  ];
}

// How long a released hold takes to settle into its tab (App.css `is-settling`, on the glide's curve).
export const SETTLE_MS = 480;

/**
 * The side the highlight stretches from: its leading edge, so the stretch trails behind it like a drop being pulled
 * along and never reaches past the end of the bar when the last tab is chosen.
 */
export function glideOrigin(from, to, rtl) {
  const right = (to > from) !== Boolean(rtl);
  return right ? 'right center' : 'left center';
}

/**
 * The pivot of the stretch, in the highlight's own (untranslated) box. The `scale` property is applied on top of the
 * highlight's `translateX`, so a pivot of `right center` would scale the slide distance too and throw the lens past
 * the chosen tab or chip (where the row clips it into a straight edge). Pivoting on the leading edge of the
 * destination (`target.x` is the destination's translateX in px, `target.width` its width) keeps the whole glide
 * between where it started and where it lands.
 */
export function glidePivot(from, to, rtl, target) {
  const x = Number(target?.x), width = Number(target?.width);
  if (!Number.isFinite(x) || !Number.isFinite(width) || width <= 0) return glideOrigin(from, to, rtl);
  const right = (to > from) !== Boolean(rtl);
  return `${Math.round((right ? x + width : x) * 10) / 10}px 50%`;
}

/*
 * The refracting core (owner, 2026-12-15: the grey blob at the drop's edge). Chromium fills only an element's
 * unscaled box with an SVG-filtered backdrop, so the part of a stretched drop beyond that box showed grey. The drop
 * that stretches therefore carries a plain clear backdrop, and a sibling core (`data-glide-core`, directly after the
 * highlight) at the destination's size, never scaled, carries the lens: it rides the highlight's own running slide
 * (same keyframes and timing, read from the CSS transition) and fades in and out with the glide.
 */
function coreOf(el) {
  const core = el?.nextElementSibling;
  return core && typeof core.hasAttribute === 'function' && core.hasAttribute('data-glide-core') ? core : null;
}

function stopCore(el) {
  const core = coreOf(el);
  if (!core) return;
  (core._movoCore || []).forEach(run => run.cancel());
  core._movoCore = null;
  core.classList.remove('is-on');
}

function playCore(el, target, glide) {
  const core = coreOf(el);
  const width = Number(target?.width);
  if (!core || typeof core.animate !== 'function' || typeof el.getAnimations !== 'function' || !(width > 0)) return;
  // A chip row moves its highlight in the render after the one that starts the glide, so the slide is looked up on the
  // next frame (still before it is painted).
  const start = () => { if (el._movoGlide === glide) rideSlide(el, core, width, glide); };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(start); else start();
}

function rideSlide(el, core, width, glide) {
  const slide = el.getAnimations().find(run => run.transitionProperty === 'transform');
  const frames = slide?.effect?.getKeyframes?.() || [];
  if (frames.length < 2) return;
  const timing = slide.effect.getTiming();
  core.style.left = `${el.offsetLeft}px`;
  core.style.top = `${el.offsetTop}px`;
  core.style.width = `${width}px`;
  core.style.height = `${el.offsetHeight}px`;
  core.classList.add('is-on');
  const move = core.animate(frames.map(({ transform, offset, easing }) => ({ transform, offset, easing })), {
    duration: timing.duration, delay: timing.delay, easing: timing.easing, fill: 'both',
  });
  move.currentTime = slide.currentTime || 0;
  const fade = core.animate([{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: GLIDE_MS, easing: 'linear' });
  fade.currentTime = glide.currentTime || 0;
  core._movoCore = [move, fade];
  fade.onfinish = () => { if (core._movoCore?.[1] === fade) stopCore(el); };
}

export function glideAllowed() {
  return canAnimate() && nativePlatform() !== 'ios';
}

/**
 * Plays the glide on any sliding highlight (the bar's tab highlight, a chip row's selection) that is moving from
 * position `from` to position `to` (`target`: the destination's translateX and width in px). The caller moves the
 * highlight itself; this adds the stretch and the `is-gliding` state (lifted above the labels as a lens) for the
 * length of the glide. Replaces a glide, a hold or a settle in flight.
 */
export function glideHighlight(el, from, to, target) {
  if (!el || !Number.isInteger(from) || !Number.isInteger(to) || from === to || !glideAllowed()) return;
  if (typeof el.animate !== 'function') return;
  el._movoGlide?.cancel();
  stopCore(el);
  el._movoHold = null;
  clearTimeout(el._movoSettle);
  el._movoSettle = null;
  el.classList.remove('is-held', 'is-tracking', 'is-settling', 'is-lifting');
  el.style.translate = '';
  const rtl = typeof getComputedStyle === 'function' && getComputedStyle(el).direction === 'rtl';
  el.style.transformOrigin = glidePivot(from, to, rtl, target);
  // The lens blends from the highlight's own resting colour (theme, Glass setting and plan tint differ), read before
  // the gliding style replaces it.
  if (!el.classList.contains('is-gliding') && typeof getComputedStyle === 'function') {
    el.style.setProperty('--glide-rest', getComputedStyle(el).backgroundColor || 'transparent');
  }
  el.classList.add('is-gliding');
  const glide = el.animate(glideFrames(to - from), { duration: GLIDE_MS, easing: 'linear' });
  el._movoGlide = glide;
  playCore(el, target, glide);
  const settle = () => {
    if (el._movoGlide !== glide) return;
    el._movoGlide = null;
    stopCore(el);
    el.classList.remove('is-gliding');
    el.style.transformOrigin = '';
    el.style.removeProperty('--glide-rest');
  };
  glide.onfinish = settle;
  glide.oncancel = settle;
}

/**
 * Moves the bar's highlight to tab `to` (sets `--idx`) and, where motion is allowed, plays the glide.
 * Safe to call repeatedly with the same index (no animation) and mid-flight (the previous glide is replaced).
 */
export function glideDockPill(pill, to) {
  if (!pill || !Number.isInteger(to) || to < 0) return;
  // React also writes `--idx` when the screen renders, so the last position glided to is kept separately.
  const from = Number.parseInt(pill.dataset.glideAt ?? pill.style.getPropertyValue('--idx'), 10);
  pill.dataset.glideAt = String(to);
  pill.style.setProperty('--idx', String(to));
  if (pill._movoLens) { pill._movoLens.select(to); return; } // the glass engine draws the selection (glass/dockLens.js)
  // The release has already re-anchored the lens. Reading computed width
  // now would force layout of the entire newly mounted page before paint.
  if (from === to || pill.classList.contains('hidden') || !glideAllowed()) return;
  // The bar's highlight slides by whole widths (`translateX(calc(var(--idx) * ±100%))`).
  const rtl = typeof getComputedStyle === 'function' && getComputedStyle(pill).direction === 'rtl';
  // The used width, unrounded (the slide is a percentage of it), so the stretch pivots exactly on the tab's edge.
  const width = typeof getComputedStyle === 'function' ? parseFloat(getComputedStyle(pill).width) || pill.offsetWidth : pill.offsetWidth;
  glideHighlight(pill, from, to, width > 0 ? { x: (rtl ? -to : to) * width, width } : undefined);
}

/*
 * Hold and slide (owner, 2026-12-15: "add that glass effect when i hold it to hover to the next icon"). Pressing a tab
 * lifts the drop as the same clear lens, inside the bar, and keeps it lifted while the finger stays down; it follows the
 * finger along the bar, magnifying the icons it passes over, and drops into the tab under the finger on release.
 * CSS (App.css `is-held`, `is-tracking`, `is-settling`) does the swell and the `--glide` blend; this module only
 * places the drop. Web and Android, motion allowed (`glideAllowed`); otherwise the bar keeps its plain tap.
 */
/** The index of the tab nearest to `x` (screen px), given each tab's centre. */
export function dockIndexAt(centres, x) {
  if (!Array.isArray(centres) || !centres.length || !Number.isFinite(x)) return -1;
  let best = 0;
  centres.forEach((c, i) => { if (Math.abs(c - x) < Math.abs(centres[best] - x)) best = i; });
  return best;
}

/** Where the held drop's centre goes for a finger at `x`: under the finger, kept between the first and last tab. */
export function holdOffset(centres, at, x) {
  if (!Array.isArray(centres) || !Number.isFinite(centres[at]) || !Number.isFinite(x)) return 0;
  const lo = Math.min(...centres), hi = Math.max(...centres);
  return Math.round((Math.min(hi, Math.max(lo, x)) - centres[at]) * 10) / 10;
}

const restingIndex = pill => Number.parseInt(pill.dataset.glideAt ?? pill.style.getPropertyValue('--idx'), 10);
// The drop scales around its own centre at tab `index` (its box is slid there by `transform`).
const centreOrigin = (index, width, rtl) => `${Math.round(((rtl ? -index : index) * width + width / 2) * 10) / 10}px 50%`;
const clearSettle = pill => {
  clearTimeout(pill._movoSettle);
  pill._movoSettle = null;
  pill.classList.remove('is-settling');
};

/** Lifts the drop at the touch point. `items` are the bar's tab buttons in order. Returns false when not allowed. */
export function holdDockPill(pill, items, x) {
  if (!pill || !glideAllowed() || !Array.isArray(items) || !items.length || typeof getComputedStyle !== 'function') return false;
  const at = restingIndex(pill);
  if (!Number.isInteger(at) || at < 0 || at >= items.length) return false;
  const centres = items.map(item => { const r = item.getBoundingClientRect(); return r.left + r.width / 2; });
  const style = getComputedStyle(pill);
  const width = parseFloat(style.width) || pill.offsetWidth;
  if (!(width > 0)) return false;
  pill._movoGlide?.cancel();
  pill._movoGlide = null;
  clearSettle(pill);
  stopCore(pill);
  if (pill._movoLens) {
    pill._movoHold = { at, centres, width };
    pill.classList.remove('hidden');
    pill._movoLens.hold(dockIndexAt(centres, x), x);
    return true;
  }
  if (!pill.classList.contains('is-gliding')) pill.style.setProperty('--glide-rest', style.backgroundColor || 'transparent');
  pill._movoHold = { at, centres, width, rtl: style.direction === 'rtl' };
  pill.style.transformOrigin = centreOrigin(at, width, pill._movoHold.rtl);
  pill.classList.remove('hidden', 'is-tracking');
  pill.classList.add('is-gliding', 'is-lifting', 'is-held');
  pill.style.translate = `${holdOffset(centres, at, x)}px 0`;
  return true;
}

/** Moves the held drop under the finger. Returns the index of the tab now under it, or -1 when nothing is held. */
export function trackDockPill(pill, x) {
  const hold = pill?._movoHold;
  if (!hold || !Number.isFinite(x)) return -1;
  if (pill._movoLens) { pill._movoLens.move(x); return dockIndexAt(hold.centres, x); }
  if (hold.lastX === undefined) pill.classList.add('is-tracking');
  if (hold.lastX !== x) {
    hold.lastX = x;
    pill.style.translate = `${holdOffset(hold.centres, hold.at, x)}px 0`;
  }
  return dockIndexAt(hold.centres, x);
}

/**
 * Drops the held lens into tab `to` (or back where it rested for an invalid index): the drop deflates and glides the
 * rest of the way from wherever the finger left it. Safe to call when nothing is held.
 */
export function releaseDockPill(pill, to) {
  const hold = pill?._movoHold;
  if (!hold) return;
  pill._movoHold = null;
  const target = Number.isInteger(to) && to >= 0 && to < hold.centres.length ? to : hold.at;
  if (pill._movoLens) {
    pill.dataset.glideAt = String(target);
    pill.style.setProperty('--idx', String(target));
    pill._movoLens.release(target);
    return;
  }
  const shown = hold.centres[hold.at] + (parseFloat(getComputedStyle(pill).translate) || 0);
  // Re-anchor on the destination without a visible jump: the slide (`--idx`), the pivot and the remaining offset
  // change together, with transitions off for that one frame.
  pill.style.transition = 'none';
  pill.dataset.glideAt = String(target);
  pill.style.setProperty('--idx', String(target));
  pill.style.transformOrigin = centreOrigin(target, hold.width, hold.rtl);
  pill.style.translate = `${Math.round((shown - hold.centres[target]) * 10) / 10}px 0`;
  void pill.offsetWidth;
  pill.style.transition = '';
  pill.classList.remove('is-held', 'is-tracking');
  pill.classList.add('is-settling');
  pill.style.translate = '0px 0';
  pill._movoSettle = setTimeout(() => {
    pill._movoSettle = null;
    pill.classList.remove('is-settling', 'is-gliding', 'is-lifting');
    pill.style.translate = '';
    pill.style.transformOrigin = '';
    pill.style.removeProperty('--glide-rest');
  }, SETTLE_MS);
}

// A tab's click right after a slide released over it is the same gesture, not a second tap (App.js `clickNav`).
export const SLIDE_CLICK_MS = 400;
/** Whether a click at `now` belongs to the slide released at `slidAt` (both `performance.now()` ms). */
export function clickEndsSlide(now, slidAt) {
  return Number.isFinite(now) && Number.isFinite(slidAt) && now >= slidAt && now - slidAt < SLIDE_CLICK_MS;
}

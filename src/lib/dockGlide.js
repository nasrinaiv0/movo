import { canAnimate } from './motion';
import { nativePlatform } from './platform';

/*
 * The bottom bar's highlight glides between tabs like a drop of glass (owner, 2026-12-15): while it travels it
 * stretches toward the tab it is heading for, lifts slightly and passes over the icons, then settles back to its
 * resting size behind the new tab. Web and Android only: the iPhone app draws its own native dock.
 *
 * Two profiles, both on the compositor (transform, opacity and a registered `--glide` only), ease-out, no overshoot:
 * - `slide` (chip rows, which clip vertically): the CSS `transform` transition moves the highlight and a one-shot
 *   `scale` animation stretches it along the way.
 * - `lift` (the bottom bar, owner 2026-12-15, after the iPhone tab bar): the drop swells out of the bar as it leaves,
 *   travels swollen, and deflates into the new tab once it lands. Its movement is a `translate` animation, applied
 *   outside the swell, so the swell grows around the drop's own centre and never pushes it backwards or past the tab.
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

export const LIFT_MS = 560;
const LIFT_Y = 1.45;
const LIFT_X = 1.3;
const LIFT_STEP = 0.03;
const LIFT_STEP_MAX = 0.12;

/** Keyframes for the bottom bar's drop: swell out of the bar, hold while travelling, deflate into the tab. */
export function liftFrames(distance) {
  const steps = Math.abs(Math.trunc(Number(distance) || 0));
  if (!steps) return [];
  const swell = `${(LIFT_X + Math.min(LIFT_STEP_MAX, LIFT_STEP * steps)).toFixed(3)} ${LIFT_Y}`;
  return [
    { scale: '1 1', '--glide': 0, offset: 0, easing: 'cubic-bezier(.2,.8,.2,1)' },
    { scale: swell, '--glide': 1, offset: 0.22, easing: 'linear' },
    { scale: swell, '--glide': 1, offset: 0.58, easing: GLIDE_EASE },
    { scale: '1 1', '--glide': 0, offset: 1 },
  ];
}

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

export function glideAllowed() {
  return canAnimate() && nativePlatform() !== 'ios';
}

/**
 * Plays the glide on any sliding highlight (the bar's tab highlight, a chip row's selection) that is moving from
 * position `from` to position `to` (`target`: the destination's translateX and width in px, and for `lift` the
 * starting translateX `fromX`). The caller moves the highlight itself; this adds the stretch or swell and the
 * `is-gliding` state (lifted above the labels as a lens) for the length of the glide. Replaces a glide in flight.
 */
export function glideHighlight(el, from, to, target, profile = 'slide') {
  if (!el || !Number.isInteger(from) || !Number.isInteger(to) || from === to || !glideAllowed()) return;
  if (typeof el.animate !== 'function') return;
  const lift = profile === 'lift' && Number.isFinite(Number(target?.x)) && Number(target?.width) > 0;
  // Where the drop is now: where it rests, or mid-glide when interrupted (its last destination plus the movement
  // still to run).
  const moving = lift && el._movoMove?.playState === 'running';
  const shown = !lift ? 0 : moving
    ? el._movoAt + (parseFloat(getComputedStyle(el).translate) || 0)
    : Number(target.fromX ?? target.x);
  el._movoGlide?.cancel();
  el._movoMove?.cancel();
  el._movoMove = null;
  const rtl = typeof getComputedStyle === 'function' && getComputedStyle(el).direction === 'rtl';
  el.style.transformOrigin = lift
    ? `${Math.round((Number(target.x) + Number(target.width) / 2) * 10) / 10}px 50%`
    : glidePivot(from, to, rtl, target);
  // The lens blends from the highlight's own resting colour (theme, Glass setting and plan tint differ), read before
  // the gliding style replaces it.
  if (!el.classList.contains('is-gliding') && typeof getComputedStyle === 'function') {
    el.style.setProperty('--glide-rest', getComputedStyle(el).backgroundColor || 'transparent');
  }
  el.classList.toggle('is-lifting', lift);
  el.classList.add('is-gliding');
  if (lift) {
    // `is-lifting` turns the CSS slide off, so the drop's movement is this one animation.
    el._movoAt = Number(target.x);
    el._movoMove = el.animate([{ translate: `${shown - el._movoAt}px 0` }, { translate: '0px 0' }], { duration: GLIDE_MS, easing: GLIDE_EASE });
  }
  const glide = el.animate(lift ? liftFrames(to - from) : glideFrames(to - from), { duration: lift ? LIFT_MS : GLIDE_MS, easing: 'linear' });
  el._movoGlide = glide;
  const settle = () => {
    if (el._movoGlide !== glide) return;
    el._movoGlide = null;
    el.classList.remove('is-gliding', 'is-lifting');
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
  if (pill.classList.contains('hidden')) return;
  // The bar's highlight slides by whole widths (`translateX(calc(var(--idx) * ±100%))`).
  const rtl = typeof getComputedStyle === 'function' && getComputedStyle(pill).direction === 'rtl';
  // The used width, unrounded (the slide is a percentage of it), so the drop starts exactly where it rests.
  const width = typeof getComputedStyle === 'function' ? parseFloat(getComputedStyle(pill).width) || pill.offsetWidth : pill.offsetWidth;
  const at = index => (rtl ? -index : index) * width;
  glideHighlight(pill, from, to, width > 0 ? { x: at(to), fromX: at(from), width } : undefined, 'lift');
}

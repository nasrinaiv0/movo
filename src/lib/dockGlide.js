import { canAnimate } from './motion';
import { nativePlatform } from './platform';

/*
 * The bottom bar's highlight glides between tabs like a drop of glass (owner, 2026-12-15): while it travels it
 * stretches toward the tab it is heading for, lifts slightly and passes over the icons, then settles back to its
 * resting size behind the new tab. Web and Android only: the iPhone app draws its own native dock.
 *
 * The slide itself stays the existing CSS transition on `transform` (`--idx`); this only adds a one-shot animation
 * of the independent `scale` property, so both compose on the compositor. Ease-out only, no overshoot.
 */
export const GLIDE_MS = 360;
const MAX_STRETCH = 0.42;
const STEP_STRETCH = 0.16;
const LIFT = 1.1;

/** Keyframes for the `scale` property when the highlight moves `distance` tabs (0 = no movement). */
export function glideFrames(distance) {
  const steps = Math.abs(Math.trunc(Number(distance) || 0));
  if (!steps) return [];
  const stretch = 1 + Math.min(MAX_STRETCH, STEP_STRETCH * (steps + 1));
  return [
    { scale: '1 1', offset: 0 },
    { scale: `${stretch.toFixed(3)} ${LIFT}`, offset: 0.38 },
    { scale: '1 1', offset: 1 },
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

export function glideAllowed() {
  return canAnimate() && nativePlatform() !== 'ios';
}

/**
 * Plays the glide on any sliding highlight (the bar's tab highlight, a chip row's selection) that is moving from
 * position `from` to position `to`. The caller moves the highlight itself; this only adds the stretch and the
 * `is-gliding` state (lifted above the labels as a lens) for the length of the glide. Replaces a glide in flight.
 */
export function glideHighlight(el, from, to) {
  if (!el || !Number.isInteger(from) || !Number.isInteger(to) || from === to || !glideAllowed()) return;
  if (typeof el.animate !== 'function') return;
  el._movoGlide?.cancel();
  const rtl = typeof getComputedStyle === 'function' && getComputedStyle(el).direction === 'rtl';
  el.style.transformOrigin = glideOrigin(from, to, rtl);
  el.classList.add('is-gliding');
  const glide = el.animate(glideFrames(to - from), { duration: GLIDE_MS, easing: 'cubic-bezier(.22,.61,.36,1)' });
  el._movoGlide = glide;
  const settle = () => {
    if (el._movoGlide !== glide) return;
    el._movoGlide = null;
    el.classList.remove('is-gliding');
    el.style.transformOrigin = '';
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
  glideHighlight(pill, from, to);
}

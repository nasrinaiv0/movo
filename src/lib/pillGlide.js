import { useLayoutEffect, useRef } from 'react';
import { GLIDE_EASE, GLIDE_MS } from './dockGlide';
import { canAnimate } from './motion';
import './pillGlide.css';

/*
 * Pill glide (owner, 2026-12-24): in a row of buttons with one choice, the filled pill travels from the old choice to
 * the new one, stretching a little on the way. The buttons keep their own look: a pill that copies the new button's
 * fill exists only while it travels, under the labels, and is gone afterwards. It moves by `clip-path`, so rounded
 * ends stay round when the two buttons differ in width.
 */
const MAX_STRETCH = 0.35; // of the pill's own width
const FRAMES = 10;
const CHOSEN_STATES = ['aria-pressed', 'aria-selected', 'aria-checked'];
const NO_FILL = /^(transparent|rgba\(\d+, \d+, \d+, 0\))$/;

/** The travelling pill's edges (px in the row) at `progress` 0 to 1. The leading edge goes first, the other trails. */
export function pillEdges(from, to, progress) {
  const at = (a, b) => a + (b - a) * progress;
  const edges = { left: at(from.left, to.left), right: at(from.right, to.right) };
  const distance = to.left - from.left;
  const width = to.right - to.left;
  // At most a quarter of the way, so the trailing edge never moves backwards.
  const stretch = Math.min(MAX_STRETCH * width, Math.abs(distance) / 4) * 4 * progress * (1 - progress);
  if (distance > 0) edges.left -= stretch; else edges.right += stretch;
  return edges;
}

/** Keyframes for a box that spans both choices and shows only the pill. */
export function pillFrames(from, to, radius) {
  const box = { left: Math.min(from.left, to.left), right: Math.max(from.right, to.right) };
  const px = value => `${Math.max(0, Math.round(value * 10) / 10)}px`;
  return Array.from({ length: FRAMES + 1 }, (_, i) => {
    const { left, right } = pillEdges(from, to, i / FRAMES);
    return { clipPath: `inset(0px ${px(box.right - right)} 0px ${px(left - box.left)} round ${radius})` };
  });
}

const chosenIn = row => Array.from(row?.children || []).find(item => item.classList.contains('selected') || item.classList.contains('active')
  || CHOSEN_STATES.some(name => item.getAttribute(name) === 'true'));
const edgesOf = item => ({ left: item.offsetLeft, right: item.offsetLeft + item.offsetWidth });

function hold(item, styles) {
  Object.entries(styles).forEach(([name, value]) => item.style.setProperty(name, value, 'important'));
}
function letGo(item, names) { names.forEach(name => item.style.removeProperty(name)); }

/** Ends a glide in flight and returns where its pill was. */
function stop(row) {
  const run = row?._movoPill;
  if (!run) return null;
  const progress = run.move.effect?.getComputedTiming?.().progress;
  const edges = Number.isFinite(progress) ? pillEdges(run.from, run.to, progress) : null;
  run.end();
  return edges;
}

const NO_MOTION = { transition: 'none' };
const NO_FILL_OF_ITS_OWN = { background: 'transparent', 'box-shadow': 'none', '-webkit-backdrop-filter': 'none', 'backdrop-filter': 'none' };

/** A still box in the row, at `item`'s height, under the labels. */
function layer(row, className, item, { left, right }, style) {
  const box = document.createElement('span');
  box.className = className;
  box.setAttribute('aria-hidden', 'true');
  Object.assign(box.style, { left: `${left}px`, width: `${right - left}px`, top: `${item.offsetTop}px`, height: `${item.offsetHeight}px`, ...style });
  row.append(box);
  return box;
}

function glide(row, before, after) {
  const interrupted = stop(row);
  if (!canAnimate() || typeof row.animate !== 'function' || !before.isConnected) return;
  const items = Array.from(row.children);
  const layers = [];
  const restore = () => {
    layers.forEach(box => box.remove());
    items.forEach(item => letGo(item, Object.keys(NO_FILL_OF_ITS_OWN)));
    // The buttons take their own fill back while their transitions are still off, so nothing fades or blinks.
    void after.offsetWidth;
    items.forEach(item => letGo(item, Object.keys(NO_MOTION)));
    row.removeAttribute('data-pill-glide');
  };
  // From here the row is the box that both choices are measured in, and colours are read where they come to rest.
  row.setAttribute('data-pill-glide', '');
  items.forEach(item => hold(item, NO_MOTION));
  const look = getComputedStyle(after);
  const { backgroundColor, backgroundImage, color } = look;
  const radius = look.borderTopLeftRadius || '0px';
  // A glass button's blur travels with the pill: left on the button, it would blur the pill arriving under it.
  const glass = look.getPropertyValue('backdrop-filter') || look.getPropertyValue('-webkit-backdrop-filter') || 'none';
  const resting = getComputedStyle(before);
  const [quiet, chip] = [resting.color, resting.backgroundColor];
  const filled = !NO_FILL.test(backgroundColor) || (backgroundImage && backgroundImage !== 'none');
  // A row that wrapped has its two choices on different lines.
  if (!filled || !after.offsetWidth || before.offsetTop !== after.offsetTop) { restore(); return; }
  const to = edgesOf(after);
  const from = interrupted || edgesOf(before);
  // Chips with a fill of their own lend it to a layer under the pill, so the pill passes over it and under the labels.
  const chips = NO_FILL.test(chip) ? [] : items;
  chips.forEach(item => layers.push(layer(row, 'pill-rest', item, edgesOf(item), { backgroundColor: chip, borderRadius: radius })));
  const span = { left: Math.min(from.left, to.left), right: Math.max(from.right, to.right) };
  const pill = layer(row, 'pill-glide', after, span, { backgroundColor, backgroundImage });
  layers.push(pill);
  if (glass !== 'none') hold(pill, { '-webkit-backdrop-filter': glass, 'backdrop-filter': glass });
  [after, ...chips].forEach(item => hold(item, NO_FILL_OF_ITS_OWN));
  const move = pill.animate(pillFrames(from, to, radius), { duration: GLIDE_MS, easing: GLIDE_EASE, fill: 'both' });
  const ink = (item, start, end) => item.animate([{ color: start }, { color: end }], { duration: GLIDE_MS / 2, easing: 'ease-out' });
  const inks = [ink(after, quiet, color), ink(before, color, quiet)];
  const run = { from, to, move, end: () => {
    if (row._movoPill !== run) return;
    row._movoPill = null;
    restore();
    [move, ...inks].forEach(animation => animation.cancel());
  } };
  row._movoPill = run;
  move.onfinish = run.end;
}

/**
 * Ref for a row of buttons with one choice. The pill glides when `value`, the choice itself, changes. The chosen
 * button carries `aria-pressed`, `aria-selected`, `aria-checked` or a `selected` / `active` class.
 */
export function usePillGlide(value) {
  const row = useRef(null);
  const last = useRef(null);
  useLayoutEffect(() => {
    const chosen = chosenIn(row.current);
    const before = last.current;
    last.current = chosen || null;
    if (chosen && before && chosen !== before) glide(row.current, before, chosen);
  }, [value]);
  useLayoutEffect(() => { const node = row.current; return () => { stop(node); }; }, []);
  return row;
}

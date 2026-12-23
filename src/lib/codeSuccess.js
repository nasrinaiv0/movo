import { canAnimate } from './motion';

/*
 * The success moment after an emailed code is accepted (owner, 2026-12-23): the boxes gather into one circle and a
 * check appears. It floats above the page in its own layer because MOVO swaps the sign-in page for the opening
 * screen at the instant the account changes. It never delays that change, takes no taps and removes itself.
 */
const MOVING_MS = 900;
const STILL_MS = 700;
const SVG = 'http://www.w3.org/2000/svg';

/** Read where the boxes are, and their colours, while the field is still on the page. */
export function readCodeBoxes(field) {
  const boxes = Array.from(field?.querySelectorAll('.auth-otp-box') || [], box => {
    const { left, top, width, height } = box.getBoundingClientRect();
    return { left, top, width, height };
  });
  if (!boxes.length) return null;
  const style = getComputedStyle(field);
  return { boxes, accent: style.getPropertyValue('--accent').trim(), ink: style.getPropertyValue('--on-accent').trim() };
}

function checkMark() {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', 'M6.5 12.5l3.7 3.7 7.3-8');
  svg.appendChild(path);
  return svg;
}

const px = value => `${Math.round(value * 100) / 100}px`;

export function celebrateCode(snapshot) {
  if (!snapshot || typeof document === 'undefined') return;
  const { boxes, accent, ink } = snapshot;
  const still = !canAnimate();
  const last = boxes[boxes.length - 1];
  const middle = (boxes[0].left + last.left + last.width) / 2;

  document.querySelector('.code-success')?.remove();
  const layer = document.createElement('div');
  layer.className = still ? 'code-success is-still' : 'code-success';
  layer.setAttribute('aria-hidden', 'true');
  if (accent) layer.style.setProperty('--accent', accent);
  if (ink) layer.style.setProperty('--on-accent', ink);
  layer.style.setProperty('--x', px(middle));
  layer.style.setProperty('--y', px(boxes[0].top + boxes[0].height / 2));

  if (!still) boxes.forEach((box, index) => {
    const piece = document.createElement('i');
    piece.style.left = px(box.left); piece.style.top = px(box.top);
    piece.style.width = px(box.width); piece.style.height = px(box.height);
    piece.style.setProperty('--to', px(middle - box.left - box.width / 2));
    piece.style.setProperty('--i', String(index));
    layer.appendChild(piece);
  });
  const badge = document.createElement('b');
  badge.appendChild(checkMark());
  layer.appendChild(badge);
  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), still ? STILL_MS : MOVING_MS);
}

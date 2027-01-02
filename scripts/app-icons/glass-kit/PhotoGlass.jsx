import React, { useEffect, useRef } from 'react';
import { material } from './GlassSurface';

const size = 1024;
const clamp = (x, max = 1) => Math.max(0, Math.min(x, max));

// Distances in the same 1024-unit artboard as the four paths in Wallet.jsx.
function box(dx, dy, width, height, radius) {
  const u = Math.abs(dx) - width + radius;
  const v = Math.abs(dy) - height + radius;
  // A slightly flatter arc follows the original logo's continuous corners.
  const power = 2.38;
  const corner = (Math.max(u, 0) ** power + Math.max(v, 0) ** power) ** (1 / power);
  return corner + Math.min(Math.max(u, v), 0) - radius;
}
const snap = (x, y) => Math.hypot(x - 754, y - 661) - 36;
const strap = (x, y) => box(x - 797, y - 661, 143, 86, 86);
const body = (x, y) => box(x - 512, y - 512, 399, 321, 156);
const fold = (x, y) => Math.max(body(x,y), box(x - 512, y - 319, 399, 200, 43),
  ((452 - y) * 185 - Math.abs(x - 512) * 261) / Math.hypot(185,261));

function surface(width = size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = width;
  return canvas.getContext('2d', { willReadFrequently: true });
}

// Slide a box across each row and transpose into the next buffer. Doing this
// twice blurs both axes without relying on WebKit's canvas filter support.
function blurRows(source, result, radius) {
  const width = 2 * radius + 1;
  for (let y = 0; y < size; y++) {
    const row = y * size;
    let sum = source[row] * (radius + 1);
    for (let x = 1; x <= radius; x++) sum += source[row + x];
    for (let x = 0; x < size; x++) {
      result[x * size + y] = sum / width;
      sum += source[row + Math.min(size - 1, x + radius + 1)]
        - source[row + Math.max(0, x - radius)];
    }
  }
}

function frost(pixels, sigma) {
  const result = new Uint8ClampedArray(pixels.length);
  const channel = new Float32Array(size * size);
  const temp = new Float32Array(channel.length);
  // Three separable box blurs approximate a Gaussian at full resolution.
  const radius = Math.max(1, Math.round(sigma - .5));
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < channel.length; i++) channel[i] = pixels[i * 4 + c];
    for (let pass = 0; pass < 3; pass++) {
      blurRows(channel, temp, radius);
      blurRows(temp, channel, radius);
    }
    for (let i = 0; i < channel.length; i++) result[i * 4 + c] = channel[i];
  }
  return result;
}

function render(canvas, photo, art, enabled) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const side = Math.min(photo.naturalWidth, photo.naturalHeight);
  ctx.fillStyle = '#272728';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(photo, (photo.naturalWidth-side)/2, (photo.naturalHeight-side)/2,
    side, side, 0, 0, size, size);
  if (!enabled) {
    ctx.drawImage(art, 0, 0, size, size);
    return;
  }
  const pane = surface();
  pane.drawImage(art, 0, 0, size, size);
  const glass = pane.getImageData(0, 0, size, size).data;
  const output = ctx.getImageData(0, 0, size, size);
  const blurred = frost(output.data, material.frost * 1.7);
  const focused = frost(output.data, material.frost * .34);
  const light = material.lightAngle * Math.PI / 180;
  const lx = Math.sin(light), ly = -Math.cos(light);
  for (let i = 0; i < glass.length; i += 4) {
    const alpha = glass[i + 3] / 255;
    if (!alpha) continue;
    const x = i / 4 % size, y = Math.floor(i / 4 / size);
    const u0 = x + .5, v0 = y + .5;
    // Keep the normal on one pane. Crossing to the next pane during a
    // derivative creates stray bright pixels along the clasp and snap.
    const edge = snap(u0,v0) <= 0 ? snap : strap(u0,v0) <= 0 ? strap : fold(u0,v0) <= 0 ? fold : body;
    const distance = edge(u0, v0);
    const curve = clamp(1 + distance / material.depth) * clamp(-distance / 1.5);
    let dx = 0, dy = 0;
    if (curve > 0) {
      dx = edge(x + 1, v0) - edge(x, v0);
      dy = edge(u0, y + 1) - edge(u0, y);
      const length = Math.max(.001, Math.hypot(dx, dy));
      dx /= length;
      dy /= length;
    }
    const bend = material.refraction * material.depth * 1.75 * curve ** 2;
    const u = clamp(Math.round(x - bend * dx), size - 1);
    const v = clamp(Math.round(y - bend * dy), size - 1);
    const j = (u + size * v) * 4;
    const facing = dx * lx + dy * ly;
    const lightness = curve ** 2 * (24 * material.shine * facing + 6);
    // Only the glass transmits a blurred and displaced view. Keep the photo
    // sharp outside and fade into the transparent antialiasing at the silhouette.
    const coverage = clamp(alpha * 6);
    for (let c = 0; c < 3; c++) {
      const bent = blurred[j+c] + (focused[j+c] - blurred[j+c]) * curve * .74;
      const under = output.data[i+c] * (1 - coverage) + (bent + lightness) * coverage;
      output.data[i+c] = under * (1 - alpha) + glass[i+c] * alpha;
    }
  }
  ctx.putImageData(output, 0, 0);
}

// Local photos never leave the browser. Repaint on an explicit change only.
export default function PhotoGlass({ photo, art, enabled, onError }) {
  const ref = useRef(null);
  useEffect(() => {
    let active = true;
    const images = [photo, art].map(src => Object.assign(new Image(), { src }));
    Promise.all(images.map(img => img.decode())).then(() => {
      if (active) render(ref.current, images[0], images[1], enabled);
    }).catch(() => { if (active) onError(); });
    return () => { active = false; };
  }, [photo, art, enabled, onError]);
  return <canvas ref={ref} width={size} height={size} role="img" aria-label="Wallet over photo" />;
}

import {
  CanvasTexture, DirectionalLight, ExtrudeGeometry, Group, HemisphereLight,
  Mesh, MeshStandardMaterial, OrthographicCamera, Scene, Shape, SRGBColorSpace, WebGLRenderer,
} from 'three';
import { MARK_PATHS } from '../components/MovoLogo';

// The welcome cards are at most 258 CSS px wide, so 800 device px covers 3x screens without oversizing the buffer.
const MAX_DENSITY = 3;
const MAX_RENDER_WIDTH = 800;

/** Drawing-buffer width for a host of `cssWidth` px on a screen of `density` (devicePixelRatio). */
export function jadeRenderWidth(cssWidth, density) {
  return Math.round(Math.min(cssWidth * Math.min(MAX_DENSITY, Math.max(1.5, density || 1)), MAX_RENDER_WIDTH));
}

// All coordinates are illustration units. No account, card or profile data enters a texture.
function faceTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 408;
  const ctx = canvas.getContext('2d');
  ctx.scale(4, 4);
  ctx.fillStyle = '#075342';
  ctx.fillRect(0, 0, 160, 102);
  // Engraved curves with a narrow champagne edge.
  for (let i = 0; i < 20; i++) {
    const d = i * 4.7;
    ctx.beginPath();
    ctx.moveTo(27 + d, 104);
    ctx.bezierCurveTo(97 + d, 76 - i * 2, 35 + d, 20 + i * 2, 100 + d, -2);
    ctx.strokeStyle = i === 4 || i === 17 ? '#ead291' : '#8dd9be';
    ctx.globalAlpha = i === 4 || i === 17 ? .84 : .43;
    ctx.lineWidth = i === 4 ? .95 : .6;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.translate(12, 10);
  ctx.scale(.215, .215);
  for (const [key, color] of Object.entries({ body: '#d1dcd5', flapLeft: '#ffffff', flapRight: '#e2f0e9', clasp: '#ffffff' })) {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(MARK_PATHS[key]));
  }
  ctx.restore();
  ctx.fillStyle = '#ffdc99';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(17 + i * 9, 84, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px Arial, sans-serif';
  ctx.fillText('MOVO', 111, 87);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

function plate(width, height, radius, bevel) {
  const w = width / 2, h = height / 2, shape = new Shape();
  shape.moveTo(-w + radius, -h);
  shape.lineTo(w - radius, -h);
  shape.quadraticCurveTo(w, -h, w, -h + radius);
  shape.lineTo(w, h - radius);
  shape.quadraticCurveTo(w, h, w - radius, h);
  shape.lineTo(-w + radius, h);
  shape.quadraticCurveTo(-w, h, -w, h - radius);
  shape.lineTo(-w, -h + radius);
  shape.quadraticCurveTo(-w, -h, -w + radius, -h);
  const geometry = new ExtrudeGeometry(shape, { depth: bevel, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 8 });
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / width + .5, position.getY(i) / height + .5);
  return geometry;
}

export function mountJadeScene(host, onFailure) {
  const canvas = document.createElement('canvas');
  const options = { antialias: true, alpha: true, powerPreference: 'low-power' };
  const context = canvas.getContext('webgl2', options);
  if (!context) throw new Error('WebGL unavailable');
  const renderer = new WebGLRenderer({ canvas, context, ...options });
  const scene = new Scene();
  const camera = new OrthographicCamera(-120, 120, 90, -90, 1, 600);
  camera.position.z = 350;
  const front = new Group();
  const back = new Group();
  const key = new DirectionalLight(0xfff5dd, 2.35);
  const rim = new DirectionalLight(0xcbfff4, 1.4);
  rim.position.set(3, -1, 1);
  scene.add(front, back, key, rim, new HemisphereLight(0xfffcf5, 0xc1e7dc, 1.35));
  const resources = new Set();
  const keep = obj => { resources.add(obj); return obj; };
  const finish = (color, metalness, roughness, map = null) => keep(new MeshStandardMaterial({ color, metalness, roughness, map }));
  const pointer = host.closest('.intro-art') || host;
  let active = false, frame = 0, elapsed = 0, last = 0;
  let x = 0, y = 0, toX = 0, toY = 0;
  const request = () => { if (active && !frame) frame = requestAnimationFrame(draw); };
  function resize() {
    // Match the screen's density (up to 3x) so the cards are as sharp as the vector UI around them.
    const width = jadeRenderWidth(host.clientWidth, window.devicePixelRatio);
    if (width < 1) return;
    renderer.setSize(width, Math.round(width * .75), false);
    request();
  }
  function draw(now) {
    frame = 0;
    if (!active) return;
    const dt = last ? now - last : 16;
    last = now;
    elapsed += dt;
    const start = Math.max(0, 1 - elapsed / 760) ** 3;
    const damp = 1 - Math.exp(-dt / 82);
    x += (toX - x) * damp;
    y += (toY - y) * damp;
    front.position.set(-6 - start * 8, -6 - start * 9, 4);
    front.rotation.set(.11 + y * .16 - start * .36, -.16 + x * .24 + start * .56, .19 + start * .12 - x * .035);
    back.position.set(7 - start * 10, 10 - start * 15, -24);
    back.rotation.set(.07 + y * .09, -.11 + x * .14, -.065 + start * .22);
    key.position.set(-1.3 + x + start * 3, 1.8 - y, 2.6);
    try { renderer.render(scene, camera); } catch { onFailure(); return; }
    host.classList.add('jade-ready');
    if (start || Math.abs(x - toX) + Math.abs(y - toY) > .001) request();
    else last = 0;
  }
  function tilt(event) {
    if (!active) return;
    const bounds = pointer.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const axis = fraction => Math.max(-1, Math.min(1, 2 * fraction - 1));
    toX = axis((event.clientX - bounds.left) / bounds.width);
    toY = axis((event.clientY - bounds.top) / bounds.height);
    request();
  }
  function release(event) { if (event.pointerType === 'touch') reset(); }
  function reset() { toX = toY = 0; request(); }
  function setActive(value) {
    if (active === value) return;
    active = value;
    if (active) request();
    else { cancelAnimationFrame(frame); frame = last = toX = toY = 0; }
  }
  const size = window.ResizeObserver && new ResizeObserver(resize);
  function dispose() {
    setActive(false);
    pointer.removeEventListener('pointermove', tilt);
    pointer.removeEventListener('pointerdown', tilt);
    pointer.removeEventListener('pointerup', release);
    pointer.removeEventListener('pointercancel', reset);
    pointer.removeEventListener('pointerleave', reset);
    canvas.removeEventListener('webglcontextlost', onFailure);
    size?.disconnect();
    resources.forEach(obj => obj.dispose());
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }
  try {
    const body = keep(plate(160, 102, 14, 1.05));
    const foil = finish(0xffde97, .52, .32);
    const edge = finish(0x8bb59d, .36, .37);
    back.add(new Mesh(body, [finish(0x94c6b1, .12, .55), edge]));
    front.add(new Mesh(body, [finish(0xffffff, .16, .38, keep(faceTexture())), edge]));
    const chip = new Mesh(keep(plate(23, 17, 3.5, .36)), foil);
    chip.position.set(-54, -3, 2.3);
    front.add(chip);
    const contact = keep(plate(6.6, 4.8, 1, .15));
    const gold = finish(0xffecb4, .35, .3);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const pad = new Mesh(contact, gold);
      pad.position.set(i * 7.45, j * 5.55, .8);
      chip.add(pad);
    }
    canvas.addEventListener('webglcontextlost', onFailure);
    pointer.addEventListener('pointermove', tilt, { passive: true });
    pointer.addEventListener('pointerdown', tilt, { passive: true });
    pointer.addEventListener('pointerup', release);
    pointer.addEventListener('pointercancel', reset);
    pointer.addEventListener('pointerleave', reset);
    size?.observe(host);
    resize();
    host.appendChild(canvas);
    return { setActive, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}

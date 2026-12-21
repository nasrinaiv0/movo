import {
  CanvasTexture, DirectionalLight, ExtrudeGeometry, Group, HemisphereLight,
  Mesh, MeshStandardMaterial, OrthographicCamera, Scene, Shape, SRGBColorSpace, WebGLRenderer,
} from 'three';
import { MOVO_FACES } from './cardFaces';
import { WELCOME_CARDS } from './welcomeCards';

// The welcome cards are at most 258 CSS px wide, so 800 device px covers 3x screens without oversizing the buffer.
const MAX_DENSITY = 3;
const MAX_RENDER_WIDTH = 800;

/** Drawing-buffer width for a host of `cssWidth` px on a screen of `density` (devicePixelRatio). */
export function jadeRenderWidth(cssWidth, density) {
  return Math.round(Math.min(cssWidth * Math.min(MAX_DENSITY, Math.max(1.5, density || 1)), MAX_RENDER_WIDTH));
}

// SVG uploads can rasterize at the element's CSS size instead of its full
// texture size. Bake each print once, independent of the first visible face.
export function printCanvas(img) {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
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

export function mountJadeScene(host, onFailure, prints) {
  const canvas = document.createElement('canvas');
  const options = { antialias: true, alpha: true, powerPreference: 'low-power' };
  const context = canvas.getContext('webgl2', options);
  if (!context) throw new Error('WebGL unavailable');
  const renderer = new WebGLRenderer({ canvas, context, ...options });
  const scene = new Scene();
  const camera = new OrthographicCamera(-103, 103, 77.25, -77.25, 1, 600);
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
  let turn = 0;
  front.rotation.order = 'ZXY';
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
    const faceOn = Math.cos(turn);
    front.position.set(-4 - start * 4, -4 - start * 4 + (1 - faceOn) * 8, 12);
    front.rotation.set(.09 + y * .15 - start * .28, turn + faceOn * (-.10 + x * .19 + start * .35), .15 + start * .06 - x * .035);
    // Keep the back plate behind the entire sweep of the front card.
    back.position.set(6 - start * 8, 8 - start * 12, -100);
    back.rotation.set(.07 + y * .09, -.11 + x * .14, -.065 + start * .22);
    key.position.set(-1.3 + x + start * 3, 1.8 - y, 2.6);
    try { renderer.render(scene, camera); } catch { onFailure(); return; }
    if (!host.classList.contains('jade-ready')) host.classList.add('jade-ready');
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
    const textures = prints.map(img => {
      const texture = keep(new CanvasTexture(printCanvas(img)));
      texture.colorSpace = SRGBColorSpace;
      return texture;
    });
    const foil = finish(0xffde97, .52, .32);
    const edge = finish(0xe1b563, .36, .37);
    const print = finish(0xffffff, .06, .57, textures[0]);
    back.add(new Mesh(body, [finish(0x16483c, .17, .49), edge]));
    front.add(new Mesh(body, [print, edge]));
    const chip = new Mesh(keep(plate(21, 16, 3, .36)), foil);
    chip.position.set(-58.5, 4, 2.3);
    front.add(chip);
    const contact = keep(plate(5.95, 4.45, 1, .15));
    const pads = finish(0xffecb4, .35, .3);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const pad = new Mesh(contact, pads);
      pad.position.set(i * 6.75, j * 5.15, .8);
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
    function setPose(pose) {
      turn = pose.turn;
      if (print.map !== textures[pose.index]) {
        print.map = textures[pose.index];
        const finish = MOVO_FACES[WELCOME_CARDS[pose.index].name.toLowerCase()];
        edge.color.set(finish.c3);
        foil.color.set(finish.c3);
        pads.color.set(finish.c1);
      }
      request();
    }
    return { setActive, setPose, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}

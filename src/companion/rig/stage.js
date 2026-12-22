import {
  BackSide, BoxGeometry, CircleGeometry, Color, DirectionalLight, FrontSide, HemisphereLight, Mesh, MeshBasicMaterial, NeutralToneMapping,
  OrthographicCamera, PCFShadowMap, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, WebGLRenderer,
} from 'three';
import { makeSkin } from './mesh.js';
import { accessories } from './accessories.js';
import { glide } from './glide.js';
import { pacing } from './pacing.js';
import { pose } from './pose.js';

export { loadLight } from './light.js';

function light(tint, intensity, x, y, z) {
  const source = new DirectionalLight(tint, intensity);
  source.position.set(x, y, z);
  return source;
}
function softShadow() {
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { strength: { value: .25 } },
    vertexShader: 'varying vec2 spot; void main(){ spot=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 spot; uniform float strength; void main(){ gl_FragColor=vec4(.15,.08,.075,strength*pow(max(0.,1.-dot(spot,spot)),2.)); }',
  });
  const shadow = new Mesh(new CircleGeometry(1, 36), material);
  shadow.position.set(0, 2, -38);
  shadow.scale.set(69, 10, 1);
  return shadow;
}

// A small photo studio for reflections: a warm room, one very large softbox, a cool side panel and a bounce card.
function studio(renderer) {
  const room = new Scene();
  const panel = (geometry, color, strength, x, y, z, side) => {
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ color: new Color(color).multiplyScalar(strength), side: side ?? FrontSide }));
    mesh.position.set(x, y, z);
    if (!side) mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  panel(new SphereGeometry(20, 24, 16), 0xe9dfd4, .55, 0, 0, 0, BackSide);
  panel(new BoxGeometry(12, 12, .1), 0xfff6ea, 3.4, -6, 9, 10);
  panel(new BoxGeometry(5, 9, .1), 0xeaf3ff, 1.8, 11, 4, 5);
  panel(new BoxGeometry(12, 5, .1), 0xffe6cc, 1.4, 1, -9, 7);
  panel(new BoxGeometry(5, 8, .1), 0xffffff, 2.4, 7, 8, -11);
  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(room, .035);
  generator.dispose();
  room.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  return target;
}

// Seconds into a gesture at which its pose is fully formed.
const SETTLED = 1.1;

export function portrait(renderer, sign, config = {}) {
  const scene = new Scene();
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const room = studio(renderer);
  scene.environment = room.texture;
  scene.environmentIntensity = .34;
  const camera = new OrthographicCamera(-113, 113, 215, -11, .1, 1200);
  camera.position.z = 500;
  const rig = makeSkin(sign, config);
  const shadow = softShadow();
  const props = accessories(scene, sign, rig);
  const rim = light(0xffefd9, 1.05, 1, 2, -2);
  const fill = light(0xeef4ff, .85, 2.4, .4, 2);
  const key = light(0xfff8f0, 1.62, -190, 390, 330);
  key.target.position.set(0, 95, 0);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(config.low ? 512 : 1024);
  key.shadow.radius = 5;
  key.shadow.bias = -.0012;
  key.shadow.normalBias = 1.6;
  Object.assign(key.shadow.camera, { left: -135, right: 135, top: 135, bottom: -135, near: 60, far: 900 });
  rig.mesh.add(rig.coat);
  scene.add(shadow, rig.mesh, key, key.target, fill, rim, new HemisphereLight(0xfffcf9, 0xf0dcd0, 2.3));
  const start = rig.mesh.rotation;
  const change = glide(rig.bones, rig.lids);
  return {
    rig,
    draw(action, t, x = 0, y = 0, entrance = true, turn = .12) {
      change.watch(action, t);
      pose(rig, action, t, x, y, entrance);
      change.apply();
      start.y = turn;
      const burst = action === 'upgrade' || action === 'celebrate';
      rim.intensity = burst ? 1.05 + .9 * Math.sin(Math.PI * Math.min(1, t / 1.8)) : 1.05;
      shadow.position.x = rig.bones.Chest.rotation.z * -38;
      shadow.scale.x = (rig.actors.length === 2 ? 105 : 69) * rig.bones.Chest.scale.x;
      shadow.material.uniforms.strength.value = sign === 'pisces' ? .125 : .28;
      props.apply(action, t);
      renderer.render(scene, camera);
    },
    dispose() { props.dispose(); rig.dispose(); room.dispose(); key.dispose(); shadow.material.dispose(); shadow.geometry.dispose(); },
  };
}

// Detail steps down, and stays down, on a device that cannot keep up. 0 is full quality.
const GRADES = [{ sharp: 1.5, fur: 1 }, { sharp: 1.1, fur: .65 }, { sharp: .85, fur: .42 }];
let grade = 0;
const FLAGS = { alpha: true, antialias: true, powerPreference: 'low-power' };
const smallDevice = () => navigator.deviceMemory <= 3;
// Fur needs more than one sample per screen pixel, so small mascots are drawn larger and scaled down.
const sideFor = (width, at = GRADES[grade]) => Math.round(Math.max(64, Math.min(1024, width * Math.max(2, Math.min(3, window.devicePixelRatio || 2)) * at.sharp)));
const layersFor = (side, at = GRADES[grade]) => Math.min(20, 8 + side / 80) * at.fur;

// A plain copy of the current picture. It needs no graphics context, so it can stay on screen after the stage closes.
function copyOf(canvas) {
  const photo = document.createElement('canvas');
  photo.width = photo.height = canvas.width;
  photo.getContext('2d').drawImage(canvas, 0, 0);
  return photo;
}

// One settled picture for reduced motion, a paused mascot or low power: no loop and no context left open.
export function photograph(width, sign, options, action, rtl) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', FLAGS);
  if (!context) return null;
  const renderer = new WebGLRenderer({ ...FLAGS, canvas, context });
  let actor;
  try {
    // A single picture can afford full detail on any device.
    const side = sideFor(width, GRADES[0]);
    renderer.setClearColor(new Color(0x000000), 0);
    renderer.setSize(side, side, false);
    renderer.debug.onShaderError = () => { throw new Error('unsupported_shader'); };
    actor = portrait(renderer, sign, { ...options, low: smallDevice() });
    actor.rig.layers(layersFor(side, GRADES[0]));
    actor.draw(action, SETTLED, rtl ? -.28 : .28, .13, false, rtl ? -.12 : .12);
    return copyOf(canvas);
  } finally {
    actor?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

export function mountStage(node, sign, options, current, onFailure) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', FLAGS);
  if (!context) throw new Error('no_acceleration');
  let frame = 0, actor, renderer, resizeObserver;
  let last = 0, elapsed = 0, x = 0, y = 0, previous, entering = true, disposed = false;
  let tick = 0, drawn = 0, drew = false;
  const pace = pacing();
  const dispose = broken => {
    if (disposed) return null;
    disposed = true;
    let photo = null;
    if (previous !== undefined && broken !== true && !context.isContextLost()) {
      try { actor.draw(current.current.action, elapsed, x, y, false, current.current.rtl ? -.12 : .12); photo = copyOf(canvas); } catch { photo = null; }
    }
    cancelAnimationFrame(frame);
    resizeObserver?.disconnect();
    canvas.removeEventListener('webglcontextlost', fail);
    canvas.remove();
    actor?.dispose();
    renderer?.dispose();
    renderer?.forceContextLoss();
    return photo;
  };
  function fail() { dispose(true); onFailure(); }
  // Even the lightest version is too much here: keep the last picture and stop drawing.
  function finish() { onFailure('slow', dispose()); }
  try {
    renderer = new WebGLRenderer({ ...FLAGS, canvas, context });
    renderer.setClearColor(new Color(0x000000), 0);
    const resize = () => {
      const side = sideFor(node.clientWidth);
      if (canvas.width === side && drawn) return;
      renderer.setSize(side, side, false);
      actor.rig.layers(layersFor(side));
      // Resizing clears the canvas, so paint it again before the browser shows it.
      if (previous !== undefined) actor.draw(current.current.action, elapsed, x, y, entering, current.current.rtl ? -.12 : .12);
    };
    actor = portrait(renderer, sign, { ...options, low: smallDevice() });
    resize();
    renderer.debug.onShaderError = () => { throw new Error('unsupported_shader'); };
    const draw = now => {
      if (disposed) return;
      const { action, pointer, restart, rtl } = current.current;
      // The callback after a drawn frame arrives late when that frame was too heavy. The first two include setup.
      const verdict = tick && drawn > 2 ? pace.add(now - tick, drew) : 'fine';
      drew = false;
      if (verdict === 'slow') {
        if (grade === GRADES.length - 1) { finish(); return; }
        grade++;
        resize();
      }
      tick = now;
      const id = action + restart;
      const delta = last ? Math.max(0, Math.min(.067, (now - last) / 1000)) : 0;
      // Resting characters update at 24 Hz. Short gestures follow the display.
      if (id === previous && elapsed > 2 && !pointer && !['speaking','dancing'].includes(action) && delta < .039) {
        frame = requestAnimationFrame(draw); return;
      }
      last = now;
      if (previous !== undefined && id !== previous) entering = false;
      elapsed = id === previous ? elapsed + delta : 0;
      const response = 1 - Math.exp(-delta * 11);
      x += ((pointer?.x ?? (rtl ? -.28 : .28)) - x) * response;
      y += ((pointer?.y ?? .13) - y) * response;
      try { actor.draw(action, elapsed, x, y, entering, rtl ? -.12 : .12); }
      catch { fail(); return; }
      drawn++;
      drew = true;
      previous = id;
      frame = requestAnimationFrame(draw);
    };
    canvas.addEventListener('webglcontextlost', fail);
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(node);
    }
    draw(performance.now());
    if (!disposed) node.replaceChildren(canvas);
    return dispose;
  } catch (error) { dispose(true); throw error; }
}

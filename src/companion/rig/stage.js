import {
  CircleGeometry, Color, DirectionalLight, HemisphereLight, Mesh, OrthographicCamera,
  Scene, ShaderMaterial, WebGLRenderer,
} from 'three';
import { makeSkin } from './mesh.js';
import { accessories } from './accessories.js';
import { pose } from './pose.js';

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

export function portrait(renderer, sign, config = {}) {
  const scene = new Scene();
  const camera = new OrthographicCamera(-113, 113, 215, -11, .1, 1200);
  camera.position.z = 500;
  const rig = makeSkin(sign, config);
  const shadow = softShadow();
  const props = accessories(scene, sign, rig);
  const rim = light(0xffebc9, 2.35, 1, 2, -2);
  const fill = light(0xe6f5ff, .68, 2, .1, 2);
  const key = light(0xfff5ea, 2.0, -2, 3.2, 3.5);
  scene.add(shadow, rig.mesh, key, fill, rim, new HemisphereLight(0xfffafa, 0xf3ccbc, 1.57));
  const start = rig.mesh.rotation;
  return {
    rig,
    draw(action, t, x = 0, y = 0, entrance = true, turn = .12) {
      pose(rig, action, t, x, y, entrance);
      start.y = turn;
      const burst = action === 'upgrade' || action === 'celebrate';
      rim.intensity = burst ? 2.35 + 2.6 * Math.sin(Math.PI * Math.min(1, t / 1.8)) : 2.35;
      shadow.position.x = rig.bones.Chest.rotation.z * -38;
      shadow.scale.x = (rig.actors.length === 2 ? 105 : 69) * rig.bones.Chest.scale.x;
      shadow.material.uniforms.strength.value = sign === 'pisces' ? .125 : .28;
      props.apply(action, t);
      renderer.render(scene, camera);
    },
    dispose() { props.dispose(); rig.dispose(); shadow.material.dispose(); shadow.geometry.dispose(); },
  };
}

export function mountStage(node, sign, options, current, onFailure) {
  const canvas = document.createElement('canvas');
  const flags = { alpha: true, antialias: true, powerPreference: 'low-power' };
  const context = canvas.getContext('webgl2', flags);
  if (!context) throw new Error('no_acceleration');
  let frame = 0, actor, renderer, resizeObserver;
  let last = 0, elapsed = 0, x = 0, y = 0, previous, entering = true, disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    resizeObserver?.disconnect();
    canvas.removeEventListener('webglcontextlost', fail);
    canvas.remove();
    actor?.dispose();
    renderer?.dispose();
    renderer?.forceContextLoss();
  };
  function fail() { dispose(); onFailure(); }
  try {
    renderer = new WebGLRenderer({ ...flags, canvas, context });
    renderer.setClearColor(new Color(0x000000), 0);
    const resize = () => {
      const side = Math.max(64, Math.min(512, Math.ceil(node.clientWidth * Math.min(2.5, window.devicePixelRatio || 1.5))));
      if (canvas.width !== side) renderer.setSize(side, side, false);
    };
    resize();
    const low = node.clientWidth < 138 || navigator.deviceMemory <= 3;
    actor = portrait(renderer, sign, { ...options, low });
    renderer.debug.onShaderError = () => { throw new Error('unsupported_shader'); };
    const draw = now => {
      if (disposed) return;
      const { action, pointer, restart, rtl } = current.current;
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
      previous = id;
      frame = requestAnimationFrame(draw);
    };
    canvas.addEventListener('webglcontextlost', fail);
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(node);
    }
    draw(performance.now());
    if (!disposed) node.appendChild(canvas);
    return dispose;
  } catch (error) { dispose(); throw error; }
}

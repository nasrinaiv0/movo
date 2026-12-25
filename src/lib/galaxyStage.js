import { engine } from './galaxyEngine.generated';

const FEET = 488;               // the ground in every pose
const MAX_DENSITY = 3;
const CORNER = 32;              // bytes: place, picture place, colour

let compiled;
/** One compiled engine for the whole visit, a new instance of it for each stage. */
const open = async () => {
  compiled = compiled || WebAssembly.compile(Uint8Array.from(atob(engine), c => c.charCodeAt(0)));
  return (await WebAssembly.instantiate(await compiled)).exports;
};

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

/** The numbers of a character in the order of `Character` in motion-engine/galaxy.cpp. */
export function traits(rig, sheet, parts, colours) {
  return [
    sheet.width, sheet.height, parts.width, parts.height,
    ...rig.watch, ...rig.head, rig.feet, FEET,
    ...rig.front, ...rig.leg, ...rig.hips[0], ...rig.hips[1], ...rig.joint, rig.sole, rig.heel, rig.toe, rig.thick,
    ...rgb(colours.speck), ...rgb(colours.second), ...rgb(colours.ink),
  ];
}

const CORNERS = `
attribute vec2 place; attribute vec2 spot; attribute vec4 colour; uniform vec2 size;
varying vec2 at; varying vec4 tint;
void main() { at = spot; tint = colour; gl_Position = vec4(place.x / size.x * 2. - 1., 1. - place.y / size.y * 2., 0., 1.); }`;
// A corner without a picture place is plain colour: the plane, its trail and the shadow.
const PIXELS = `
precision mediump float; varying vec2 at; varying vec4 tint; uniform sampler2D picture;
void main() { gl_FragColor = mix(texture2D(picture, at), vec4(1.), step(at.x, -.5)) * tint; }`;

function program(gl) {
  const made = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, CORNERS], [gl.FRAGMENT_SHADER, PIXELS]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
  }
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error('galaxy stage: ' + gl.getProgramInfoLog(made));
  return made;
}

/** A picture at every smaller size as well, so that it stays smooth on a screen of any density. */
function picture(gl, image) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

/**
 * Prepares one character on a canvas. `begin` sets the stage in CSS pixels, `draw` shows a moment of the chase and returns
 * where a hat has to go, `close` gives the memory back. Fails when the device has no WebAssembly or WebGL 2.
 */
export async function openGalaxyStage(canvas, { rig, sheet, parts, colours }) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, depth: false, premultipliedAlpha: true, powerPreference: 'low-power' });
  if (!gl) throw new Error('WebGL unavailable');
  const motion = await open();
  const memory = motion.memory.buffer;
  new Float32Array(memory, motion.traits(), 64).set(traits(rig, sheet, parts, colours));
  const facts = new Float32Array(memory, motion.facts(), 16);
  const corners = motion.corners(), order = motion.order();

  const shader = program(gl);
  gl.useProgram(shader);
  const pictures = [picture(gl, sheet), picture(gl, parts)];
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  [['place', 2, 0], ['spot', 2, 8], ['colour', 4, 16]].forEach(([name, count, offset]) => {
    const slot = gl.getAttribLocation(shader, name);
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, count, gl.FLOAT, false, CORNER, offset);
  });
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  return {
    facts,
    begin({ scene = 0, width, height, figure, rest, ground, room = 0, mirrored = false, density }) {
      const sharp = Math.min(MAX_DENSITY, density || 1);
      canvas.width = Math.round(width * sharp);
      canvas.height = Math.round(height * sharp);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(gl.getUniformLocation(shader, 'size'), width, height);
      motion.begin(scene, width, height, figure, rest, ground, room, mirrored ? -1 : 1);
    },
    draw(seconds) {
      const count = motion.frame(seconds);
      gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(memory, corners, facts[1] * CORNER), gl.STREAM_DRAW);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(memory, order, count), gl.STREAM_DRAW);
      gl.bindTexture(gl.TEXTURE_2D, pictures[facts[0]]);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    },
    close() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}

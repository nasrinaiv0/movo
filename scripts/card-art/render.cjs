'use strict';
/*
 * Draws MOVO's card pictures and Live loops (see scenes.glsl.js) into public/card-art.
 *   node scripts/card-art/render.cjs                 every picture and loop
 *   node scripts/card-art/render.cjs premium-01 ...  only these
 *   node scripts/card-art/render.cjs --draft <dir>   small pictures for a quick look
 *   --characters <dir>                               the companions photographed by characters.cjs, for characters-*
 *   --stills                                         pictures only, leaving the Live loops as they are
 * Needs Playwright's Chromium and ffmpeg. Look at the result, then run pin.cjs to record the new files.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const { COMMON, SCENES } = require('./scenes.glsl.js');

const ROOT = path.resolve(__dirname, '../..');
const OUT = path.join(ROOT, 'public/card-art');
const FULL = [1284, 810], THUMB = [428, 270], LIVE = [856, 540], LIVE_FRAMES = 192, LIVE_FPS = 24, SUPERSAMPLE = 2;

const page$ = async browser => {
  const page = await browser.newPage();
  await page.setContent('<canvas id="c"></canvas>');
  await page.evaluate(() => {
    const canvas = document.getElementById('c');
    const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
    const shader = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
    window.use = body => {
      const program = gl.createProgram();
      gl.attachShader(program, shader(gl.VERTEX_SHADER, '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
      gl.attachShader(program, shader(gl.FRAGMENT_SHADER, body));
      gl.linkProgram(program); if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)); gl.useProgram(program);
      const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(program, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      window.uni = Object.fromEntries(['uRes', 'uT', 'uOff'].map(name => [name, gl.getUniformLocation(program, name)]));
    };
    /* Drawn in tiles on a larger canvas, then averaged down, so edges are smooth and one tile never takes too long. */
    window.draw = (w, h, ss, t) => {
      const W = w * ss, H = h * ss, size = 428;
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      gl.uniform2f(uni.uRes, W, H); gl.uniform1f(uni.uT, t); gl.enable(gl.SCISSOR_TEST); gl.viewport(0, 0, W, H);
      for (let y = 0; y < H; y += size) for (let x = 0; x < W; x += size) { gl.scissor(x, y, size, size); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); }
      const out = document.createElement('canvas'); out.width = w; out.height = h;
      const c = out.getContext('2d'); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(canvas, 0, 0, w, h);
      return out.toDataURL('image/png').split(',')[1];
    };
    /* Stands a companion on its backdrop: cropped to what is drawn, right of centre, feet on the soft floor shadow. */
    window.place = async (backdrop, character) => {
      const load = data => new Promise((done, fail) => { const image = new Image(); image.onload = () => done(image); image.onerror = fail; image.src = 'data:image/png;base64,' + data; });
      const [back, figure] = [await load(backdrop), await load(character)];
      const probe = document.createElement('canvas'); probe.width = figure.width; probe.height = figure.height;
      const p = probe.getContext('2d'); p.drawImage(figure, 0, 0); const { data } = p.getImageData(0, 0, probe.width, probe.height);
      let [x0, y0, x1, y1] = [probe.width, probe.height, 0, 0];
      for (let i = 3; i < data.length; i += 4) if (data[i] > 8) { const at = (i - 3) / 4, x = at % probe.width, y = Math.floor(at / probe.width); x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
      const scale = Math.min(690 / (y1 - y0), 640 / (x1 - x0)), w = (x1 - x0) * scale, h = (y1 - y0) * scale;
      const out = document.createElement('canvas'); out.width = back.width; out.height = back.height;
      const c = out.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(back, 0, 0); c.drawImage(figure, x0, y0, x1 - x0, y1 - y0, 887 - w / 2, 772 - h, w, h);
      return out.toDataURL('image/png').split(',')[1];
    };
  });
  return page;
};
const fragment = code => `#version 300 es
${COMMON}
out vec4 outColor;
${code}
void main(){vec2 p=gl_FragCoord.xy/uRes.y;vec3 c=scene(p,uT);c=c/(1.+max(vec3(0.),c-.85)*.55);c=pow(clamp(c,0.,1.),vec3(1./2.2));c+=(h2(gl_FragCoord.xy*.731)-.5)/255.;outColor=vec4(c,1.);}`;
const encode = (png, file, [w, h], quality) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-vf', `scale=${w}:${h}:flags=lanczos`, '-c:v', 'libwebp', '-quality', String(quality), '-compression_level', '6', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:v', '+bitexact', file]);

async function main() {
  const args = process.argv.slice(2);
  const draft = args[0] === '--draft' ? args.splice(0, 2)[1] : '';
  const characters = args[0] === '--characters' ? args.splice(0, 2)[1] : '';
  const stills = args[0] === '--stills' && Boolean(args.shift());
  const names = args.length ? args : Object.keys(SCENES);
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'movo-card-art-'));
  fs.mkdirSync(draft || OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    for (const name of names) {
      const scene = SCENES[name]; if (!scene) throw Error('unknown picture ' + name);
      const started = Date.now(); const page = await page$(browser);
      await page.evaluate(code => window.use(code), fragment(scene.code));
      const shot = async (size, ss, t, file) => fs.writeFileSync(file, Buffer.from(await page.evaluate(([w, h, s, time]) => window.draw(w, h, s, time), [...size, ss, t]), 'base64'));
      if (draft) await shot(THUMB, 1, 0, path.join(draft, name + '.png'));
      else {
        const png = path.join(temp, name + '.png');
        await shot(FULL, SUPERSAMPLE, 0, png);
        if (scene.sign) {
          if (!characters) throw Error(name + ' needs --characters <dir> (see characters.cjs)');
          const read = file => fs.readFileSync(file).toString('base64');
          fs.writeFileSync(png, Buffer.from(await page.evaluate(([a, b]) => window.place(a, b), [read(png), read(path.join(characters, scene.sign + '.png'))]), 'base64'));
        }
        encode(png, path.join(OUT, name + '.webp'), FULL, 93); encode(png, path.join(OUT, name + '-t.webp'), THUMB, 88);
        if (scene.live && !stills) {
          const frames = path.join(temp, name); fs.mkdirSync(frames);
          for (let i = 0; i < LIVE_FRAMES; i += 1) await shot(LIVE, 1, i / LIVE_FRAMES, path.join(frames, String(i).padStart(4, '0') + '.png'));
          execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(LIVE_FPS), '-i', path.join(frames, '%04d.png'), '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '25', '-pix_fmt', 'yuv420p', '-threads', '1', '-movflags', '+faststart', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-an', path.join(OUT, name + '.mp4')]);
          fs.rmSync(frames, { recursive: true });
        }
      }
      await page.close(); console.log(name, ((Date.now() - started) / 1000).toFixed(1) + 's');
    }
  } finally { await browser.close(); fs.rmSync(temp, { recursive: true, force: true }); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });

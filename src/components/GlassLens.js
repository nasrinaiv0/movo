import React, { useEffect, useRef, useState } from 'react';
import AriesMascot from './AriesMascot';
import { ariesDocument } from '../lib/ariesArt';
import { canAnimate } from '../lib/motion';
import './GlassLens.css';

/*
 * The welcome lens (owner, 2026-12-04): a drop of liquid glass drifts slowly over a calm field of money things
 * (cards, coins, receipts, a sprout, charts) around Aries, bending what lies beneath it. Original work for MOVO:
 * every shape is drawn here in code and Aries comes from lib/ariesArt.js; no image files, no third-party art.
 *
 *  - WebGL draws the lens: the field is painted once into a texture, and one pass bends it through a glass dome
 *    (stronger at the rim, a little magnified at the centre, a faint colour split at the edge), then lays a thin rim
 *    light, an upper sheen, a soft caustic and a shadow over it.
 *  - Motion is calm: one slow drift, no bounce. It pauses off screen and in the background. Reduced motion shows the
 *    lens at rest. Without WebGL (and in tests) a static CSS version stands in.
 */

export const LENS = { radius: 0.27, drift: 0.2, periodX: 17000, periodY: 12000 };

/** Where the lens sits at time `ms` (pure, unit-tested): a slow Lissajous drift around the stage centre. */
export function lensAt(ms, w, h, still = false) {
  const r = Math.max(24, Math.min(w, h) * LENS.radius);
  if (still) return { x: w / 2, y: h / 2, r };
  const ax = Math.max(0, w / 2 - r * 1.05) * (LENS.drift / 0.2) * 0.62;
  const ay = Math.max(0, h / 2 - r * 1.05) * (LENS.drift / 0.2) * 0.5;
  return {
    x: w / 2 + ax * Math.sin((2 * Math.PI * ms) / LENS.periodX),
    y: h / 2 + ay * Math.sin((2 * Math.PI * ms) / LENS.periodY),
    r,
  };
}

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LIGHT = { top: '#eef7f2', bottom: '#f6f7fb', ink: 'rgba(30,40,80,.14)', paper: '#ffffff', line: '#d9dde8' };
const DARK = { top: '#121a24', bottom: '#191d2b', ink: 'rgba(0,0,0,.42)', paper: '#2a2f40', line: '#3b4157' };
const GLYPHS = ['card', 'coin', 'receipt', 'bars', 'sprout', 'pie', 'calendar', 'spark'];

function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function glyph(ctx, kind, s, accent, pal) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  switch (kind) {
    case 'card': {
      rounded(ctx, -s * 0.8, -s * 0.5, s * 1.6, s, s * 0.14); ctx.fillStyle = accent; ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.22)'; rounded(ctx, -s * 0.8, -s * 0.5, s * 1.6, s * 0.34, s * 0.14); ctx.fill();
      ctx.fillStyle = '#f3d27a'; rounded(ctx, -s * 0.56, -s * 0.12, s * 0.34, s * 0.26, s * 0.06); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.7)'; rounded(ctx, -s * 0.56, s * 0.24, s * 0.9, s * 0.08, s * 0.04); ctx.fill();
      break;
    }
    case 'coin': {
      const g = ctx.createRadialGradient(-s * 0.2, -s * 0.25, s * 0.1, 0, 0, s * 0.62);
      g.addColorStop(0, '#ffe6a3'); g.addColorStop(1, '#e2a93b');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, s * 0.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(160,100,20,.45)'; ctx.lineWidth = s * 0.07; ctx.beginPath(); ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = s * 0.08; ctx.beginPath(); ctx.arc(0, 0, s * 0.42, Math.PI * 1.1, Math.PI * 1.45); ctx.stroke();
      break;
    }
    case 'receipt': {
      ctx.fillStyle = pal.paper; ctx.beginPath(); ctx.moveTo(-s * 0.45, -s * 0.7); ctx.lineTo(s * 0.45, -s * 0.7);
      const teeth = 5;
      for (let i = 0; i <= teeth * 2; i++) ctx.lineTo(s * 0.45 - (i * s * 0.9) / (teeth * 2), s * 0.7 - (i % 2 ? s * 0.1 : 0));
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = pal.line;
      for (let i = 0; i < 4; i++) { rounded(ctx, -s * 0.3, -s * 0.46 + i * s * 0.24, i === 3 ? s * 0.34 : s * 0.6, s * 0.08, s * 0.04); ctx.fill(); }
      break;
    }
    case 'bars': {
      const hs = [0.5, 0.85, 0.65];
      hs.forEach((v, i) => { ctx.fillStyle = i === 1 ? accent : pal.line; rounded(ctx, -s * 0.5 + i * s * 0.36, s * 0.5 - v * s, s * 0.26, v * s, s * 0.1); ctx.fill(); });
      break;
    }
    case 'sprout': {
      ctx.strokeStyle = '#3f9e5b'; ctx.lineWidth = s * 0.1; ctx.beginPath(); ctx.moveTo(0, s * 0.55); ctx.lineTo(0, -s * 0.05); ctx.stroke();
      ctx.fillStyle = '#5cc07a';
      ctx.beginPath(); ctx.ellipse(-s * 0.26, -s * 0.18, s * 0.3, s * 0.15, -0.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7fd394';
      ctx.beginPath(); ctx.ellipse(s * 0.26, -s * 0.3, s * 0.32, s * 0.16, 0.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c98a55'; rounded(ctx, -s * 0.32, s * 0.4, s * 0.64, s * 0.3, s * 0.08); ctx.fill();
      break;
    }
    case 'pie': {
      ctx.fillStyle = pal.line; ctx.beginPath(); ctx.arc(0, 0, s * 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = accent; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, s * 0.55, -Math.PI / 2, Math.PI * 0.35); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f0b65a'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, s * 0.55, Math.PI * 0.35, Math.PI * 0.8); ctx.closePath(); ctx.fill();
      break;
    }
    case 'calendar': {
      ctx.fillStyle = pal.paper; rounded(ctx, -s * 0.55, -s * 0.5, s * 1.1, s, s * 0.14); ctx.fill();
      ctx.fillStyle = '#ee7a6b'; rounded(ctx, -s * 0.55, -s * 0.5, s * 1.1, s * 0.28, s * 0.14); ctx.fill();
      ctx.fillStyle = pal.line;
      for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) { ctx.beginPath(); ctx.arc(-s * 0.3 + c * s * 0.3, -s * 0.02 + r * s * 0.28, s * 0.07, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    default: {
      ctx.fillStyle = '#ffd36e'; ctx.beginPath();
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; const rr = i % 2 ? s * 0.16 : s * 0.55; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
    }
  }
}

/** Paints the field into a 2D canvas: background, scattered money things, and Aries in the middle when ready. */
export function paintField(canvas, w, h, dpr, { dark, accent, aries }) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pal = dark ? DARK : LIGHT;
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, pal.top); bg.addColorStop(1, pal.bottom);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(w / 2, h * 0.46, 0, w / 2, h * 0.46, Math.max(w, h) * 0.6);
  glow.addColorStop(0, dark ? 'rgba(80,200,140,.16)' : 'rgba(19,180,95,.12)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);

  const rand = seeded(20261204);
  const unit = Math.min(w, h);
  const cols = 4; const rows = 4;
  let n = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = ((c + 0.5 + (rand() - 0.5) * 0.7) / cols) * w;
      const y = ((r + 0.5 + (rand() - 0.5) * 0.7) / rows) * h;
      const s = unit * (0.07 + rand() * 0.05);
      if (Math.hypot(x - w / 2, y - h / 2) < unit * 0.22) continue; // leave room for Aries
      ctx.save(); ctx.translate(x, y); ctx.rotate((rand() - 0.5) * 0.7);
      ctx.shadowColor = pal.ink; ctx.shadowBlur = s * 0.35; ctx.shadowOffsetY = s * 0.12;
      glyph(ctx, GLYPHS[n++ % GLYPHS.length], s, accent, pal);
      ctx.restore();
    }
  }
  if (aries) {
    const size = unit * 0.42;
    ctx.save(); ctx.shadowColor = pal.ink; ctx.shadowBlur = size * 0.12; ctx.shadowOffsetY = size * 0.04;
    ctx.drawImage(aries, w / 2 - size / 2, h / 2 - size / 2, size, size);
    ctx.restore();
  }
  return true;
}

const VERT = `attribute vec2 aPos; varying vec2 vUV;
void main(){ vUV = vec2(aPos.x * .5 + .5, .5 - aPos.y * .5); gl_Position = vec4(aPos, 0., 1.); }`;

// Our glass: refraction through a dome (rim bends most), faint colour split at the edge, rim light, upper sheen,
// a soft accent caustic low in the drop, and a shadow just outside it.
const FRAG = `precision mediump float;
uniform sampler2D uField; uniform vec2 uSize; uniform vec3 uLens; uniform float uDark; uniform vec3 uAccent;
varying vec2 vUV;
vec4 field(vec2 px){ return texture2D(uField, clamp(px / uSize, vec2(.001), vec2(.999))); }
void main(){
  vec2 px = vUV * uSize;
  vec2 d = (px - uLens.xy) / uLens.z;
  float r = length(d);
  vec3 col = field(px).rgb;
  vec2 ds = (px - uLens.xy - vec2(0., uLens.z * .12)) / (uLens.z * 1.04);
  float shade = (1. - smoothstep(.9, 1.34, length(ds))) * smoothstep(.97, 1.03, r);
  col *= 1. - shade * mix(.13, .32, uDark);
  if (r < 1.02) {
    vec2 nd = d / max(r, 1e-4);
    float h = sqrt(max(0., 1. - min(r, 1.) * min(r, 1.)));
    float bend = r * .72 + pow(1. - h, 1.5) * .45;
    float split = .012 * (1. - h) * (1. - h);
    vec3 glass = vec3(field(uLens.xy + nd * uLens.z * bend * (1. + split)).r,
                      field(uLens.xy + nd * uLens.z * bend).g,
                      field(uLens.xy + nd * uLens.z * bend * (1. - split)).b);
    glass = mix(glass, mix(vec3(1.), vec3(.82, .88, 1.), uDark), mix(.04, .07, uDark)) + .012;
    glass *= 1. - smoothstep(.86, .99, r) * .07;
    float rim = smoothstep(.955, .988, r) * (1. - smoothstep(.988, 1., r));
    float up = clamp(dot(nd, normalize(vec2(-.36, -.93))), 0., 1.);
    float sheen = smoothstep(.72, .93, r) * (1. - smoothstep(.94, .985, r)) * pow(up, 2.2);
    float low = clamp(dot(nd, normalize(vec2(.32, .95))), 0., 1.);
    float caustic = smoothstep(.55, .94, r) * (1. - smoothstep(.95, 1., r)) * pow(low, 2.2);
    glass += vec3(1.) * rim * mix(.45, .3, uDark) + vec3(1.) * sheen * mix(.34, .2, uDark) + uAccent * caustic * .25;
    float aa = 1.5 / uLens.z;
    col = mix(col, glass, 1. - smoothstep(1. - aa, 1. + aa, r));
  }
  gl_FragColor = vec4(col, 1.);
}`;

function program(gl) {
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const vs = sh(gl.VERTEX_SHADER, VERT); const fs = sh(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const p = gl.createProgram(); gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
  return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
}

const rgb = (css) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(css || '').trim());
  if (!m) return [0.07, 0.7, 0.37];
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/** Whether this browser can draw the lens (never in tests, where jsdom has no canvas). */
const canDraw = () => typeof window !== 'undefined' && typeof document !== 'undefined' && process.env.NODE_ENV !== 'test';

export default function GlassLens({ dark = false, className = '' }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const [mode, setMode] = useState(() => (canDraw() ? 'gl' : 'css'));

  useEffect(() => {
    if (mode !== 'gl') return undefined;
    const wrap = wrapRef.current; const canvas = canvasRef.current;
    if (!wrap || !canvas) return undefined;
    let gl = null;
    try { gl = canvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, powerPreference: 'low-power' }); } catch { gl = null; }
    const prog = gl && program(gl);
    if (!gl || !prog) { setMode('css'); return undefined; }

    const accentCss = getComputedStyle(wrap).getPropertyValue('--accent').trim() || '#13b45f';
    const accent = rgb(accentCss);
    const field = document.createElement('canvas');
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.useProgram(prog);
    const aPos = gl.getAttribLocation(prog, 'aPos'); gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    const u = (n) => gl.getUniformLocation(prog, n);
    const uSize = u('uSize'); const uLens = u('uLens'); const uDark = u('uDark'); const uAccent = u('uAccent');
    gl.uniform1i(u('uField'), 0); gl.uniform1f(uDark, dark ? 1 : 0); gl.uniform3f(uAccent, accent[0], accent[1], accent[2]);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const still = !canAnimate();
    let aries = null; let size = { w: 0, h: 0, dpr: 1 }; let raf = 0; let visible = true; let stopped = false;
    const start = performance.now();

    const upload = () => {
      const { w, h, dpr } = size;
      if (!w || !h) return;
      try {
        paintField(field, w, h, dpr, { dark, accent: accentCss, aries });
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, field);
      } catch {
        // A browser that will not hand the drawn mascot to WebGL still gets the field without it.
        if (aries) { aries = null; upload(); }
      }
    };
    const draw = (now) => {
      const { w, h, dpr } = size;
      if (!w || !h) return;
      const lens = lensAt(now - start, w, h, still);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uSize, w * dpr, h * dpr);
      gl.uniform3f(uLens, lens.x * dpr, lens.y * dpr, lens.r * dpr);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const loop = (now) => {
      raf = 0;
      if (stopped) return;
      draw(now);
      if (!still && visible && document.visibilityState !== 'hidden') raf = requestAnimationFrame(loop);
    };
    const kick = () => { if (!raf && !stopped) raf = requestAnimationFrame(loop); };
    const measure = () => {
      const w = wrap.clientWidth; const h = wrap.clientHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (!w || !h || (w === size.w && h === size.h && dpr === size.dpr)) return;
      size = { w, h, dpr };
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      upload(); kick();
    };

    const img = new Image();
    img.onload = () => { if (stopped) return; aries = img; upload(); kick(); };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(ariesDocument('hello', 400))}`;

    measure();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    if (ro) ro.observe(wrap); else window.addEventListener('resize', measure);
    const io = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; if (visible) kick(); }) : null;
    if (io) io.observe(wrap);
    const onVisibility = () => { if (document.visibilityState !== 'hidden') kick(); };
    document.addEventListener('visibilitychange', onVisibility);
    const onLost = (e) => { e.preventDefault(); stopped = true; setMode('css'); };
    canvas.addEventListener('webglcontextlost', onLost);

    return () => {
      stopped = true;
      if (raf) cancelAnimationFrame(raf);
      img.onload = null;
      if (ro) ro.disconnect(); else window.removeEventListener('resize', measure);
      if (io) io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onLost);
      try { gl.deleteTexture(tex); gl.deleteBuffer(buf); gl.deleteProgram(prog); } catch { /* context already gone */ }
    };
  }, [mode, dark]);

  return <div ref={wrapRef} className={`glass-lens${dark ? ' is-dark' : ''} is-${mode}${className ? ` ${className}` : ''}`} aria-hidden="true">
    {mode === 'gl' ? <canvas ref={canvasRef} className="glass-lens-canvas" />
      : <>
        <span className="glass-lens-field" />
        <AriesMascot pose="hello" size={120} className="glass-lens-aries" />
        <span className="glass-lens-drop" />
      </>}
  </div>;
}

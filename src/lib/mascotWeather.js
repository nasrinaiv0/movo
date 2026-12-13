// The scenery is local artwork. A small transparent canvas draws the parts
// that move. The trajectories are time-based, with no React updates per frame.
const tau = Math.PI * 2;
const { sin, cos } = Math;
const fraction = v => v - Math.floor(v);
const seeds = Array.from({ length: 260 }, (_, i) => [
  fraction(17.17 + 43.81 * sin(i * 47.21)), fraction(i * .618034 + .18), fraction(3.417 * sin(i * 89.1)),
]);

function dot(c, x, y, radius, color, alpha) {
  c.globalAlpha = alpha;
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, radius, 0, tau);
  c.fill();
}

function glint(c, x, y, radius, thickness, angle) {
  c.beginPath();
  c.ellipse(x, y, radius, thickness, angle, 0, tau);
  c.fill();
}

function water(c, w, h, t) {
  // Three wave trains. A short second harmonic sharpens the sunlit crests,
  // and horizontal displacement makes the steeper faces curl as they travel.
  for (let layer = 0; layer < 3; layer++) {
    const depth = .16 + layer * .103;
    const tide = t * (1.12 + layer * .29) + 1.6 * layer;
    const crest = x => {
      const phase = x / (42 + 12 * layer) - tide;
      return h * depth + 9 * sin(.017 * x + tide * .4) - 12 * cos(phase) - 3 * cos(2 * phase + .35);
    };
    const body = c.createLinearGradient(0, depth * h - 22, 0, depth * h + 48);
    body.addColorStop(0, '#9feffeaf');
    body.addColorStop(.34, '#00afd579');
    body.addColorStop(1, '#2b83fa00');
    c.beginPath();
    c.moveTo(-16, crest(-16));
    for (let x = -12; x < w + 22; x += 4) c.lineTo(x - 11 * sin(x / (42 + 12 * layer) - tide), crest(x));
    c.strokeStyle = '#c5f8ff'; c.lineWidth = 1.3; c.globalAlpha = .31;
    c.stroke();
    c.lineTo(w + 24, h); c.lineTo(-16, h);
    c.fillStyle = body; c.globalAlpha = .55;
    c.fill();

    // Foam gathers at fast-moving crests. The reflection moves at a different speed.
    for (let i = 0; i < Math.min(140, w / 3.5); i++) {
      const [a, b, d] = seeds[i];
      const x = fraction(b + .034 * t + layer * .12) * w;
      const phase = x / (42 + 12 * layer) - tide;
      const light = Math.max(0, cos(phase)) * (.5 + .5 * sin(t * 3.5 + 40 * a));
      if (light < .16) continue;
      const y = crest(x) + (d - .5) * 13;
      c.fillStyle = '#e0ffff'; c.globalAlpha = light * .76;
      glint(c, x - 11 * sin(phase), y, .6 + 1.4 * d, .45 + .4 * a, .21 * sin(phase));
      c.globalAlpha *= .54;
      glint(c, x + sin(t * 2 + d * 3) * 9, y + 12 + d * 22, 2.5 + 5 * a, .48, .07 * sin(phase));
    }
  }
  for (let i = 0; i < Math.min(w / 30, 30); i++) {
    const [a,b,d] = seeds[i];
    const u = fraction(t * (.085 + a * .08) + d);
    const x = b * w + 8 * sin(t * 1.5 + i), y = (1-u) * h * .72;
    const r = 1.2 + a * 4 + u;
    c.globalAlpha = .63 * sin(Math.PI * u); c.strokeStyle = '#b8f9ff'; c.lineWidth = .9;
    c.beginPath(); c.arc(x, y, r, 0, tau); c.stroke();
    dot(c, x - r * .35, y - r * .4, r * .26, '#fff', .83 * sin(Math.PI * u));
  }
}

function dunes(c, w, h, t) {
  // Match the three actual dune ridges in dunes.webp, cropped at the same
  // aspect ratio as the backdrop. Fine grains lift first and drift farthest.
  const span = Math.max(w, h * 1.7778);
  const gust = .72 + .23 * sin(t * 1.15) + .14 * sin(t * 2.4);
  const ridges = [[.553,.062, .2], [.298,.30,.29], [.85,.24,.24]];
  for (let j = 0; j < ridges.length; j++) {
    const [x0, y0, reach] = ridges[j];
    const x = w / 2 + (x0 - .5) * span, y = h * y0;
    // Wind curls a translucent veil along the lee side of each crest.
    const drift = span * reach;
    const haze = c.createLinearGradient(x, y, x + drift, y);
    haze.addColorStop(0,'#ffe8a4');
    haze.addColorStop(.45,'#ffd18788');
    haze.addColorStop(1,'#fda96200');
    for (let band = 0; band < 5; band++) {
      const lift = 7 + gust * (12 + band * 5);
      c.fillStyle = haze; c.globalAlpha = .078;
      c.beginPath(); c.moveTo(x - 4, y);
      c.bezierCurveTo(x + drift*.28, y - lift, x + drift*.5, y + 15*sin(2.2*t + band*.7), x + drift, y + 12);
      c.quadraticCurveTo(x + drift*.27, y + 13 - lift*.45, x - 4, y);
      c.fill();
    }
    for (let i = 0; i < 84; i++) {
      const [a,b,d] = seeds[i + j * 84];
      const age = fraction(t * (.25 + a * .54) + b);
      const px = x + (age - .035) * drift * (.62 + .78*a);
      const py = y + age * (18 + 10 * d) - 4 * age * (1-age) * (5 + 37 * d) * gust + 3 * sin(t*3 + age*10 + a*8);
      c.globalAlpha = (.28 + a*.65) * sin(Math.PI * age);
      c.fillStyle = d < .5 ? '#ffb75b' : '#fff1bb';
      glint(c, px, py, .58 + a*.8, .4 + (1-a)*.4, age*.38 - .08);
    }
  }
  // A lower, faster sheet of sand sweeps past in irregular gusts.
  for (let i = 0; i < 88; i++) {
    const [a,b,d] = seeds[i];
    const u = fraction(t * (.14 + .27 * b) + d);
    c.globalAlpha = .64 * sin(Math.PI*u) * gust;
    c.fillStyle = '#ffe6ae';
    glint(c, u*w, h * (.24 + a*.38) + 12*sin(u*8 + t + b), .54 + 1.22*b, .4 + d*.32, .14 * cos(u*8 + t + b));
  }
}

// Flowers tumble on a breeze, feathers glide on a gentler arc, and cinders
// rise from the warm part of the scene. These shapes scale with their depth.
function breeze(c, w, h, t, effect) {
  const up = effect === 'ember', cloud = effect === 'sky';
  const count = up ? Math.min(82, w / 8) : Math.min(28, w / 33);
  for (let i = 0; i < count; i++) {
    const [a,b,d] = seeds[i];
    const u = fraction(d + t * (.075 + .072 * a) * (up ? 1.68 : 1));
    const x = (w + 42) * fraction(b + u * .25) + sin(t * 1.5 + b * tau) * 12 - 20;
    const y = h * (up ? .68 - u * .73 : u * .82 - .04) + 11 * sin(6 * b + t);
    const radius = up ? .8 + 2.2 * a : 3 + a * 5;
    c.save();
    c.translate(x, y);
    c.rotate(up ? .46 * sin(t * 3 + i) : u * tau * (cloud ? .25 : 1) + d * 5);
    c.scale(radius, radius * (.71 + .27 * sin(t * 2.5 + i)));
    c.globalAlpha = .8 * sin(Math.PI * u);
    if (!cloud && !up && i % 3 === 0) {
      c.fillStyle = i % 2 ? '#ffadce' : '#fff2f2';
      for (let p = 0; p < 5; p++) {
        c.beginPath(); c.ellipse(0,-.59,.37,.58,0,0,tau); c.fill();
        c.rotate(tau / 5);
      }
      dot(c, 0, 0, .32, '#ffce61', c.globalAlpha);
    } else {
      c.fillStyle = cloud ? '#f1f7ff' : up ? '#ff963b' : i % 2 ? '#abd763' : '#39b979';
      c.beginPath(); c.moveTo(0, -1.7);
      c.quadraticCurveTo(1.42,.2,0,1);
      c.quadraticCurveTo(-1.58,-.16,0,-1.7);
      c.fill();
      c.strokeStyle = up ? '#ffe580' : '#fffdcb'; c.lineWidth = up ? .58 : .12;
      c.beginPath(); c.moveTo(0,1); c.quadraticCurveTo(-.18,.2,0,-1.2); c.stroke();
      if (cloud) {
        c.lineWidth = .1;
        for (let k = 0; k < 4; k++) {
          c.beginPath(); c.moveTo(0,.62-k*.3); c.lineTo(.7,.14-k*.3); c.stroke();
        }
      }
    }
    c.restore();
  }
}

function nebula(c, w, h, t) {
  const hues = ['#ffd9fe', '#d6adff', '#98f5ff', '#ffffff'];
  for (let i = 0; i < Math.min(178,w / 5); i++) {
    const [a,b,d] = seeds[i];
    const x = fraction(b + t*.009*a) * w, y = d * h * .8 + 8 * sin(a * tau + t * .48);
    const light = .52 + .44 * sin(t * (1 + 2 * a) + b * 17);
    dot(c, x, y, .38 + a, hues[i%4], light);
    if (i%11 === 0) {
      c.fillRect(x - light * 4, y - .4, light * 8, .8);
      c.fillRect(x - .4, y - light * 5, .8, light * 10);
    }
  }
  const age = fraction(t/9);
  if (age > .22) return;
  const x = (.18 + age * 3.5) * w, y = (age * 1.55) * h;
  const tail = c.createLinearGradient(x - 82,y - 38,x,y);
  tail.addColorStop(0,'#a65dfb00'); tail.addColorStop(1,'#ecffff');
  c.strokeStyle = tail; c.lineWidth = 1.5; c.globalAlpha = .9 * sin(age / .22 * Math.PI);
  c.beginPath(); c.moveTo(x - 82,y - 38); c.lineTo(x,y); c.stroke();
}

export function drawWeather(c, effect, w, h, t) {
  c.clearRect(0, 0, w, h);
  c.save();
  if (effect === 'water') water(c, w, h, t);
  else if (effect === 'dunes') dunes(c, w, h, t);
  else if (effect === 'nebula') nebula(c, w, h, t);
  else breeze(c, w, h, t, effect);
  c.restore();
}

export function runWeather(canvas, effect) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  let width, height, frame, previous, elapsed = 0, visible = true;
  const resize = () => {
    width = canvas.clientWidth; height = canvas.clientHeight;
    const scale = Math.min(2, window.devicePixelRatio || 1, 2560 / Math.max(width, 1));
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  };
  resize();
  function paint(now) {
    if (!visible) return;
    // Cap the work on high-refresh displays, and never catch up a hidden interval.
    if (previous == null || now - previous >= 1000 / 30 - .6) {
      if (previous != null) elapsed += Math.min(now - previous, 90) / 1000;
      previous = now;
      if (width && height) drawWeather(ctx, effect, width, height, elapsed);
    }
    frame = requestAnimationFrame(paint);
  }
  const stop = () => {
    if (frame != null) cancelAnimationFrame(frame);
    previous = frame = undefined;
  };
  const size = typeof ResizeObserver !== 'undefined' && new ResizeObserver(resize);
  if (size) size.observe(canvas); else window.addEventListener('resize', resize);
  const view = typeof IntersectionObserver !== 'undefined' && new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) stop();
    else if (frame == null) frame = requestAnimationFrame(paint);
  });
  if (view) view.observe(canvas);
  frame = requestAnimationFrame(paint);
  return () => {
    visible = false;
    stop();
    if (view) view.disconnect();
    if (size) size.disconnect(); else window.removeEventListener('resize', resize);
    ctx.clearRect(0, 0, width, height);
  };
}

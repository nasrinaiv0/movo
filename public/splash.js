/*
 * MOVO launch screen (owner setting `loading_screen`, src/lib/loadingScreen.js). Runs before the app's code loads and
 * applies the owner's name line, tagline, colours and holiday decoration from the copy the app saved on this device at
 * its last launch. Everything is checked here and written as plain text or allowlisted SVG shapes; anything
 * unexpected leaves MOVO's standard screen. A same-origin file because the Content Security Policy blocks inline code.
 */
(function () {
  /*
   * Instant app shell (owner, 2026-12-07): the standard first frame is a skeleton of Home. Paint it in the person's
   * saved theme and accent (device appearance settings only, from the allowlisted copy) so it never flashes the wrong
   * theme. Anything unexpected keeps the device's light/dark setting and a neutral accent.
   */
  try {
    var shell = document.getElementById('movo-splash');
    // Match readPreferenceScope's device-only precedence, including installations
    // from before the device key. Never open a guest or signed-in record scope.
    var saved = shell && (window.localStorage.getItem('movo.preferences.device.v1') ||
      window.localStorage.getItem('movo.preferences.v3'));
    if (saved && saved.length < 100000) {
      var p = JSON.parse(saved);
      var THEMES = { light: 'light', blue: 'light', purple: 'light', orange: 'light', dark: 'dark' };
      if (p && typeof p.theme === 'string' && Object.prototype.hasOwnProperty.call(THEMES, p.theme)) shell.setAttribute('data-theme', THEMES[p.theme]);
      var ACCENTS = { green: '#086b3a', blue: '#2f6bff', purple: '#7c4dff', orange: '#ff8a1f', red: '#d32f2f', yellow: '#f4d81c', slate: '#334155' };
      var accent = p && p.accent === 'custom' && /^#[0-9a-f]{6}$/i.test(p.customColor) ? p.customColor
        : p && typeof p.accent === 'string' && Object.prototype.hasOwnProperty.call(ACCENTS, p.accent) ? ACCENTS[p.accent] : '';
      if (accent) shell.style.setProperty('--mv-sk-accent', accent);
    }
  } catch (e) { /* the device theme and a neutral accent stay */ }
  try {
    var el = document.getElementById('movo-splash');
    if (document.documentElement && document.addEventListener) {
      var visibility = function () {
        document.documentElement.toggleAttribute('data-movo-hidden', document.hidden);
      };
      document.addEventListener('visibilitychange', visibility);
      visibility();
    }
    // The owner console is not Home: it keeps MOVO's standard branded screen.
    if (/^\/owner(\/|$)/.test(window.location.pathname)) { if (el) el.setAttribute('data-mode', 'brand'); return; }
    if (!el) return;
    // React may have newer public settings before the session opens. Reuse
    // this renderer and its allowlists, even when device storage is blocked.
    var original = el.cloneNode(true);
    var previous;
    el.addEventListener('movo:launch', function (event) {
      if (el.classList.contains('leaving')) return;
      try {
        var next = JSON.stringify(event.detail);
        if (next === previous) return;
        var clean = original.cloneNode(true);
        el.replaceChildren.apply(el, Array.from(clean.childNodes));
        ['data-mode', 'data-landscape', 'data-festival', 'data-season', 'data-palette', 'style', 'aria-label'].forEach(function (name) {
          if (clean.hasAttribute(name)) el.setAttribute(name, clean.getAttribute(name));
          else el.removeAttribute(name);
        });
        paint(next);
      } catch (e) { /* retain the shell */ }
    });
    var stored = window.localStorage.getItem('movo.splash.v1');
    try { paint(stored); } finally { clock(); }
  } catch (e) { /* the standard screen stays */ }

  /* iPhone: a dark loading screen on a light phone needs a light clock (src/lib/systemBars.js takes over from here). */
  function clock() {
    var cap = window.Capacitor;
    if (!cap || !cap.nativePromise || cap.getPlatform() !== 'ios') return;
    var hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(window.getComputedStyle(el).getPropertyValue('--mv-splash-bg').trim());
    var dark = el.getAttribute('data-season') === 'christmas' ||
      (hex && parseInt(hex[1], 16) * 0.299 + parseInt(hex[2], 16) * 0.587 + parseInt(hex[3], 16) * 0.114 < 128);
    if (dark) cap.nativePromise('SystemBars', 'setStyle', { style: 'DARK', bar: 'StatusBar' }).catch(function () {});
  }

  function paint(raw) {
    previous = raw;
    if (!raw || raw.length > 100000) return;
    var s = JSON.parse(raw);
    if (!s || s.v !== 1) return;
    var now = new Date();
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var today = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
    // Ignore old calendar-only snapshots. The landscape belongs to the app.
    if (s.scenes && !s.title) return;
    var DAY = /^\d{4}-\d{2}-\d{2}$/;
    if (s.from && (!DAY.test(s.from) || today < s.from)) return;
    if (s.to && (!DAY.test(s.to) || today > s.to)) return;
    // The owner's loading screen is on for today: show it instead of the app shell.
    el.setAttribute('data-mode', 'brand');
    var text = function (v, max) { return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : ''; };
    var title = text(s.title, 24), tagline = text(s.tagline, 80);
    var w = el.querySelector('.w'), sub = el.querySelector('.s');
    if (title && w) { w.textContent = title; el.setAttribute('aria-label', 'Loading ' + title); }
    if (tagline && sub) sub.textContent = tagline;
    var HEX = /^#[0-9a-f]{6}$/i;
    if (s.colors && typeof s.colors === 'object') {
      ['bg', 'title', 'sub', 'd', 'l', 'm'].forEach(function (k) {
        if (HEX.test(s.colors[k])) el.style.setProperty('--mv-splash-' + k, s.colors[k]);
      });
      el.setAttribute('data-palette', 'owner');
    }
    var id = s.days && typeof s.days === 'object' ? s.days[today] : '';
    var shapes = typeof id === 'string' && /^[a-z_]{1,24}$/.test(id) && s.decor && Array.isArray(s.decor[id]) ? s.decor[id] : null;
    if (!shapes || !shapes.length) return;
    var NS = 'http://www.w3.org/2000/svg';
    var TAGS = { path: 1, circle: 1, rect: 1, ellipse: 1 };
    var ATTRS = { d: 1, cx: 1, cy: 1, r: 1, rx: 1, ry: 1, x: 1, y: 1, width: 1, height: 1, fill: 1, stroke: 1, 'stroke-width': 1, 'stroke-linecap': 1, opacity: 1 };
    var VALUE = /^[#A-Za-z0-9 .,-]{1,4000}$/;
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'season-decor movo-splash-decor');
    svg.setAttribute('data-season', id);
    svg.setAttribute('viewBox', '200 0 200 100');
    svg.setAttribute('preserveAspectRatio', 'xMidYMin meet');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    for (var i = 0; i < shapes.length && i < 200; i++) {
      var shape = shapes[i];
      if (!Array.isArray(shape) || !TAGS[shape[0]] || !shape[1] || typeof shape[1] !== 'object') continue;
      var node = document.createElementNS(NS, shape[0]);
      for (var name in shape[1]) {
        var value = shape[1][name];
        if (Object.prototype.hasOwnProperty.call(ATTRS, name) && (typeof value === 'number' || typeof value === 'string') && VALUE.test(String(value))) node.setAttribute(name, String(value));
      }
      svg.appendChild(node);
    }
    if (id === 'christmas') {
      if (w) w.textContent = 'MOVO';
      if (sub) sub.textContent = 'Merry Christmas';
      el.setAttribute('aria-label', 'Loading MOVO. Merry Christmas');
    } else {
      if (!el.hasAttribute('data-landscape')) el.insertBefore(svg, el.firstChild);
    }
    // A validated season selects only bundled decorative artwork; never use a URL from the device copy.
    el.setAttribute('data-season', id);
  }
}());

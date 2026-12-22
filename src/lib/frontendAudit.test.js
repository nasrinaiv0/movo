const fs = require('fs');
const path = require('path');
const postcss = require('postcss');
const { lockPageScroll, SCROLL_LOCK_CLASS } = require('./scrollLock');

// Frontend audit, 2026-12-21: sheet scroll lock, composited sweeps and no haptics.
const SRC = path.join(__dirname, '..');
const root = postcss.parse(fs.readFileSync(path.join(SRC, 'App.css'), 'utf8'));

describe('page scroll lock', () => {
  afterEach(() => document.documentElement.classList.remove(SCROLL_LOCK_CLASS));

  it('holds the lock until the last stacked sheet releases it', () => {
    const outer = lockPageScroll();
    const inner = lockPageScroll();
    expect(document.documentElement.classList.contains(SCROLL_LOCK_CLASS)).toBe(true);
    inner();
    expect(document.documentElement.classList.contains(SCROLL_LOCK_CLASS)).toBe(true);
    inner(); // releasing twice must not free another sheet's hold
    expect(document.documentElement.classList.contains(SCROLL_LOCK_CLASS)).toBe(true);
    outer();
    expect(document.documentElement.classList.contains(SCROLL_LOCK_CLASS)).toBe(false);
  });

  it('locks only <html>: hiding body overflow too would make sticky headers jump', () => {
    const selectors = [];
    root.walkRules(r => { if (r.selector.includes(SCROLL_LOCK_CLASS)) selectors.push(...r.selectors); });
    expect(selectors.some(sel => /\bbody\b/.test(sel))).toBe(false);
  });

  it('is applied by CSS to the page, not to the sheet', () => {
    const rule = [];
    root.walkRules(r => { if (r.selector.includes(`html.${SCROLL_LOCK_CLASS}`)) rule.push(r); });
    expect(rule.length).toBeGreaterThan(0);
    expect(rule.some(r => r.nodes.some(d => d.prop === 'overflow' && d.value === 'hidden'))).toBe(true);
  });
});

describe('composited sweeps', () => {
  const keyframes = {};
  root.walkAtRules('keyframes', at => { keyframes[at.params] = at; });
  const props = name => {
    const found = new Set();
    keyframes[name].walkDecls(d => found.add(d.prop));
    return [...found];
  };

  it.each(['scan-sweep-y', 'seg-system-slide'])('%s animates only transform and opacity', name => {
    expect(keyframes[name]).toBeDefined();
    expect(props(name).every(p => p === 'transform' || p === 'opacity')).toBe(true);
  });

  it('uses the composited keyframes in the last rule for each element', () => {
    const lastAnimation = fragment => {
      let value = null;
      root.walkRules(r => {
        if (!r.selector.includes(fragment) || r.parent.type === 'atrule' && /motion:\s*reduce\b/.test(r.parent.params)) return;
        r.walkDecls(/^animation(-name)?$/, d => { value = d.value; });
      });
      return value;
    };
    expect(lastAnimation('.theme-segments .seg-system::before')).toMatch(/seg-system-slide/);
    expect(lastAnimation('.scan-line')).toMatch(/scan-sweep-y/);
  });
});

describe('no haptics', () => {
  it('never calls navigator.vibrate in app code', () => {
    const offenders = [];
    const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).forEach(entry => {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (/\.js$/.test(entry.name) && !/\.test\.js$/.test(entry.name) && /navigator\.vibrate/.test(fs.readFileSync(file, 'utf8'))) offenders.push(path.relative(SRC, file));
    });
    walk(SRC);
    expect(offenders).toEqual([]);
  });
});

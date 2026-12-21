const fs = require('fs');
const path = require('path');
const postcss = require('postcss');

// iPhone audit, 2026-12-21: page content must clear the native tab bar, and screens that hide the native top bar
// must not keep its reserved band.
describe('native bar clearance', () => {
  const rules = [];
  postcss.parse(fs.readFileSync(path.join(__dirname, '..', 'App.css'), 'utf8')).walkRules(rule => rules.push(rule));
  const last = (fragment, prop) => rules.filter(rule => rule.selector.includes(fragment) && rule.nodes.some(d => d.prop === prop)).pop();
  const px = value => Number((value.match(/\+\s*(\d+)px\)$/) || [])[1]);

  it('ends phone pages above the tab bar capsule', () => {
    const rule = last('.native-chrome .movo-app.layout-phone .app-shell:has(> nav.bottom-nav) > main.screen', 'padding-bottom');
    const value = rule.nodes.filter(d => d.prop === 'padding-bottom').pop().value;
    expect(value).toContain('env(safe-area-inset-bottom)');
    // GlassChrome pins the bar top 55pt above the safe-area edge; keep at least 10pt between it and the content.
    expect(px(value)).toBeGreaterThanOrEqual(65);
  });

  it('lets Friends use the space of the hidden native top bar', () => {
    const rule = last(':has(> .friends-workspace)', 'padding-top');
    expect(rule.selector).toContain('.native-chrome');
    const value = rule.nodes.filter(d => d.prop === 'padding-top').pop().value;
    expect(value).toContain('env(safe-area-inset-top)');
    expect(px(value)).toBeLessThan(62);
  });

  it('keeps Friends without a .screen-header, so the native top bar stays hidden there', () => {
    const source = fs.readFileSync(path.join(__dirname, '..', 'components', 'FriendsSheet.js'), 'utf8');
    expect(source).not.toMatch(/screen-header/);
  });
});

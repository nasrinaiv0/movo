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

  it('keeps scrolling UIKit controls below the native header, dock and side rail in either creation order', () => {
    // In the Appearance text-size capture the next switch scrolled across Menu.
    // A native sibling can cover it even when elementFromPoint sees only WebKit.
    const source = fs.readFileSync(path.join(process.cwd(), 'ios/App/App/ControlGlass.swift'), 'utf8');
    expect(source).toContain('webView.insertSubview(self, aboveSubview: webView.scrollView)');
    expect(source).not.toContain('webView.addSubview(self)');
    expect(source).toContain('guard webView.scrollView.superview === webView else { return }');
  });

  it('ends phone pages above the tab bar capsule', () => {
    const rule = last('.native-chrome .movo-app.layout-phone .app-shell:has(> nav.bottom-nav) > main.screen', 'padding-bottom');
    const value = rule.nodes.filter(d => d.prop === 'padding-bottom').pop().value;
    expect(value).toContain('env(safe-area-inset-bottom)');
    // Keep at least 10pt between the bar's top edge in GlassChrome.swift and the content.
    const swift = fs.readFileSync(path.join(process.cwd(), 'ios/App/App/GlassChrome.swift'), 'utf8');
    const rise = Number(swift.match(/barRise: CGFloat = (\d+)/)[1]);
    const scale = Number(swift.match(/barScale: CGFloat = ([\d.]+)/)[1]);
    expect(px(value)).toBeGreaterThanOrEqual(rise * scale + 10);
    // UIKit's 54pt tab items must stay at least 44pt tall after the bar is scaled.
    expect(54 * scale).toBeGreaterThanOrEqual(44);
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

describe('balance engraving direction', () => {
  it('mirrors in right-to-left without touching the transform-based entrance', () => {
    const rules = [];
    postcss.parse(fs.readFileSync(path.join(__dirname, '..', 'App.css'), 'utf8')).walkRules(rule => rules.push(rule));
    const rtl = rules.filter(rule => rule.selector.includes('rtl') && rule.selector.includes('.balance-engraving')).pop();
    expect(rtl).toBeDefined();
    const decl = prop => rtl.nodes.filter(d => d.prop === prop).pop()?.value;
    expect(decl('scale')).toBe('-1 1');
    expect(decl('left')).toBe('0');
    expect(decl('transform')).toBeUndefined();
  });
});

describe('category "View all" touch area', () => {
  it('extends 11pt above and below the 22pt link', () => {
    const rules = [];
    postcss.parse(fs.readFileSync(path.join(__dirname, '..', 'App.css'), 'utf8')).walkRules(rule => rules.push(rule));
    const after = rules.filter(rule => rule.selector.includes('.tx-cats-head > button::after')).pop();
    expect(after.nodes.find(d => d.prop === 'inset').value).toBe('-11px -8px');
  });
});

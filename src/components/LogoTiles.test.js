const fs = require('fs');
const path = require('path');
const postcss = require('postcss');

// Owner, 2026-12-21: logos sit directly on their surface, without a filled tile.
describe('logo containers', () => {
  const rules = [];
  postcss.parse(fs.readFileSync(path.join(__dirname, '..', 'App.css'), 'utf8')).walkRules(rule => rules.push(rule));
  const lastFor = fragment => rules.filter(rule => rule.selectors.some(sel => sel.includes(fragment))
    && rule.nodes.some(decl => decl.prop === 'background')).pop();

  it.each(['.acct-pick-logo', '.acct-bank-logo', 'img.tile.tile-logo', 'img.scheduled-brand-logo', 'img.fp-credit-card-logo', '.sub-icon.has-logo', '.crypto-logo', '.ccx-logo:has(img)'])('%s ends without a background fill', fragment => {
    const rule = lastFor(fragment);
    expect(rule).toBeDefined();
    const background = rule.nodes.filter(decl => decl.prop === 'background').pop();
    expect(background.value).toBe('none');
    expect(background.important).toBe(true);
  });

  it('keeps the tinted tile for icon-only placeholders', () => {
    const rule = lastFor('.acct-pick-logo');
    expect(rule.selectors.filter(sel => sel.includes('.acct-pick-logo')).every(sel => /:has\(> img, > \.brand-fallback\)|> img/.test(sel))).toBe(true);
  });
});

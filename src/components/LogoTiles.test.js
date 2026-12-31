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

  it('leaves MOVO artwork unboxed across usage, badges, launcher previews, search and welcome screens', () => {
    const wallets = /\.(?:movo-mark|plan-usage-(?:brand|mark)|plan-badge-mark|streak-badge|app-icon-(?:preview|frame|option)|search-result-icon|launch-celebration-mark|auth-logo|cpn-art)(?![\w-])/;
    const sources = ['../App.css', '../screens/PlanUsage.css', 'LaunchRecognition.css', 'AuthPanel.css'];
    const fills = [];
    for (const file of sources) {
      postcss.parse(fs.readFileSync(path.join(__dirname, file), 'utf8')).walkRules(rule => {
        if (!rule.selectors.some(s => wallets.test(s.split(/\s+/).pop()))) return;
        rule.walkDecls(/^background(?:-image|-color)?$/, decl => {
          if (!['none', 'transparent'].includes(decl.value)) fills.push([file, rule.selector, decl.value]);
        });
      });
    }
    expect(fills).toEqual([]);
  });
});

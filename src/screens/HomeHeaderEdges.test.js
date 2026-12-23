import fs from 'fs';
import path from 'path';
import postcss from 'postcss';
import { timeGreeting } from './Home';

const style = fs.readFileSync(path.join(__dirname, '..', 'App.css'), 'utf8');
const rules = [];
postcss.parse(style).walkRules(rule => rules.push(rule));
const prop = (rule, name) => rule?.nodes.find(node => node.type === 'decl' && node.prop === name)?.value;
const lastWith = (part, name) => rules.filter(rule => rule.selector.includes(part) && prop(rule, name) !== undefined).slice(-1)[0];

test('the pinned Home header reaches both screen edges while Total balance keeps the page side space', () => {
  const hero = lastWith('.home-hero-block)', 'margin-left');
  expect(prop(hero, 'margin-left')).toBe('calc(-1 * var(--hero-bleed))');
  expect(prop(hero, 'margin-right')).toBe('calc(-1 * var(--hero-bleed))');
  const block = lastWith('.screen > .home-hero-block', 'padding-left');
  expect(prop(block, 'padding-left')).toBe('var(--hero-bleed)');
  expect(prop(block, 'padding-right')).toBe('var(--hero-bleed)');
  expect(prop(rules.find(rule => rule.selector === '.movo-app'  && prop(rule, '--hero-bleed')), '--hero-bleed')).toBe('18px');
});

test('the ram stands on Total balance instead of floating, at full size even after scrolling', () => {
  const stage = rules.filter(rule => rule.selector.includes('> .ram-mascot .ram-stage') && !rule.selector.includes('.native-chrome') && prop(rule, 'top') !== undefined).slice(-1)[0];
  expect(prop(stage, 'top')).toBe('auto');
  expect(prop(stage, 'bottom')).toBe('calc(-12px - var(--ram-size) * .067)');
  expect(prop(stage, 'transform')).toBe('none');
});

test('Pro and Pro+ headers glow in their badge colours: gold and platinum', () => {
  expect(prop(lastWith('.hero-tier-pro', '--hero-edge'), '--hero-edge')).toBe('#f4c76a');
  expect(prop(lastWith('.hero-tier-plus', '--hero-edge'), '--hero-edge')).toBe('#c9d4ee');
  expect(prop(lastWith('.hero-edge', 'pointer-events'), 'pointer-events')).toBe('none');
});

test('classic Aries plain Home anchors independently of the entrance and scroll transform', () => {
  const scoped = rules.filter(rule => rule.selector.includes('.home-header:not(.home-hero) > .ram-aries .ram-stage'));
  const normal = scoped.find(rule => prop(rule, 'animation-fill-mode'));
  expect(prop(normal, 'top')).toBe('calc(50% - 44px)');
  expect(prop(normal, 'transform')).toBe('none');
  expect(prop(normal, 'animation-fill-mode')).toBe('backwards');
  expect(prop(scoped.find(rule => rule.selector.includes('.is-scrolled')), 'transform')).toBe('scale(.88)');
  expect(prop(scoped.find(rule => rule.parent?.params === '(max-width: 359px)'), 'top')).toBe('calc(50% - 38px)');
});

describe('the iPhone app puts the mascot, greeting and native buttons on one line', () => {
  const iphone = rules.filter(rule => rule.selector.includes('.native-chrome:not(.ios-vertical-bars)') && rule.selector.includes('.movo-app.layout-phone:not(.layout-right-rail)'));
  const last = (part, name) => iphone.filter(rule => rule.selector.includes(part) && prop(rule, name) !== undefined).slice(-1)[0];

  test('the line is the middle of the native bar, whatever height UIKit reports', () => {
    const swift = fs.readFileSync(path.join(process.cwd(), 'ios/App/App/GlassChrome.swift'), 'utf8');
    expect(swift).toContain('var topBarHeight: CGFloat { contentHeight.constant + 6 }'); // the 6px below is this gap
    expect(swift).toContain('actionsGlass.centerYAnchor.constraint(equalTo: content.centerYAnchor)');
    expect(prop(last('.layout-right-rail)', '--home-bar'), '--home-bar')).toBe('var(--native-top-height, 54px)');
    expect(prop(last('.layout-right-rail)', '--home-line'), '--home-line')).toBe('calc((var(--home-bar) - 6px) / 2)');
    expect(prop(last('.home-header', 'grid-template-rows'), 'grid-template-rows')).toBe('var(--home-mascot) auto');
  });

  test('the simulator check recognises the greeting at every hour of the day', () => {
    const swift = fs.readFileSync(path.join(process.cwd(), 'ios/App/UITests/MOVOAcceptance.swift'), 'utf8');
    const pattern = swift.match(/let hello = .*"label MATCHES %@", "([^"]+)"/)[1];
    const greetings = Array.from({ length: 24 }, (_, hour) => timeGreeting(new Date(2026, 11, 22, hour, 24)));
    expect(new Set(greetings).size).toBe(4);
    greetings.forEach(greeting => expect(`${greeting},`).toMatch(new RegExp(`^${pattern}$`)));
    expect('Goodbye,').not.toMatch(new RegExp(`^${pattern}$`));
  });

  test('every mascot is centred in that row at the same height', () => {
    expect(prop(last('.gx-play', 'height'), 'height')).toBe('var(--home-mascot)');
    expect(prop(last('.plush-home-mascot', 'height'), 'height')).toBe('var(--home-mascot)');
    expect(prop(last('> .ram-mascot', 'height'), 'height')).toMatch(/--home-mascot|--ram-size/);
    expect(prop(last('.ram-stage', 'top'), 'top')).toBe('50%');
  });

  test('the mascot and greeting stay where they rest while the page scrolls, over the page\'s own blur', () => {
    const header = '.native-chrome .movo-app main.screen > .screen-header.home-header:not(.home-hero)';
    expect(prop(rules.find(r => r.selector === header), 'position')).toBe('sticky');
    expect(prop(rules.find(r => r.selector === header), 'top')).toBe('var(--home-pin)');
    // The same distance the header rests at: the page's top padding plus the header's own upward pull.
    expect(prop(last('.layout-right-rail)', '--home-pin'), '--home-pin')).toBe('calc(env(safe-area-inset-top, 0px) + var(--home-rise))');
    // The blur starts at the top of the display, and nothing hides it on iPhone.
    expect(prop(rules.find(r => r.selector === `${header} > .scroll-edge`), 'top')).toBe('calc(-1 * var(--home-pin))');
    expect(rules.filter(r => r.selector.includes('.home-header') && r.selector.includes('.scroll-edge') && prop(r, 'display') === 'none')).toEqual([]);
  });
});

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { GalaxyCollection, GalaxyCompanion, GalaxyPortrait } from './GalaxyMascots';
import { ChristmasBonnetContext } from './ChristmasBonnet';
import { PlanProvider } from '../lib/PlanContext';
import { canUseFeature } from '../lib/planAccess';
import { ZODIAC } from '../lib/homeHero';
import { mascotTheme, mascotClasses, resolveGalaxy } from '../lib/mascotTheme';
import LoggedBurst from './LoggedBurst';

global.IS_REACT_ACT_ENVIRONMENT = true;
const plus = { active: true, tier: 'pro_plus', expiresAt: '2099-01-01T00:00:00Z' };
let host, root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); jest.useRealTimers(); });
const click = selector => act(() => host.querySelector(selector).click());

test('the pop-up closes on Escape and on a tap elsewhere, and hides by itself unless it is in use', () => {
  jest.useFakeTimers();
  act(() => root.render(<PlanProvider entitlement={plus}>
    <GalaxyCompanion sign={resolveGalaxy('galaxy:leo', true)} expression="calm" message="Fine" onChange={() => {}} />
  </PlanProvider>));
  const open = () => !!host.querySelector('.ram-bubble.is-open');
  click('.gx-play');
  act(() => host.querySelector('.ram-bubble-link').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  expect(open()).toBe(false);
  expect(document.activeElement).toBe(host.querySelector('.gx-play'));
  click('.gx-play');
  act(() => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })));
  expect(open()).toBe(false);
  click('.gx-play');
  act(() => host.querySelector('.ram-bubble-link').focus());
  act(() => jest.advanceTimersByTime(6000));
  expect(open()).toBe(true);
  act(() => host.querySelector('.gx-play').focus());
  click('.gx-play');
  act(() => jest.advanceTimersByTime(6000));
  expect(open()).toBe(true);
});

test('the picker opens on the chase, and shows a resting character and plane where the engine cannot run', () => {
  act(() => root.render(<PlanProvider entitlement={plus}><GalaxyCollection onApply={() => {}} onCancel={() => {}} /></PlanProvider>));
  expect(host.querySelector('[data-face="run"]').getAttribute('aria-pressed')).toBe('true');
  expect(host.querySelector('.gx-chase [data-expression="surprised"]')).toBeTruthy();
  expect(host.querySelector('.gx-chase .gx-plane')).toBeTruthy();
  expect(host.querySelector('.gx-chase canvas')).toBeNull();
  expect(new Set([...host.querySelectorAll('.gx-grid .gx-drawing img')].map(img => img.getAttribute('src'))).size).toBe(1);
});

test('all twelve signs, including Aries, the app background and the header require Platinum', () => {
  for (const entitlement of [null, { ...plus, tier: 'pro' }, { ...plus, active: false },
    { ...plus, expiresAt: '2001-01-01T00:00:00Z' }, plus]) {
    const allowed = entitlement === plus;
    const premium = canUseFeature(entitlement, 'premiumMascots');
    for (const { id } of ZODIAC) expect(!!resolveGalaxy('galaxy:' + id, premium)).toBe(allowed);
    for (const { id } of ZODIAC) {
      expect(!!mascotTheme({ mascotStyle: 'galaxy:' + id }, premium)).toBe(allowed);
      expect(!!mascotTheme({ mascotStyle: 'plush:' + id }, premium)).toBe(allowed);
    }
  }
  for (const mascotStyle of ['galaxy:__proto__', 'galaxy:unknown', 'photo', 'ram', '', null, []]) {
    expect(mascotTheme({ mascotStyle }, true)).toBeUndefined();
  }
  expect(resolveGalaxy('galaxy:__proto__', true)).toBeUndefined();
  expect(resolveGalaxy('plush:aries', true)).toBeUndefined();
});

test('the approved outfit follows each pose, stays decorative and vanishes on opt-out or missing art', () => {
  const render = enabled => act(() => root.render(<ChristmasBonnetContext.Provider value={enabled}>
    {ZODIAC.map(({id}) => ['calm', 'happy', 'concerned', 'surprised', 'sit', 'jump', 'angry'].map(pose =>
      <GalaxyPortrait sign={resolveGalaxy('galaxy:' + id, true)} pose={pose} key={id + pose} />))}
  </ChristmasBonnetContext.Provider>));
  for (const enabled of [true, 'christmas']) {
    render(enabled);
    expect(host.querySelectorAll('.gx-portrait')).toHaveLength(84);
    expect(host.querySelector('.gx-costume')).toBeNull();
  }
  render('eid');
  const hats = () => host.querySelectorAll('.gx-portrait .gx-costume [data-mascot-costume="eid"]');
  expect(hats()).toHaveLength(12 * 7);
  const seated = host.querySelector('[data-expression="sit"] .gx-costume g');
  expect(seated.getAttribute('transform')).not.toBe(hats()[0].getAttribute('transform'));
  for (const hat of hats()) {
    expect(hat.closest('svg').getAttribute('aria-hidden')).toBe('true');
    expect(hat.closest('svg').getAttribute('focusable')).toBe('false');
  }
  expect(host.querySelectorAll('[data-expression="angry"] .gx-drawing img')).toHaveLength(12);
  act(() => host.querySelector('.gx-drawing img').dispatchEvent(new Event('error')));
  expect(hats()).toHaveLength(83);
  render(false);
  expect(hats()).toHaveLength(0);
});

test('only resolved scenes decorate the whole customer workspace, including portalled controls', () => {
  const scene = resolveGalaxy('galaxy:scorpio', true);
  expect(mascotClasses(scene, false)).toBe(' has-mascot-scene habitat-dunes');
  expect(mascotClasses(undefined, true)).toBe(' mascot-paused');
  expect(mascotClasses(false, false)).toBe('');
  expect(mascotClasses(resolveGalaxy('galaxy:pisces', false), false)).toBe('');
  expect(mascotClasses(mascotTheme({ mascotStyle: 'plush:virgo' }, true), true)).toBe(' has-mascot-scene habitat-garden mascot-paused');
});

test('preview is temporary and never enables an expired plan', () => {
  const apply = jest.fn(), upgrade = jest.fn();
  const render = entitlement => act(() => root.render(<PlanProvider entitlement={entitlement} onUpgrade={upgrade}>
    <GalaxyCollection onApply={apply} onCancel={() => {}} onOpenPlans={upgrade} />
  </PlanProvider>));
  render(plus);
  expect(host.querySelectorAll('[data-galaxy-sign]')).toHaveLength(12);
  click('[data-galaxy-sign="pisces"]');
  click('[data-face="surprised"]');
  expect(host.querySelector('.gx-stage [data-expression]').dataset.expression).toBe('surprised');
  expect(apply).not.toHaveBeenCalled();
  render({ ...plus, tier: 'pro' });
  click('.gx-actions .primary-button');
  expect(upgrade).toHaveBeenCalledTimes(1);
  expect(apply).not.toHaveBeenCalled();
  render(plus);
  click('.gx-actions .primary-button');
  expect(apply).toHaveBeenCalledWith('galaxy:pisces');
});

test('tap, celebration and spending changes use separate poses and cancel stale reactions', () => {
  jest.useFakeTimers();
  const change = jest.fn();
  const render = expression => act(() => root.render(<PlanProvider entitlement={plus}>
    <GalaxyCompanion sign={resolveGalaxy('galaxy:leo', true)} expression={expression} message="Your budgets are on track." onChange={change} />
  </PlanProvider>));
  const face = () => host.querySelector('[data-expression]').dataset.expression;
  render('calm');
  expect(face()).toBe('calm');
  click('.gx-play');
  expect(face()).toBe('surprised');
  act(() => jest.advanceTimersByTime(850));
  expect(face()).toBe('happy');
  act(() => jest.advanceTimersByTime(2000));
  expect(face()).toBe('calm');
  click('.gx-play');
  render('concerned');
  expect(face()).toBe('concerned');
  act(() => jest.advanceTimersByTime(850));
  expect(face()).toBe('concerned');
  click('.gx-play');
  expect(host.querySelector('.gx-play').getAttribute('aria-expanded')).toBe('true');
  expect(host.querySelector('.ram-bubble.is-open p').textContent).toBe('Your budgets are on track.');
  expect(host.querySelectorAll('.gx-orbit button')).toHaveLength(2);
  click('.ram-bubble-link');
  expect(change).toHaveBeenCalledTimes(1);
  expect(host.querySelector('.ram-bubble.is-open')).toBeNull();
});

test('a hop crosses the header, lands, sits and restores the current mood, while pausing stops all travel', () => {
  const allow = jest.spyOn(require('../lib/motion'), 'canAnimate').mockReturnValue(true);
  jest.useFakeTimers();
  try {
    const render = (paused, suspended = false) => act(() => root.render(<PlanProvider entitlement={plus}>
      <GalaxyCompanion sign={resolveGalaxy('galaxy:pisces', true)} expression="calm" paused={paused}
        suspended={suspended} />
    </PlanProvider>));
    const face = () => host.querySelector('[data-expression]').dataset.expression;
    const go = ms => act(() => jest.advanceTimersByTime(ms));
    render(false);
    const start = host.querySelector('.gx-travel').style.transform;
    click('.gx-play');
    expect(face()).toBe('surprised');
    go(250);
    expect(face()).toBe('jump');
    expect(host.querySelector('.gx-travel').style.transform).not.toBe(start);
    go(500);
    expect(face()).toBe('happy');
    go(1000);
    expect(face()).toBe('sit');
    go(2700);
    expect(face()).toBe('calm');
    go(2200);
    go(11000);
    expect(face()).toBe('surprised');
    go(1750);
    expect(face()).toBe('sit');
    click('.gx-play');
    render(true);
    go(30000);
    expect(face()).toBe('calm');
    render(false);
    click('.gx-play');
    render(false, true);
    go(230);
    expect(face()).toBe('calm');
  } finally { allow.mockRestore(); }
});

test('matching the equipped sign is reversible and leaves manual colors and scenery intact', () => {
  const themes = {
    aries: 'ember', taurus: 'garden', gemini: 'nebula', cancer: 'water', leo: 'dunes', virgo: 'garden',
    libra: 'sky', scorpio: 'dunes', sagittarius: 'nebula', capricorn: 'water', aquarius: 'water', pisces: 'water',
  };
  for (const [id, effect] of Object.entries(themes)) {
    const prefs = Object.freeze({ mascotStyle: 'galaxy:' + id, homeHero: 'glow:aurora', accent: 'red', scenery: 'photo' });
    expect(mascotTheme(prefs, true)).toMatchObject({ effect, color: expect.stringMatching(/^#[0-9a-f]{6}$/) });
    expect(mascotTheme({ ...prefs, matchMascot: false }, true)).toBeUndefined();
  }
});

test('the companion celebrates a confirmed save once and leaves badges and unsuccessful attempts alone', () => {
  jest.useFakeTimers();
  const done = jest.fn();
  const render = (id, badge) => act(() => root.render(<LoggedBurst id={id} badge={badge}
    scene={resolveGalaxy('galaxy:pisces', true)} onDone={done} />));
  render(null);
  expect(host.querySelector('.logged-burst')).toBeNull();
  render('save');
  expect(host.querySelector('.logged-burst [data-expression="happy"]')).toBeTruthy();
  expect(host.querySelector('.logged-check')).toBeTruthy();
  act(() => jest.advanceTimersByTime(950));
  expect(done).toHaveBeenCalledTimes(1);
  render('badge', {tier: 'standard'});
  expect(host.querySelector('.badge-burst')).toBeTruthy();
  expect(host.querySelector('.badge-burst .movo-mark image').getAttribute('href')).toBe('/shadow/bronze-mark.png');
  expect(host.querySelector('.gx-portrait')).toBeNull();
});

test('a manual color, scenery or Home background takes effect immediately without deleting the equipped character', () => {
  const { appearancePatch } = require('../lib/mascotTheme');
  const prefs = Object.freeze({ mascotStyle: 'galaxy:virgo', homeHero: 'plain', scenery: 'photo' });
  for (const key of ['homeHero', 'scenery', 'accent']) {
    const patch = appearancePatch(prefs, key, 'new', true);
    expect(patch[key]).toBe('new');
    expect(patch.matchMascot).toBe(false);
    expect(mascotTheme({ ...prefs, ...patch }, true)).toBeUndefined();
    expect(appearancePatch(prefs, key, 'new', false)).not.toHaveProperty('matchMascot');
  }
  expect(appearancePatch(prefs, 'accent', 'blue', true)).toHaveProperty('navAccent', 'app');
  expect(appearancePatch(prefs, 'theme', 'dark', true)).toEqual({ theme: 'dark' });
  expect(appearancePatch({ mascotStyle: 'photo' }, 'scenery', 'winter', true)).toEqual({ scenery: 'winter', seasonalScenery: false });
});

test('themed scenery decorates the workspace only with a valid scene, and inactive saves keep the ordinary wallet mark', () => {
  const { MascotAtmosphere } = require('./GalaxyMascots');
  const render = scene => act(() => root.render(<><MascotAtmosphere scene={scene}/>
    <LoggedBurst id="save" onDone={() => {}} scene={scene} /></>));
  render(undefined);
  expect(host.querySelector('.gx-atmosphere, .gx-sparks, .gx-portrait')).toBeNull();
  render(resolveGalaxy('galaxy:pisces', true));
  expect(host.querySelector('.gx-atmosphere[aria-hidden="true"] .gx-stars')).toBeTruthy();
  expect(host.querySelector('.logged-mark .gx-sparks')).toBeTruthy();
  expect(host.querySelector('.logged-mark .gx-portrait')).toBeTruthy();
  render(mascotTheme({mascotStyle:'plush:virgo'}, true));
  expect(host.querySelector('.logged-mark .plush-portrait[data-expression="happy"]')).toBeTruthy();
  expect(host.querySelector('.logged-mark .gx-portrait')).toBeNull();
});

test('Pisces retains exactly two swimming koi across expressions with independent fins, tail and contact shadow', () => {
  const { GalaxyPortrait } = require('./GalaxyMascots');
  const draw = (id, pose) => act(() => root.render(<GalaxyPortrait sign={resolveGalaxy('galaxy:' + id, true)} pose={pose} />));
  draw('pisces', 'calm');
  const first = host.querySelector('.gx-koi');
  for (const pose of ['happy', 'surprised', 'jump', 'sit', 'concerned']) {
    draw('pisces', pose);
    expect(host.querySelectorAll('.gx-koi .gx-koi-tail')).toHaveLength(2);
    expect(host.querySelectorAll('.gx-koi .gx-koi-fin')).toHaveLength(2);
    expect(host.querySelector('.gx-koi')).toBe(first);
    expect(host.querySelector('.gx-portrait[aria-hidden=true] .gx-drawing')).toBeTruthy();
    expect(host.querySelectorAll('[id]').length).toBe(new Set([...host.querySelectorAll('[id]')].map(n => n.id)).size);
  }
  draw('scorpio', 'calm');
  expect(host.querySelectorAll('.gx-koi')).toHaveLength(0);
});

test('all angry Galaxy faces have their own red-cheeked artwork, separate from near-limit concern', () => {
  const { GalaxyPortrait } = require('./GalaxyMascots');
  const { ariesInner } = require('../lib/ariesArt');
  const { resolveHomeMascot, PlushPortrait } = require('./PlushMascots');
  const containerRoot = root;
  for (const {id} of ZODIAC) {
    const sign = resolveGalaxy('galaxy:' + id, true);
    const {plush} = resolveHomeMascot('plush:' + id, true);
    const draw = angry => act(() => containerRoot.render(<>
      <GalaxyPortrait sign={sign} pose={angry ? 'angry' : 'concerned'} />
      <PlushPortrait mascot={plush} expression="concerned" angry={angry} lookAt blink />
    </>));
    draw(true);
    expect(host.querySelector('.gx-drawing img').style.width).toBe('200%');
    expect(host.querySelectorAll('.plush-flush')).toHaveLength(['gemini','pisces'].includes(id) ? 4 : 2);
    draw(false);
    expect(host.querySelector('.gx-drawing img').style.width).toBe('300%');
    expect(host.querySelector('.plush-flush')).toBeNull();
  }
  expect(ariesInner('angry')).toContain('aries-flush');
  expect(ariesInner('sad')).not.toContain('aries-flush');
});

test('an uncached offline portrait falls back to its zodiac glyph and retries when connectivity returns', () => {
  const { GalaxyPortrait } = require('./GalaxyMascots');
  act(() => root.render(<GalaxyPortrait sign={resolveGalaxy('galaxy:pisces', true)} pose="calm" />));
  const art = host.querySelector('.gx-drawing img');
  expect(art).toBeTruthy();
  act(() => art.dispatchEvent(new Event('error')));
  expect(host.querySelector('.gx-drawing svg')).toBeTruthy();
  expect(host.querySelector('.gx-koi')).toBeNull();
  act(() => window.dispatchEvent(new Event('online')));
  expect(host.querySelector('.gx-drawing img')).toBeTruthy();
  expect(host.querySelectorAll('.gx-koi')).toHaveLength(2);
});

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { PlushCollection, plushExpressionForMood, resolveHomeMascot } from './PlushMascots';
import { canUseFeature } from '../lib/planAccess';
import { ZODIAC } from '../lib/homeHero';

global.IS_REACT_ACT_ENVIRONMENT = true;

test('existing mascot styles and Plus selections resolve safely after entitlement expiry', () => {
  const expiresAt = '2026-12-01T00:00:00Z';
  const beforeExpiry = Date.parse('2026-11-30T00:00:00Z');
  const entitlement = { tier: 'pro_plus', active: true, expiresAt };
  expect(resolveHomeMascot('photo', false).mode).toBe('photo');
  expect(resolveHomeMascot('ram', false).mode).toBe('ram');
  expect(resolveHomeMascot('plush:unknown', true).mode).toBe('ram');
  expect(resolveHomeMascot('plush:aries', false).plush.id).toBe('aries');
  expect(resolveHomeMascot('plush:capricorn', canUseFeature(entitlement, 'premiumMascots', beforeExpiry)).plush.id).toBe('capricorn');
  expect(resolveHomeMascot('plush:capricorn', canUseFeature(entitlement, 'premiumMascots', Date.parse(expiresAt))).mode).toBe('ram');
});

test.each([
  ['cute', 'calm'],
  ['smile', 'happy'],
  ['sad', 'concerned'],
  ['angry', 'concerned'],
])('maps the spending mood %s to a plush expression', (mood, expression) => {
  expect(plushExpressionForMood(mood)).toBe(expression);
});

test('previews every sign in order and applies only a confirmed, eligible mascot', () => {
  const host = document.createElement('div');
  const root = createRoot(host);
  const onApply = jest.fn();
  const onCancel = jest.fn();
  const onOpenPlans = jest.fn();
  const render = canUsePremium => act(() => root.render(<PlushCollection
    canUsePremium={canUsePremium} onApply={onApply} onCancel={onCancel} onOpenPlans={onOpenPlans} />));
  const press = text => act(() => Array.from(host.querySelectorAll('button'))
    .find(button => button.textContent.trim() === text).click());

  try {
    render(false);
    const signs = Array.from(host.querySelectorAll('[data-plush-sign]'));
    expect(signs.map(button => button.dataset.plushSign)).toEqual(ZODIAC.map(sign => sign.id));
    press('Gemini');
    press('Happy');
    expect(host.querySelector('.plush-stage img').dataset.expression).toBe('happy');
    press('View plans');
    expect(onOpenPlans).toHaveBeenCalledTimes(1);
    press('Cancel');
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onApply).not.toHaveBeenCalled();

    render(true);
    press('Use mascot');
    expect(onApply).toHaveBeenCalledWith('plush:gemini');
  } finally {
    act(() => root.unmount());
  }
});

test('only the active collection portrait tracks a pointer and resets on cancellation', () => {
  const host = document.createElement('div');
  const root = createRoot(host);
  try {
    act(() => root.render(<PlushCollection canUsePremium onApply={() => {}} onCancel={() => {}} onOpenPlans={() => {}} />));
    const target = host.querySelector('.plush-stage .plush-look-at');
    expect(target).not.toBeNull();
    expect(host.querySelector('.plush-grid .plush-look-at')).toBeNull();
    target.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
    act(() => target.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 100, clientY: 0 })));
    expect(target.style.getPropertyValue('--plush-look-yaw')).toBe('10.00deg');
    expect(target.style.getPropertyValue('--plush-look-pitch')).toBe('8.00deg');
    act(() => target.dispatchEvent(new MouseEvent('pointercancel', { bubbles: true })));
    expect(target.style.getPropertyValue('--plush-look-yaw')).toBe('');
    expect(target.style.getPropertyValue('--plush-look-pitch')).toBe('');
  } finally { act(() => root.unmount()); }
});

test('only a selected portrait blinks and expression changes keep its eye artwork aligned', () => {
  const host = document.createElement('div');
  const root = createRoot(host);
  const select = element => act(() => element.click());
  try {
    act(() => root.render(<PlushCollection canUsePremium onApply={() => {}} onCancel={() => {}} onOpenPlans={() => {}} />));
    expect(host.querySelector('.plush-grid .plush-blink-eye')).toBeNull();
    for (const button of host.querySelectorAll('[data-plush-sign]')) {
      select(button);
      expect(host.querySelectorAll('.plush-stage-art .plush-blink-eye').length).toBeGreaterThan(0);
      const concerned = [...host.querySelectorAll('.plush-expression-options button')].find(item => item.textContent === 'Concerned');
      select(concerned);
      expect(host.querySelectorAll('.plush-stage-art .plush-blink-eye').length).toBeGreaterThan(0);
      const calm = [...host.querySelectorAll('.plush-expression-options button')].find(item => item.textContent === 'Calm');
      select(calm);
    }
    select(host.querySelector('[data-plush-sign="gemini"]'));
    const eyes = [...host.querySelectorAll('.plush-stage-art .plush-blink-eye')];
    expect(eyes).toHaveLength(4);
    expect(eyes[0].style.animationDelay).toBe('');
    expect(eyes[2].style.animationDelay).toBe('.16s');
    select([...host.querySelectorAll('.plush-expression-options button')].find(item => item.textContent === 'Happy'));
    expect(host.querySelector('.plush-stage-art img').dataset.expression).toBe('happy');
    expect(host.querySelector('.plush-stage-art .plush-blink-eye')).toBeNull();
  } finally { act(() => root.unmount()); }
});

test.each([['free',false,1],['pro',false,5],['pro_plus',true,12]])('eligible plush selection for %s', (plan, plus, expected) => {
  const entries=ZODIAC.filter(item=>resolveHomeMascot('plush:'+item.id,plus,plan).plush);
  expect(entries).toHaveLength(expected);
});

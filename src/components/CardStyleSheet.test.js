import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import CardStyleSheet from './CardStyleSheet';
import { PlanProvider } from '../lib/PlanContext';

global.IS_REACT_ACT_ENVIRONMENT = true;

test('Upload yours is the first option in the sticker grid (owner, 2026-12-07)', () => {
  const host = document.createElement('div'); document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(<CardStyleSheet account={{ id: 'card', name: 'Test', balance: 0, currency: 'PHP' }} show current="" onPick={() => {}} onClose={() => {}} />));
  const tiles = Array.from(document.querySelectorAll('.style-grid > [role="listitem"]'));
  expect(tiles[0].getAttribute('aria-label')).toBe('Upload your own sticker');
  expect(tiles[1].getAttribute('aria-label')).toBe('Classic, no sticker');
  act(() => root.unmount()); host.remove();
});

test('finishes have their own collection and follow the search; stickers are counted under a heading', () => {
  const host = document.createElement('div'); document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(<CardStyleSheet account={{ id: 'card', name: 'Test', balance: 0, currency: 'PHP' }} show current="" onPick={() => {}} onClose={() => {}} />));
  const labels = () => Array.from(document.querySelectorAll('.style-grid [role="listitem"], .style-grid > [role="listitem"]')).map(el => el.getAttribute('aria-label') || el.querySelector('.style-tile')?.getAttribute('aria-label'));
  const heading = () => document.querySelector('.style-section-title');
  expect(heading().textContent).toMatch(/^Stickers \d+$/);
  const search = document.querySelector('.style-search input');
  const type = value => act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(search, value);
    search.dispatchEvent(new Event('input', { bubbles: true }));
  });
  type('platinum');
  expect(labels()).toContain('Platinum finish');
  expect(labels()).not.toContain('Gold finish');
  expect(labels()).not.toContain('Classic, no sticker');
  type('');
  const chip = Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Finishes');
  act(() => chip.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  expect(labels()).toEqual(['Classic, no sticker', 'Gold finish', 'Platinum finish', 'Silver finish', 'Gradient finish', 'Black finish']);
  expect(heading()).toBeNull();
  act(() => root.unmount()); host.remove();
});

jest.mock('../lib/premiumStickers', () => ({ ...jest.requireActual('../lib/premiumStickers'), listPremiumStickers: () => new Promise(() => {}) }));
test('Premium comes first; without Pro its tiles preview the picture, name the plan and open the upgrade', () => {
  const host = document.createElement('div'); document.body.appendChild(host);
  const root = createRoot(host); const onPick = jest.fn(), upgrade = jest.fn();
  const open = tier => act(() => root.render(<PlanProvider entitlement={{ tier, active: true, expiresAt: '2099-01-01T00:00:00Z' }} onUpgrade={upgrade}><CardStyleSheet account={{ id: 'card', name: 'Test', balance: 0, currency: 'PHP' }} show current="" onPick={onPick} onClose={() => {}} /></PlanProvider>));
  const tile = () => Array.from(document.querySelectorAll('.style-tile')).find(button => button.textContent.includes('Spirit Flame'));
  open('free');
  const chips = Array.from(document.querySelectorAll('button')).filter(b => ['Premium', 'Live', 'Characters', 'Scenery'].includes(b.textContent)).map(b => b.textContent);
  expect(chips.slice(0, 2)).toEqual(['Premium', 'Live']);
  act(() => Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Premium').click());
  expect(tile().getAttribute('aria-label')).toBe('Spirit Flame (Gold)');
  expect(tile().querySelector('.style-lock').textContent).toContain('Gold');
  expect(tile().querySelector('img.sticker-art').getAttribute('src')).toBe('/card-art/premium-01-t.webp');
  act(() => tile().click());
  expect([onPick.mock.calls, upgrade.mock.calls]).toEqual([[], [['premiumStickers']]]);
  open('pro');
  expect(tile().querySelector('.style-lock')).toBeNull();
  act(() => tile().click());
  expect(onPick).toHaveBeenCalledWith('movo-premium-01');
  act(() => root.unmount()); host.remove();
});

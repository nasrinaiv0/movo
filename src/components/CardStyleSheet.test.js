import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import CardStyleSheet from './CardStyleSheet';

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

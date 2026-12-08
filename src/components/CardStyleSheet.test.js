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

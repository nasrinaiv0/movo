import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import CardArt, { StickerArt } from './CardArt';
import { THEMES } from '../lib/stickers';

global.IS_REACT_ACT_ENVIRONMENT = true;

const render = (ui) => { const el = document.createElement('div'); const root = createRoot(el); act(() => root.render(ui)); return { el, root }; };

test('an account without a fetchable logo becomes a MOVO card in the picked finish', () => {
  const a = { id: 'c1', name: 'Tiny Rural Bank', institution_name: 'Tiny Rural Bank', account_type: 'card', cardKind: 'debit', mask: '3187', balance: 4915, currency: 'PHP' };
  const { el, root } = render(<CardArt a={a} show styleId="finish:platinum" cardNetwork="mastercard" />);
  const card = el.querySelector('.credit-card');
  expect(card.className).toContain('ccx-movo');
  expect(card.className).toContain('movo-platinum');
  expect(card.getAttribute('aria-label')).toBe('Tiny Rural Bank · MOVO');
  expect(el.querySelector('.ccx-name').textContent).toBe('Tiny Rural Bank');
  expect(el.querySelector('.ccx-sub').textContent).toBe('Financial Tracker');
  expect(el.querySelector('.ccx-type').textContent).toBe('Debit CardPlatinum');
  expect(el.querySelector('.ccx-watermark svg.movo-mark')).not.toBeNull();
  expect(el.querySelector('.ccx-net.net-mastercard')).not.toBeNull();
  expect(el.textContent).toContain('3187');
  act(() => root.unmount());
});

test('cash with no finish is a green MOVO card; a known bank keeps its own face and logo', () => {
  const cash = render(<CardArt a={{ id: 'k', name: 'Cash', account_type: 'cash', balance: 500, currency: 'PHP' }} show />);
  expect(cash.el.querySelector('.credit-card').className).toContain('movo-green');
  expect(cash.el.querySelector('.ccx-type').textContent).toBe('Cash');
  act(() => cash.root.unmount());
  const bpi = render(<CardArt a={{ id: 'b', name: 'BPI', institution_name: 'BPI', account_type: 'card', cardKind: 'debit', balance: 1, currency: 'PHP' }} show />);
  expect(bpi.el.querySelector('.credit-card').className).not.toContain('ccx-movo');
  expect(bpi.el.querySelector('.ccx-logo img')).not.toBeNull();
  expect(bpi.el.querySelector('.ccx-name').textContent).toBe('BPI');
  act(() => bpi.root.unmount());
});

test('credit cards show spent, limit and a utilization bar instead of the balance amount', () => {
  const a = { id: 'credit-1', name: 'AUB', institution_name: 'Asia United Bank', account_type: 'card', cardKind: 'credit', mask: '2556', balance: -522300, creditLimit: 800000, currency: 'PHP' };
  const { el, root } = render(<CardArt a={a} show />);
  expect(el.querySelector('.ccx-credit-usage')).not.toBeNull();
  expect(el.querySelector('.ccx-credit-values').textContent).toContain('Spent');
  expect(el.querySelector('.ccx-credit-values').textContent).toContain('Limit');
  expect(el.querySelector('.ccx-credit-values').textContent).toContain('₱522,300.00');
  expect(el.querySelector('.ccx-credit-values').textContent).toContain('₱800,000.00');
  expect(el.querySelector('[role="progressbar"]').getAttribute('aria-valuenow')).toBe('65');
  expect(el.querySelector('.ccx-credit-fill').style.width).toBe('65%');
  expect(el.querySelector('.ccx-balance')).toBeNull();
  act(() => root.unmount());
});

test('debit cards continue to show their balance without credit utilization', () => {
  const a = { id: 'debit-1', name: 'AUB', institution_name: 'Asia United Bank', account_type: 'card', cardKind: 'debit', balance: 522300, currency: 'PHP' };
  const { el, root } = render(<CardArt a={a} show />);
  expect(el.querySelector('.ccx-credit-usage')).toBeNull();
  expect(el.querySelector('.ccx-balance').textContent).toContain('522,300');
  act(() => root.unmount());
});

test('without a plan, cards are landscape, but the Portrait format sample still shows the portrait layout', () => {
  const a = { id: 'p', name: 'Atome', institution_name: 'Atome', account_type: 'card', cardKind: 'credit', balance: -559, currency: 'PHP' };
  const used = render(<CardArt a={a} show orientation="portrait" />);
  expect(used.el.querySelector('.credit-card').className).toContain('orientation-landscape');
  act(() => used.root.unmount());
  const sample = render(<CardArt a={a} show orientation="portrait" formatSample />);
  expect(sample.el.querySelector('.credit-card').className).toContain('orientation-portrait');
  act(() => sample.root.unmount());
});

describe('the iPhone build, where bank logos and packaged pictures are withheld', () => {
  const saved = process.env.REACT_APP_ASSET_POLICY;
  beforeEach(() => { process.env.REACT_APP_ASSET_POLICY = 'original-only'; });
  afterEach(() => { if (saved === undefined) delete process.env.REACT_APP_ASSET_POLICY; else process.env.REACT_APP_ASSET_POLICY = saved; });
  const bank = name => ({ id: name, name, institution_name: name, account_type: 'bank', balance: 1, currency: 'PHP' });

  test('each known bank shows its Google icon, and keeps its own drawn card colours when that icon cannot load', () => {
    const tints = ['BPI', 'Security Bank', 'GoTyme Bank'].map(name => {
      const { el, root } = render(<CardArt a={bank(name)} show />);
      const card = el.querySelector('.credit-card');
      expect(card.className).not.toContain('ccx-movo');
      expect(el.querySelector('.ccx-name').textContent).toBe(name);
      const logo = el.querySelector('.ccx-logo img');
      expect(logo.src).toMatch(/^https:\/\/www\.google\.com\/s2\/favicons\?/);
      act(() => logo.dispatchEvent(new Event('error', { bubbles: true })));
      expect(el.querySelector('img')).toBeNull();
      expect(el.querySelector('.ccx-logo svg.movo-mark')).not.toBeNull();
      expect(card.className).not.toContain('ccx-movo');
      const tint = card.style.getPropertyValue('--card-tint');
      act(() => root.unmount());
      return tint;
    });
    expect(new Set(tints).size).toBe(3);
  });

  test('unknown names stay MOVO green and a merchant colour scheme is not copied', () => {
    for (const name of ['Tiny Rural Bank', '7-Eleven']) {
      const { el, root } = render(<CardArt a={bank(name)} show />);
      expect(el.querySelector('.credit-card').className).toContain('movo-green');
      act(() => root.unmount());
    }
  });

  test("MOVO's drawn styles look as they do on the web; a packaged picture stays replaced", () => {
    const drawn = render(<CardArt a={bank('BPI')} show styleId={THEMES[0].id} />);
    expect(drawn.el.querySelector('svg.sticker-art')).not.toBeNull();
    act(() => drawn.root.unmount());
    const picture = render(<StickerArt theme={{ id: 'wp-x', wallpaper: true, ink: 'light', src: '/wallpapers/img/x.webp' }} />);
    expect(picture.el.querySelector('.sticker-art').getAttribute('src')).toMatch(/^data:image\/svg/);
    act(() => picture.root.unmount());
  });
});

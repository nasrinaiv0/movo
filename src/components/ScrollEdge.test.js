import fs from 'fs';
import path from 'path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { RootHeader, SubHeader } from './ui';

global.IS_REACT_ACT_ENVIRONMENT = true;

let host, root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

it.each([
  ['root', <RootHeader title="Wallet" onSearch={() => {}} />],
  ['sub', <SubHeader title="Appearance" onBack={() => {}} />],
])('gives the %s header a hidden progressive scroll edge', (_, header) => {
  act(() => root.render(header));
  const edge = host.querySelector('header.screen-header > .scroll-edge');
  expect(edge).not.toBeNull();
  expect(edge.getAttribute('aria-hidden')).toBe('true');
  expect(edge.children).toHaveLength(6);
  expect(edge.textContent).toBe('');
});

it('blurs more strongly toward the top and fades only the layers, never the container', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'LiquidGlass.css'), 'utf8');
  const radii = [1, 2, 3, 4, 5].map(n => {
    const rule = css.match(new RegExp(`scroll-edge > i:nth-child\\(${n}\\) \\{[^}]*backdrop-filter: blur\\((\\d+)px\\)`));
    return Number(rule && rule[1]);
  });
  expect(radii).toEqual([1, 2, 4, 8, 16]);
  const container = css.match(/\.movo-app \.screen-header > \.scroll-edge \{([^}]*)\}/)[1];
  expect(container).not.toMatch(/opacity|filter|mask/);
});

test("the iPhone app's header draws its own blur, so Home's web layers are off under it", () => {
  const app = fs.readFileSync(path.join(__dirname, '../App.css'), 'utf8');
  expect(app).toContain('.native-chrome main.screen .screen-header.home-header > .scroll-edge { display: none; }');
  // The other screens hide their whole web header instead.
  expect(app).toContain('.native-chrome main.screen .screen-header:not(.home-header),');
});

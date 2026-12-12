import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import JadeCards from './JadeCards';
import BalanceEngraving from './BalanceEngraving';
import { canAnimate } from '../lib/motion';
import { mountJadeScene } from '../lib/jadeScene';

jest.mock('../lib/motion', () => ({ canAnimate: jest.fn() }));
jest.mock('../lib/jadeScene', () => ({ mountJadeScene: jest.fn() }));

global.IS_REACT_ACT_ENVIRONMENT = true;
const webgl = window.WebGL2RenderingContext;
let root, host, scene;
beforeEach(() => {
  host = document.createElement('div');
  root = createRoot(host);
  window.WebGL2RenderingContext = function WebGL2() {};
  scene = { dispose: jest.fn(), setActive: jest.fn() };
  mountJadeScene.mockReturnValue(scene);
  canAnimate.mockReturnValue(true);
});
afterEach(() => {
  act(() => root.unmount());
  window.WebGL2RenderingContext = webgl;
  jest.clearAllMocks();
});

test('reduced motion and unsupported devices stay on the still illustration', async () => {
  canAnimate.mockReturnValue(false);
  await act(async () => root.render(<JadeCards />));
  expect(host.querySelector('.jade-cards').getAttribute('aria-hidden')).toBe('true');
  expect(host.querySelector('.intro-card')).not.toBeNull();
  canAnimate.mockReturnValue(true);
  window.WebGL2RenderingContext = undefined;
  await act(async () => root.render(<JadeCards key="unsupported" />));
  expect(mountJadeScene).not.toHaveBeenCalled();
});

test('context loss restores the still and releases the renderer only once', async () => {
  await act(async () => root.render(<JadeCards />));
  expect(scene.setActive).toHaveBeenCalledWith(true);
  const [node, lose] = mountJadeScene.mock.calls[0];
  node.classList.add('jade-ready');
  lose();
  expect(node.classList.contains('jade-ready')).toBe(false);
  act(() => root.render(null));
  expect(scene.dispose).toHaveBeenCalledTimes(1);
});

test('when motion is disabled during a session the illustration stops', async () => {
  await act(async () => root.render(<JadeCards />));
  canAnimate.mockReturnValue(false);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(scene.dispose).toHaveBeenCalledTimes(1);
});

test('the engraving leaves actual trends and chart preferences alone', () => {
  for (const props of [{ trend: [1, 3] }, { trend: [1, 1], style: 'off' }, { trend: [1, 1], style: 'bars' }]) {
    act(() => root.render(<BalanceEngraving {...props} />));
    expect(host.firstChild).toBeNull();
  }
  act(() => root.render(<BalanceEngraving trend={[1, 1]} />));
  expect(host.firstChild.getAttribute('aria-hidden')).toBe('true');
});

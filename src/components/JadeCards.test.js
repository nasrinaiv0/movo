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
  scene = { dispose: jest.fn(), setActive: jest.fn(), setPose: jest.fn() };
  mountJadeScene.mockReturnValue(scene);
  canAnimate.mockReturnValue(true);
});
afterEach(() => {
  act(() => root.unmount());
  window.WebGL2RenderingContext = webgl;
  jest.clearAllMocks();
});

test('reduced motion and unsupported devices start with the gold print outside WebGL', async () => {
  canAnimate.mockReturnValue(false);
  await act(async () => root.render(<JadeCards />));
  expect(host.querySelector('.jade-cards').getAttribute('aria-hidden')).toBe('true');
  expect(host.querySelectorAll('.intro-card img')).toHaveLength(3);
  expect(host.querySelector('.intro-card img:not([hidden])').dataset.finish).toBe('Gold');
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

test('all three prints follow the silent loop without WebGL, and motion can stop and resume', async () => {
  window.WebGL2RenderingContext = undefined;
  const art = animated => <div className="intro-art">
    <video data-playing="true" /><JadeCards animated={animated} />
  </div>;
  await act(async () => root.render(art(true)));
  const player = host.querySelector('video');
  const face = () => host.querySelector('.intro-card img:not([hidden])').dataset.finish;
  const seek = seconds => {
    player.currentTime = seconds;
    player.dispatchEvent(new Event('seeked'));
  };
  for (const [seconds, finish] of [[1, 'Gold'], [4, 'Platinum'], [7, 'Silver'], [0, 'Gold']]) {
    seek(seconds);
    expect(face()).toBe(finish);
  }
  await act(async () => root.render(art(false)));
  seek(4);
  expect(face()).toBe('Gold');
  await act(async () => root.render(art(true)));
  expect(face()).toBe('Platinum');
  expect(mountJadeScene).not.toHaveBeenCalled();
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

import { renderMode } from './policy';
import { applyIosInterface } from '../lib/iosInterface';

const running = { visible: true, foreground: true };
test('stops when hidden and holds still when motion is limited', () => {
  expect(renderMode(running)).toBe('live');
  for (const flag of ['lowPower', 'reduced', 'paused', 'saveData']) {
    expect(renderMode({ ...running, [flag]: true })).toBe('still');
    expect(renderMode({ ...running, [flag]: true, suspended: true })).toBe('suspended');
  }
  for (const flag of ['foreground', 'visible']) expect(renderMode({ ...running, [flag]: false })).toBe('suspended');
});
test('iOS power mode is ephemeral', () => {
  const root = document.createElement('div');
  applyIosInterface({ lowPower: true }, root);
  expect(root.classList.contains('movo-low-power')).toBe(true);
  applyIosInterface({ lowPower: false }, root);
  expect(root.classList.contains('movo-low-power')).toBe(false);
});

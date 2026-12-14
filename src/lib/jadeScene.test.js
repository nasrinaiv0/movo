import { jadeRenderWidth } from './jadeScene';

test('the welcome cards render at the screen density, up to 3x and 800 device pixels', () => {
  expect(jadeRenderWidth(258, 3)).toBe(774);
  expect(jadeRenderWidth(258, 2)).toBe(516);
  expect(jadeRenderWidth(258, 1)).toBe(387);
  expect(jadeRenderWidth(300, 4)).toBe(800);
  expect(jadeRenderWidth(162, undefined)).toBe(243);
});

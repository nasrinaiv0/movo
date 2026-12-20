import { jadeRenderWidth, printCanvas } from './jadeScene';

test('the welcome cards render at the screen density, up to 3x and 800 device pixels', () => {
  expect(jadeRenderWidth(258, 3)).toBe(774);
  expect(jadeRenderWidth(258, 2)).toBe(516);
  expect(jadeRenderWidth(258, 1)).toBe(387);
  expect(jadeRenderWidth(300, 4)).toBe(800);
  expect(jadeRenderWidth(162, undefined)).toBe(243);
});

test('a visible print fills the entire texture even when CSS shrinks it for a phone', () => {
  const drawImage = jest.fn();
  const context = jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage });
  try {
    const img = { naturalWidth: 800, naturalHeight: 510, width: 178, height: 113 };
    const surface = printCanvas(img);
    expect([surface.width, surface.height]).toEqual([800, 510]);
    expect(drawImage).toHaveBeenCalledWith(img, 0, 0, 800, 510);
  } finally {
    context.mockRestore();
  }
});

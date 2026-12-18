jest.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: jest.fn() } }));
jest.mock('tesseract.js', () => ({ createWorker: jest.fn() }));

test.each([['android', false], ['ios', true], ['web', true]])(
  '%s loads the packaged OCR model with gzip=%s',
  async (platform, gzip) => {
    jest.resetModules();
    const { Capacitor } = require('@capacitor/core');
    const { createWorker } = require('tesseract.js');
    Capacitor.getPlatform.mockReturnValue(platform);
    createWorker.mockResolvedValue({ recognize: async () => ({ data: { text: 'Sample' } }) });
    const { readImageText } = require('./ocr');
    await expect(readImageText(new File(['sample'], 'test.png', { type: 'image/png' }))).resolves.toBe('Sample');
    expect(createWorker).toHaveBeenCalledWith('eng', 1, expect.objectContaining({ langPath: '/ocr/lang', gzip }));
  }
);

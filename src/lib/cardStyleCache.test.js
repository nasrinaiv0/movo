import 'fake-indexeddb/auto';
import { keepCardStyleFiles, localStyleUrl, hasKeptStyleFile, warmCardStyles, isStyleFileKey, resetCardStyleCacheForTests } from './cardStyleCache';
import { cardStyleFiles } from './cardStyleDownloads';
import { WALLPAPER_THEMES } from './stickers';
import { CARD_ART_THEMES } from './cardArt';
import { Capacitor } from '@capacitor/core';

const webp = () => { const b = new Uint8Array(32); b.set([82, 73, 70, 70], 0); b.set([87, 69, 66, 80], 8); return b.buffer; };
const mp4 = () => { const b = new Uint8Array(32); b.set([102, 116, 121, 112], 4); return b.buffer; };
const reply = (buffer) => Promise.resolve({ ok: true, headers: { get: () => String(buffer.byteLength) }, arrayBuffer: () => Promise.resolve(buffer) });

let urls = 0;
beforeEach(() => {
  localStorage.clear();
  global.indexedDB = new IDBFactory();
  URL.createObjectURL = jest.fn(() => `blob:style-${(urls += 1)}`);
  URL.revokeObjectURL = jest.fn();
  global.fetch = jest.fn(url => reply(String(url).endsWith('.mp4') ? mp4() : webp()));
  resetCardStyleCacheForTests();
});

describe('chosen card styles are kept on the device (owner, 2026-12-07)', () => {
  const picture = WALLPAPER_THEMES.find(t => !t.video);
  const live = WALLPAPER_THEMES.find(t => t.video);

  test('a picture style keeps its picture and thumbnail; Live also its video; drawn styles need nothing', () => {
    expect(cardStyleFiles([picture.id]).map(f => f.key)).toEqual([picture.src, picture.thumb]);
    expect(cardStyleFiles([live.id]).map(f => f.key)).toEqual([live.src, live.thumb, live.video]);
    expect(cardStyleFiles(['finish:gold', 'neon-waves', ''])).toEqual([]);
    expect(cardStyleFiles(['storage:anime/sky.webp'])).toEqual([]);
    expect(cardStyleFiles(['storage:anime/sky.webp'], { premium: true }).map(f => f.key)).toEqual(['storage:anime/sky.webp']);
  });

  test('MOVO’s own pictures are kept on the web, Premium ones only with Pro, and never copied inside the phone apps', () => {
    const [free, paid, moving] = ['Scenery', 'Premium', 'Live'].map(genre => CARD_ART_THEMES.find(theme => theme.genre === genre));
    expect(cardStyleFiles([free.id]).map(f => f.key)).toEqual([free.src, free.thumb]);
    expect(cardStyleFiles([moving.id]).map(f => f.key)).toEqual([moving.src, moving.thumb, moving.video]);
    expect(cardStyleFiles([paid.id])).toEqual([]);
    expect(cardStyleFiles([paid.id], { premium: true }).map(f => f.key)).toEqual([paid.src, paid.thumb]);
    const native = jest.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    expect(cardStyleFiles([free.id, paid.id, moving.id], { premium: true })).toEqual([]);
    native.mockRestore();
  });

  test('only same-origin wallpaper files and premium sticker paths can be kept', () => {
    expect(isStyleFileKey('/card-art/live-01.mp4')).toBe(true);
    expect(isStyleFileKey('/card-art/../secret.webp')).toBe(false);
    expect(isStyleFileKey('/card-art/a/b.webp')).toBe(false);
    expect(isStyleFileKey('/wallpapers/img/w001.webp')).toBe(true);
    expect(isStyleFileKey('/wallpapers/live/l01.mp4')).toBe(true);
    expect(isStyleFileKey('https://example.com/w001.webp')).toBe(false);
    expect(isStyleFileKey('/wallpapers/../secret.webp')).toBe(false);
    expect(isStyleFileKey('storage:../x.webp')).toBe(false);
  });

  test('downloads once, shows the local copy, and reads it back next session without the network', async () => {
    const files = cardStyleFiles([live.id]);
    expect(localStyleUrl(live.src, live.src)).toBe(live.src);
    await keepCardStyleFiles(files);
    expect(global.fetch).toHaveBeenCalledTimes(3);
    expect(localStyleUrl(live.src, live.src)).toMatch(/^blob:/);
    expect(localStyleUrl(live.video, live.video)).toMatch(/^blob:/);
    await keepCardStyleFiles(files);
    expect(global.fetch).toHaveBeenCalledTimes(3);

    resetCardStyleCacheForTests();
    expect(hasKeptStyleFile(live.src)).toBe(true);
    expect(localStyleUrl(live.src, live.src)).toBe(''); // waits for the kept copy rather than fetching the network one
    await warmCardStyles();
    expect(localStyleUrl(live.src, live.src)).toMatch(/^blob:/);
    await keepCardStyleFiles(files);
    expect(global.fetch).toHaveBeenCalledTimes(3);
  });

  test('a file that is not the expected type is never kept, and the network copy is still shown', async () => {
    global.fetch = jest.fn(() => reply(new Uint8Array([60, 104, 116, 109, 108, 62, 0, 0, 0, 0, 0, 0]).buffer));
    await keepCardStyleFiles(cardStyleFiles([picture.id]));
    expect(hasKeptStyleFile(picture.src)).toBe(false);
    expect(localStyleUrl(picture.src, picture.src)).toBe(picture.src);
  });

  test('offline: nothing is kept and the network copy is shown', async () => {
    global.fetch = jest.fn(() => Promise.reject(new Error('offline')));
    await keepCardStyleFiles(cardStyleFiles([picture.id]));
    expect(localStyleUrl(picture.thumb, picture.thumb)).toBe(picture.thumb);
  });

  test('a premium sticker is fetched with its signed URL and kept under its sticker id', async () => {
    const resolve = jest.fn(() => Promise.resolve('https://project.supabase.co/storage/v1/object/sign/premium-stickers/anime/sky.webp?token=t'));
    await keepCardStyleFiles([{ key: 'storage:anime/sky.webp', resolve }]);
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(localStyleUrl('storage:anime/sky.webp')).toMatch(/^blob:/);
  });
});

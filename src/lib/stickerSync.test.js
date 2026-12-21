import { combineArtwork, publishSettings } from './preferenceReplication';

const art = (id, src = 'data:image/png;base64,YQ==') => ({ id, name: id, src, custom: true });
const a = art('a'), b = art('b'), c = art('c');

test('concurrent additions and explicit removals merge against each server revision', () => {
  const d = art('d');
  const merged = combineArtwork(['a', 'b'], [c, a], [d, b], ['b']);
  expect(merged).toEqual([c, d]);
  expect(combineArtwork(['c', 'd'], merged, [])).toEqual([]);
  expect(combineArtwork(['c', 'd'], [d], [c, d])).toEqual([c, d]);
});

test('incompatible artwork sharing an ID cannot silently replace either original', async () => {
  const changed = art('a', 'data:image/png;base64,Yg==');
  const save = jest.fn();
  await expect(publishSettings({
    owner: 'owner', baseline: { base: {}, stickerIds: ['a'], stamp: 'v1' }, local: {}, art: [a],
    read: async () => ({ prefs: {}, updated_at: 'v2', stickers: [changed] }),
    current: () => true, save,
  })).rejects.toMatchObject({ code: 'sticker_conflict' });
  expect(save).not.toHaveBeenCalled();
  expect(a.src).toBe('data:image/png;base64,YQ==');
  expect(changed.src).toBe('data:image/png;base64,Yg==');
});

test('a duplicate or invalid bitmap cannot authorize a partial replacement', () => {
  for (const remote of [[b, b], [art('x', 'https://invalid.example')], [art('z', 'data:image/svg+xml;base64,YQ==')]]) {
    expect(() => combineArtwork([], [a], remote)).toThrow('sticker_conflict');
  }
});

test('rebase edits made after the outgoing snapshot without resurrecting removed images', () => {
  expect(combineArtwork(['a'], [b,a], [a,c])).toEqual([b,a,c]);
  expect(combineArtwork(['a'], [], [a,c], ['a'])).toEqual([c]);
  expect(combineArtwork(['a'], [b,a], [c])).toEqual([b,c]);
  expect(combineArtwork(['a'], [a], [])).toEqual([]);
});

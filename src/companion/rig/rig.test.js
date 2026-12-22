import fs from 'fs';
import path from 'path';
import { palettes, pattern } from './pattern';
import { hasLight, makeSkin, setLight } from './mesh';
import { clips, pose } from './pose';
import { states } from '../../lib/ariesArt';
import { ZODIAC } from '../../lib/homeHero';

test('all fourteen classic expressions and the twelve existing style IDs are preserved', () => {
  expect(Object.keys(palettes)).toEqual(ZODIAC.map(o => o.id));
  expect(clips).toEqual(expect.arrayContaining(states.map(s => s.id)));
  expect(() => pattern('__proto__')).toThrow();
});
test.each(Object.keys(palettes))('bounded skin, grounded joints and finite clips for %s', sign => {
  const full = makeSkin(sign);
  const low = makeSkin(sign, { low: true, costume: 'halloween' });
  expect(low.mesh.geometry.index.count).toBeLessThan(full.mesh.geometry.index.count);
  expect(full.mesh.geometry.index.count / 3).toBeLessThan(50000);
  expect(full.actors).toHaveLength(['gemini','pisces'].includes(sign) ? 2 : 1);
  for (const model of [full, low]) {
    const attr = model.mesh.geometry.attributes;
    expect(Object.values(attr).every(buffer => buffer.array.every(Number.isFinite))).toBe(true);
    expect(attr.skinIndex.array.every(i => i < model.mesh.skeleton.bones.length)).toBe(true);
    expect(model.mesh.geometry.index.array.every(i => i < attr.position.count)).toBe(true);
    const feet = model.bones.FootLeft?.position.clone();
    for (const clip of clips) {
      pose(model, clip, .67, 300, -200);
      model.mesh.updateMatrixWorld(true);
      expect(model.mesh.skeleton.bones.every(b => b.matrixWorld.elements.every(Number.isFinite))).toBe(true);
      if (feet) expect(model.bones.FootLeft.position.equals(feet)).toBe(true);
    }
    // Every hair layer reuses the skin, and nothing grows over the eyes, horns or hooves.
    const fur = model.coat.geometry;
    expect(fur.index.count).toBeLessThan(model.mesh.geometry.index.count);
    expect(fur.attributes.position).toBe(attr.position);
    fur.index.array.forEach(i => { if (attr.finish.getY(i) !== 0 && attr.finish.getY(i) !== 3) throw new Error('fur on a hard surface'); });
    expect(model.layers(999)).toBe(48);
    expect(fur.instanceCount).toBe(48);
    expect(model.layers(0)).toBe(4);
    pose(model, 'sleeping', 1);
    expect(model.bones.EyeLeft.scale.y).toBeLessThan(.01);
    pose(model, 'speaking', .8);
    expect(model.bones.Voice.scale.y).toBeGreaterThan(.1);
    model.dispose();
  }
});

test('angry and sad are different faces, and happy does not frown', () => {
  const model = makeSkin('aries');
  const face = action => {
    pose(model, action, 1);
    const [left, right] = model.lids.map(lid => lid.clone());
    return { brow: Math.sign(model.bones.BrowRight.rotation.z), slant: Math.sign(right.y), mirrored: left.y === -right.y, turned: model.bones.Mouth.rotation.z !== 0 };
  };
  expect(face('angry')).toEqual({ brow: 1, slant: 1, mirrored: true, turned: true });
  expect(face('sad')).toEqual({ brow: -1, slant: -1, mirrored: true, turned: true });
  expect(face('happy')).toEqual({ brow: -1, slant: -1, mirrored: true, turned: false });
  model.dispose();
});

test('a reopened stage reuses the finished model instead of building it again', () => {
  const first = makeSkin('leo', { accent: 'sea' });
  const again = makeSkin('leo', { accent: 'sea' });
  const other = makeSkin('leo', { accent: 'plum' });
  expect(again.mesh.geometry.attributes.position.array).toBe(first.mesh.geometry.attributes.position.array);
  expect(other.mesh.geometry.attributes.color.array).not.toBe(first.mesh.geometry.attributes.color.array);
  expect(again.bones.Head).not.toBe(first.bones.Head);
  [first, again, other].forEach(model => model.dispose());
});

test('shoulders and hips bend with the body while the limbs below follow their own joint', () => {
  const model = makeSkin('leo');
  const { skinWeight, skinIndex } = model.mesh.geometry.attributes;
  const names = model.mesh.skeleton.bones.map(b => b.name);
  const shared = new Set();
  for (let i = 0; i < skinWeight.count; i++) {
    const pull = [0, 1, 2, 3].map(k => skinWeight.array[i * 4 + k]);
    expect(Math.abs(pull.reduce((a, b) => a + b) - 1)).toBeLessThan(1e-5);
    if (pull[1] > .2) shared.add([0, 1].map(k => names[skinIndex.array[i * 4 + k]]).sort().join('+'));
  }
  expect([...shared].sort()).toEqual(['ArmLeft+Chest', 'ArmRight+Chest', 'Chest+FootLeft', 'Chest+FootRight']);
  model.dispose();
});

describe('soft light from Blender', () => {
  const file = sign => {
    const raw = fs.readFileSync(path.join(__dirname, '../../assets/companion/light', 'light-' + sign + '.bin'));
    return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
  };
  test.each(Object.keys(palettes))('the stored light for %s fits its current shape, with and without a hat', sign => {
    setLight(sign, file(sign));
    for (const options of [{}, { low: true }, { costume: 'halloween' }, { costume: 'christmas', low: true }]) {
      const model = makeSkin(sign, options);
      expect(model.mesh.geometry.attributes.color.array.every(n => n >= 0 && n <= 1)).toBe(true);
      model.dispose();
    }
    // A light that no longer fits is dropped while the model is built.
    expect(hasLight(sign)).toBe(true);
  });
  test('a light for another shape is dropped, and the companion still appears', () => {
    setLight('taurus', file('pisces'));
    expect(hasLight('taurus')).toBe(true);
    const model = makeSkin('taurus');
    expect(hasLight('taurus')).toBe(false);
    expect(model.mesh.geometry.attributes.position.count).toBeGreaterThan(1000);
    model.dispose();
  });
  test('a cut-off file is ignored', () => {
    setLight('virgo', new Uint8Array(20).buffer);
    setLight('scorpio', new Uint8Array(3).buffer);
    expect(makeSkin('scorpio').mesh.geometry.attributes.position.count).toBeGreaterThan(1000);
  });
});

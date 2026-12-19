import { palettes, pattern } from './pattern';
import { makeSkin } from './mesh';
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
    pose(model, 'sleeping', 1);
    expect(model.bones.EyeLeft.scale.y).toBeLessThan(.01);
    pose(model, 'speaking', .8);
    expect(model.bones.Voice.scale.y).toBeGreaterThan(.1);
    model.dispose();
  }
});

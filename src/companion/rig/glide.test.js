import { makeSkin } from './mesh';
import { pose } from './pose';
import { GLIDE, glide } from './glide';

const setup = () => {
  const rig = makeSkin('aries', { low: true });
  const change = glide(rig.bones, rig.lids);
  const draw = (action, t) => { change.watch(action, t); pose(rig, action, t, 0, 0, false); change.apply(); };
  const face = () => [...rig.bones.Head.quaternion.toArray(), ...rig.bones.ArmLeft.quaternion.toArray(), ...rig.bones.Voice.scale.toArray(), ...rig.lids[0].toArray()];
  return { rig, draw, face };
};
const apart = (a, b) => Math.max(...a.map((n, i) => Math.abs(n - b[i])));

test('a new expression starts from the pose on screen and arrives fully', () => {
  const { rig, draw, face } = setup();
  draw('happy', 2);
  const before = face();
  draw('sad', 0);
  expect(apart(face(), before)).toBeLessThan(1e-4);
  draw('sad', GLIDE / 2);
  expect(apart(face(), before)).toBeGreaterThan(.05);
  draw('sad', GLIDE + .01);
  const after = face();
  pose(rig, 'sad', GLIDE + .01, 0, 0, false);
  expect(apart(face(), after)).toBe(0);
  rig.dispose();
});

test('the first pose and a running gesture are never altered', () => {
  const { rig, draw, face } = setup();
  for (const t of [0, .1, .2, 1]) {
    draw('waving', t);
    const shown = face();
    pose(rig, 'waving', t, 0, 0, false);
    expect(apart(face(), shown)).toBe(0);
  }
  // Playing the same gesture again also starts from where it was.
  draw('waving', .7);
  const raised = face();
  draw('waving', 0);
  expect(apart(face(), raised)).toBeLessThan(1e-4);
  rig.dispose();
});

test('a frown never spins the mouth round', () => {
  const { rig, draw } = setup();
  draw('happy', 2);
  for (let t = 0; t <= GLIDE; t += .02) {
    draw('sad', t);
    expect([0, Math.PI]).toContainEqual(expect.closeTo(Math.abs(rig.bones.Mouth.rotation.z), 5));
  }
  rig.dispose();
});

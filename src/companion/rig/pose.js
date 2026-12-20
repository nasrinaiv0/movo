// Animation is a deterministic function of local *visible* elapsed time.
// Same evaluator samples export clips and poses for mobile and offline renders.
const wave = Math.sin;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const smooth = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
const blink = (time, at) => Math.max(0, 1 - Math.abs(time - at) / .105);
export const clips = ['welcome', 'happy', 'thinking', 'celebrate', 'reminder', 'sleeping', 'shy', 'love', 'focused',
  'surprised', 'cheering', 'waving', 'sad', 'angry', 'listening', 'speaking', 'calculating', 'saving',
  'reading', 'calendar', 'garden', 'umbrella', 'shopping', 'wallet', 'dancing', 'relaxing', 'armor',
  'challenge', 'income', 'expense', 'transfer', 'duplicate', 'upgrade', 'goodbye', 'curious', 'excited', 'encouraging', 'sunny', 'raincoat', 'telescope'];

export function pose({ bones, actors }, action, t, x = 0, y = 0, entrance = true) {
  const enter = entrance ? 1 - smooth(t / .6) : 0;
  const sleep = action === 'sleeping' || action === 'relaxing';
  const thought = ['thinking','calculating','reading','calendar','wallet','curious'].includes(action);
  const cheer = ['cheering','celebrate','challenge','dancing','excited','upgrade'].includes(action);
  const warn = ['sad','angry','duplicate','umbrella'].includes(action);
  const talk = action === 'speaking';
  const attention = action === 'listening';
  const waveHi = ['waving','goodbye','encouraging'].includes(action);
  const money = ['income','expense','saving','transfer'].includes(action);
  for (const actor of actors) {
    const { prefix, speed, sign } = actor;
    const fish = sign === 'pisces';
    const bone = id => bones[prefix + id];
    const time = t * speed + (prefix ? .37 : 0);
    const cycle = time % 10.2;
    const breathing = wave(time * (sleep ? 1.43 : 2.45));
    const entering = enter * (prefix ? -1 : 1);
    const swing = wave(time * (cheer ? 7.4 : 2.7));
    const receive = money ? smooth((t - .12) / .4) * (1 - smooth((t - .86) / .5)) : 0;
    const greeting = waveHi ? smooth(t / .21) * (1 - smooth((t - 1.38) / .32)) : 0;
    const lift = cheer ? smooth((t - .12) / .31) * (1 - smooth((t - 1.45) / .55)) : 0;
    const settle = Math.exp(-t * 5) * wave(12 * t);
    const base = bone('Base'), chest = bone('Chest'), head = bone('Head');
    const lean = action === 'telescope' ? .09 * wave(time * 1.47) : (sleep ? -.15 : thought ? .1 : attention ? .16 : action === 'shy' ? -.11 : 0);
    const dance = action === 'dancing';
    const closed = sleep ? 1 : Math.max(blink(cycle, 2.1), blink(cycle, 5.6), blink(cycle, 5.93), blink(cycle, 9.4));
    const target = clamp(x, -1, 1) * .18;
    const looks = .032 * wave(time * 1.55) + (prefix ? -.19 : sign === 'gemini' ? .14 : 0) + (thought ? -.11 : 0);
    const nod = action === 'expense' || action === 'encouraging' ? .24 * Math.max(0, wave(t * 7)) * Math.exp(-t * 1.5) : 0;
    base.rotation.y = -.64 * entering + (action === 'goodbye' ? -.48 * smooth(t / 1.5) : 0);
    base.rotation.z = fish ? (prefix ? -.85 : .8) + .12 * swing : 0;
    if (fish) {
      // Rotate around the swimmer's centre, never around the stage floor.
      const d = 110 * actor.size;
      base.position.x = (prefix ? 40 : -38) + Math.sin(base.rotation.z) * d + 3 * swing;
      base.position.y = (prefix ? 3 : 72) + (1 - Math.cos(base.rotation.z)) * d + 4 * breathing;
    }
    chest.rotation.set(sleep ? .09 : .017 * breathing + .065 * receive, -.06 * swing + target * .4, (dance ? .15 : .021) * swing - .07 * entering);
    const compression = (sleep ? .14 : 0) + enter * .15 + (cheer ? .07 * Math.max(0, wave(t * 11)) : 0);
    chest.scale.set(1 + .24 * compression, 1 + .012 * breathing - compression, 1 + .015 * breathing);
    head.rotation.set(.027 * breathing + (sleep ? .24 : warn ? .09 : attention ? -.07 : .012)
      + clamp(y, -1, 1) * .13 + nod + .1 * receive - .09 * lift,
    target + looks + .17 * entering, lean + .044 * wave(time * 1.37) + .064 * settle - (cheer ? swing * .12 : 0));
    const gape = talk ? .16 + .83 * Math.abs(wave(t * 14) * wave(t * 5.9)) :
      action === 'surprised' ? 1 : cheer || action === 'happy' || action === 'sunny' || action === 'income' ? .72 : sleep ? .18 : 0;
    bone('Mouth').scale.set(gape ? .001 : 1, gape ? .001 : warn ? -.52 : 1, 1);
    bone('Voice').scale.set(gape ? (sleep ? .27 : .92) : .001, gape || .001, 1);
    for (const s of [-1, 1]) {
      const side = s === -1 ? 'Left' : 'Right';
      const eye = bone('Eye' + side);
      const lid = bone('Lid' + side);
      const brow = bone('Brow' + side);
      const squint = action === 'telescope' && s === -1 ? .22 : action === 'focused' ? .75 : action === 'surprised' ? 1.15 : 1;
      eye.scale.set(1, Math.max(.001, squint * (1 - closed)), Math.max(.001, 1 - closed));
      eye.rotation.set(clamp(y, -1, 1) * .26, clamp(x, -1, 1) * .24 + looks, 0);
      lid.scale.setScalar(closed > .45 ? closed : .001);
      lid.rotation.z = -.09 * s;
      brow.rotation.z = (warn || sleep ? -.35 : thought && s === 1 ? -.24 : action === 'focused' ? .35 : .08) * s;
      brow.scale.y = action === 'surprised' || attention ? 1.75 : 1;
      const ear = bone('Ear' + side);
      if (ear) ear.rotation.z = s * ((warn ? -.15 : .03) + .04 * breathing + (fish ? .21 * swing : 0)
        + (attention ? .16 : 0) + .24 * Math.exp(-18 * (cycle - (s === 1 ? 2.23 : 7.1)) ** 2) * wave(time * 23));
      const arm = bone('Arm' + side);
      if (arm) {
        const waveArm = s === (prefix ? -1 : 1) ? greeting : 0;
        const raise = waveArm * (1.86 + wave(t * 14) * .26) + 1.48 * lift;
        const hold = ['garden','umbrella','shopping','reading','saving','armor','calendar','wallet'].includes(action);
        arm.rotation.set(.04 * breathing - .95 * receive - (hold ? .6 : 0) - (thought && s === -1 ? .9 : 0),
          -s * .2 * receive, s * (.05 * swing + raise + (hold ? .42 : 0) + .26 * receive + (attention ? .1 : 0)));
        bone('Hand' + side).rotation.z = s * (waveArm * wave(14 * t - .56) * .45 + .07 * breathing);
        bone('Foot' + side).rotation.x = dance ? -.34 * Math.max(0, s * swing) : -.08 * Math.max(0, s * swing - .78);
      }
    }
    const scarf = bone('Scarf');
    if (scarf) scarf.rotation.z = .09 * wave(time * 2.6 - .37) + .27 * settle + .21 * lift + .17 * greeting;
    const tail = bone('Tail');
    if (tail) tail.rotation.z = (fish ? .29 : .08) * wave(time * 3.4 - .3);
    const crest = bone('Crest');
    if (crest) crest.rotation.z = (sign === 'libra' ? .12 : .04) * wave(time * 2.2 - .4);
    const bow = bone('Bow');
    if (bow) bow.rotation.z = .1 * breathing;
    const hat = bone('Hat');
    if (hat) hat.rotation.z = .075 * wave(time * 2.4 - .31);
  }
}

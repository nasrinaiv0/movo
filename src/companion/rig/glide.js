import { Quaternion, Vector2, Vector3 } from 'three';

// Seconds a companion takes to move from one expression to the next.
export const GLIDE = .32;
const ease = k => k * k * (3 - 2 * k);

// Every gesture is worked out from its own start, so a change of gesture would jump to a new pose in one frame.
// This remembers the pose on screen and carries it over into the new gesture. It never delays the new gesture itself.
export function glide(bones, lids) {
  const parts = Object.values(bones).map(bone => ({ bone, turn: new Quaternion(), at: new Vector3(), size: new Vector3(), now: new Quaternion() }));
  const brims = lids.map(lid => ({ lid, was: new Vector2(), now: new Vector2() }));
  let action, clock = 0, active = false;
  return {
    // Call before the new pose is set.
    watch(next, t) {
      const changed = action !== undefined && (next !== action || t < clock);
      if (changed) {
        for (const p of parts) { p.turn.copy(p.bone.quaternion); p.at.copy(p.bone.position); p.size.copy(p.bone.scale); }
        for (const b of brims) b.was.copy(b.lid);
        active = true;
      }
      action = next;
      clock = t;
    },
    // Call after it, and before drawing.
    apply() {
      if (!active) return;
      if (clock >= GLIDE) { active = false; return; }
      const k = ease(Math.max(0, clock) / GLIDE);
      for (const p of parts) {
        const { bone } = p;
        // A mouth turns over for a frown. Halfway it closes instead of spinning round.
        if (bone.name.endsWith('Mouth')) {
          if (k < .5) { bone.quaternion.copy(p.turn); bone.scale.copy(p.size); }
          continue;
        }
        p.now.copy(bone.quaternion);
        bone.quaternion.slerpQuaternions(p.turn, p.now, k);
        bone.position.lerpVectors(p.at, bone.position, k);
        bone.scale.lerpVectors(p.size, bone.scale, k);
      }
      for (const b of brims) { b.now.copy(b.lid); b.lid.lerpVectors(b.was, b.now, k); }
    },
  };
}

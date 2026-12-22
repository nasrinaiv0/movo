// Decides from the gaps between frames whether the current detail is too heavy for this device.
// One long pause can be the app itself. A run of them, or steady lateness, is the drawing.
const WINDOW = 30;      // drawn frames looked at together
const LATE = 30;        // ms: slower than about 33 frames a second
const CAPPED = 34;      // ms: Low Power Mode holds every page at 30 frames a second, which is not lateness
const STALLED = 120;    // ms: the whole page feels stuck
export function pacing() {
  let frames = 0, score = 0, rhythm = CAPPED;
  return {
    add(gap, drew = true) {
      if (gap > 4) rhythm = Math.min(rhythm, gap);
      if (!drew) return 'fine';
      frames++;
      score += gap > STALLED ? 5 : gap > Math.max(LATE, rhythm * 1.6) ? 1 : 0;
      const slow = score > 18;
      if (slow || frames === WINDOW) { frames = 0; score = 0; }
      return slow ? 'slow' : 'fine';
    },
  };
}

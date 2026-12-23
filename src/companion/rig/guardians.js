import { leo } from './sitting.js';
import { aries } from './standing.js';

// One recipe per sign: how it is drawn, how its body stands and where it looks at rest.
export const guardians = {
  aries: { draw: aries, plan: 'stand', yaw: .62, gaze: -.42 },
  leo: { draw: leo, plan: 'sit', yaw: .3, gaze: -.16 },
};

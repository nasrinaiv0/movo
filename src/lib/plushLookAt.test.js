import { getPlushLookAngles } from './plushLookAt';

const bounds = { left: 20, top: 40, width: 100, height: 200 };
test.each([
  ['center stays neutral', bounds, 70, 140, { pitch: 0, yaw: 0 }],
  ['right and top', bounds, 120, 40, { pitch: 8, yaw: 10 }],
  ['left and bottom', bounds, 20, 240, { pitch: -8, yaw: -10 }],
  ['clamps outside', bounds, 10000, -10000, { pitch: 8, yaw: 10 }],
  ['half angle', bounds, 95, 90, { pitch: 4, yaw: 5 }],
  ['zero size', {...bounds, width: 0}, 70, 140, { pitch: 0, yaw: 0 }],
  ['invalid point', bounds, NaN, 140, { pitch: 0, yaw: 0 }],
  ['invalid bounds', {...bounds, top: Infinity}, 70, 140, { pitch: 0, yaw: 0 }],
])('%s', (_name, rect, x, y, expected) => expect(getPlushLookAngles(rect, x, y)).toEqual(expected));

import { pacing } from './pacing';

const run = gaps => { const pace = pacing(); return gaps.map(gap => pace.add(gap)).indexOf('slow'); };

test('smooth, capped and briefly interrupted drawing keeps full detail', () => {
  expect(run(Array(300).fill(16.7))).toBe(-1);
  expect(run(Array(300).fill(33.4))).toBe(-1);
  expect(run([...Array(20).fill(16), 900, 240, ...Array(60).fill(16)])).toBe(-1);
  expect(run(Array.from({ length: 300 }, (_, i) => i % 4 ? 16 : 34))).toBe(-1);
});
test('steady lateness steps down, and a stuck page does so within four frames', () => {
  expect(run([16, ...Array(60).fill(42)])).toBe(19);
  expect(run(Array(60).fill(60))).toBe(18);
  expect(run(Array(60).fill(700))).toBe(3);
});
test('a resting character is judged only by the frames it draws', () => {
  const pace = pacing();
  const verdicts = Array.from({ length: 120 }, (_, i) => pace.add(i % 3 ? 16 : 45, i % 3 === 0));
  // The first frame arrives before the display's rhythm is known, so it is not counted.
  expect(verdicts.indexOf('slow')).toBe(19 * 3);
});

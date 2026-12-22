import { chartDate, chartGeometry, nearestIndex, periodChange, steppedIndex } from './marketChart';

const points = [5, 4, 7].map((value, i) => ({ date: `2026-12-0${i + 1}`, value }));

test('keeps every point inside the plot with the highest value at the top', () => {
  const { marks, low, high, area } = chartGeometry(points);
  expect(marks.map(mark => mark.x)).toEqual([0, 50, 100]);
  expect(marks[2].y).toBeLessThan(marks[0].y);
  expect(marks[1].y).toBeGreaterThan(marks[0].y);
  marks.forEach(mark => { expect(mark.y).toBeGreaterThanOrEqual(8); expect(mark.y).toBeLessThanOrEqual(92); });
  expect([low, high]).toEqual([4, 7]);
  expect(area.startsWith('0,100 ')).toBe(true);
  expect(area.endsWith(' 100,100')).toBe(true);
});

test('draws a flat period through the middle and nothing for fewer than two values', () => {
  expect(chartGeometry([{ value: 3 }, { value: 3 }]).marks.map(mark => mark.y)).toEqual([50, 50]);
  expect(chartGeometry([{ value: 3 }])).toBeNull();
  expect(chartGeometry([{ value: 3 }, { value: null }])).toBeNull();
  expect(chartGeometry(null)).toBeNull();
});

test('finds the nearest observation and holds the ends outside the plot', () => {
  const rect = { left: 20, width: 112 };
  expect(nearestIndex(26, rect, 11, 6)).toBe(0);
  expect(nearestIndex(76, rect, 11, 6)).toBe(5);
  expect(nearestIndex(79, rect, 11, 6)).toBe(5);
  expect(nearestIndex(82, rect, 11, 6)).toBe(6);
  expect(nearestIndex(-500, rect, 11, 6)).toBe(0);
  expect(nearestIndex(999, rect, 11, 6)).toBe(10);
  expect(nearestIndex(50, { left: 0, width: 0 }, 11, 6)).toBe(10);
});

test('steps by key, stops at the ends and ignores other keys', () => {
  expect(steppedIndex('ArrowLeft', 0, 5)).toBe(0);
  expect(steppedIndex('ArrowRight', 3, 5)).toBe(4);
  expect(steppedIndex('ArrowRight', 4, 5)).toBe(4);
  expect(steppedIndex('Home', 3, 5)).toBe(0);
  expect(steppedIndex('End', 1, 5)).toBe(4);
  expect(steppedIndex('Tab', 1, 5)).toBeNull();
});

test('period change needs a real starting value', () => {
  expect(periodChange(points)).toBeCloseTo(40);
  expect(periodChange([{ value: 0 }, { value: 2 }])).toBeNull();
  expect(periodChange([{ value: 2 }])).toBeNull();
});

test('a market day keeps its date in every time zone', () => {
  expect(chartDate('2026-12-21', 'en-US')).toBe('Dec 21, 2026');
  expect(chartDate('nonsense', 'en-US')).toBe('');
});

/** Geometry and dates for the shared market line chart. Pure: nothing here fetches or formats money. */
const TOP = 8;
const BOTTOM = 92;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** Points become percentages of the plot, so the drawing never depends on a measured width. */
export function chartGeometry(points) {
  const rows = Array.isArray(points) ? points.filter(point => point && Number.isFinite(point.value)) : [];
  if (rows.length < 2) return null;
  const values = rows.map(point => point.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const marks = rows.map((point, index) => ({
    ...point,
    x: (index / (rows.length - 1)) * 100,
    // A flat period is a level line through the middle, not a line on the floor.
    y: high === low ? 50 : BOTTOM - ((point.value - low) / (high - low)) * (BOTTOM - TOP),
  }));
  const line = marks.map(mark => `${mark.x.toFixed(2)},${mark.y.toFixed(2)}`).join(' ');
  return { marks, line, area: `0,100 ${line} 100,100`, low, high };
}

/** The observation nearest to a horizontal position inside a plot with `inset` px of padding on each side. */
export function nearestIndex(clientX, rect, count, inset = 0) {
  const width = (rect?.width || 0) - inset * 2;
  if (!(width > 0) || count < 1) return count - 1;
  return Math.round(clamp((clientX - rect.left - inset) / width, 0, 1) * (count - 1));
}

/** Time always runs left to right on the chart, so the arrow keys do not flip in Arabic. */
export function steppedIndex(key, index, count) {
  const last = count - 1;
  const next = { ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1,
    PageDown: index - 10, PageUp: index + 10, Home: 0, End: last }[key];
  return next === undefined ? null : clamp(next, 0, last);
}

export function periodChange(points) {
  const first = points?.[0]?.value;
  const last = points?.[points.length - 1]?.value;
  return points?.length > 1 && first > 0 && Number.isFinite(last) ? ((last - first) / first) * 100 : null;
}

export const isMarketDay = value => /^\d{4}-\d{2}-\d{2}$/.test(value);

/** A plain date is a market day and stays that day everywhere; a timestamp is shown in the person's time. */
export function chartDate(value, locale) {
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return '';
  return new Intl.DateTimeFormat(locale || undefined, isMarketDay(value)
    ? { dateStyle: 'medium', timeZone: 'UTC' }
    : { dateStyle: 'medium', timeStyle: 'short' }).format(time);
}

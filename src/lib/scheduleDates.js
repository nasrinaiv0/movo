/** Advance a date without letting short months move the occurrence into the following month. */
export function nextScheduledDate(date, frequency, preferredDay) {
  const next = new Date(`${date}T12:00:00Z`);
  if (frequency === 'weekly') {
    next.setUTCDate(next.getUTCDate() + 7);
  } else if (frequency === 'monthly' || frequency === 'yearly') {
    const day = preferredDay ?? next.getUTCDate();
    next.setUTCDate(1);
    next.setUTCMonth(next.getUTCMonth() + (frequency === 'yearly' ? 12 : 1));
    const endOfMonth = new Date(next);
    endOfMonth.setUTCMonth(endOfMonth.getUTCMonth() + 1, 0);
    next.setUTCDate(Math.min(day, endOfMonth.getUTCDate()));
  }
  return next.toISOString().slice(0, 10);
}

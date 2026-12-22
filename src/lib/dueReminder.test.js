import { amountLeft, daysUntil, dueStatus, exceedsBalance } from './dueReminder';

describe('due reminder helpers', () => {
  it('counts calendar days without time-zone drift', () => {
    expect(daysUntil('2026-12-21', '2026-12-21')).toBe(0);
    expect(daysUntil('2026-12-24', '2026-12-21')).toBe(3);
    expect(daysUntil('2026-12-19', '2026-12-21')).toBe(-2);
    expect(daysUntil('not a date', '2026-12-21')).toBeNull();
  });

  it('labels the due chip in words for every state', () => {
    expect(dueStatus('2026-12-21', '2026-12-21')).toEqual({ tone: 'today', label: 'Due today' });
    expect(dueStatus('2026-12-22', '2026-12-21')).toEqual({ tone: 'soon', label: 'Due tomorrow' });
    expect(dueStatus('2026-12-24', '2026-12-21')).toEqual({ tone: 'soon', label: 'Due in 3 days' });
    expect(dueStatus('2026-12-30', '2026-12-21')).toEqual({ tone: 'later', label: 'Due in 9 days' });
    expect(dueStatus('2026-12-20', '2026-12-21')).toEqual({ tone: 'overdue', label: '1 day overdue' });
    expect(dueStatus('2026-12-16', '2026-12-21')).toEqual({ tone: 'overdue', label: '5 days overdue' });
    expect(dueStatus('', '2026-12-21')).toBeNull();
  });

  it('flags only splits above a known balance', () => {
    expect(exceedsBalance({ balance: 1089.25 }, '6000')).toBe(true);
    expect(exceedsBalance({ balance: '6000' }, 6000)).toBe(false);
    expect(exceedsBalance({ balance: 6000 }, 6000.004)).toBe(false);
    expect(exceedsBalance({ balance: null }, 6000)).toBe(false);
    expect(exceedsBalance({ balance: '' }, 6000)).toBe(false);
    expect(exceedsBalance(undefined, 6000)).toBe(false);
    expect(exceedsBalance({ balance: 10 }, '')).toBe(false);
  });

  it('reports what is left without negatives or float noise', () => {
    expect(amountLeft(6000, 1089.25)).toBe(4910.75);
    expect(amountLeft(6000, 6000)).toBe(0);
    expect(amountLeft(6000, 6500)).toBe(0);
    expect(amountLeft(0.3, 0.1 + 0.2)).toBe(0);
  });
});

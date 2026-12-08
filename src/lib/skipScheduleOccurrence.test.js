import { skipScheduleOccurrence } from './paymentReminderCenter';
import { supabase } from './supabaseClient';

jest.mock('./supabaseClient', () => ({ supabase: { from: jest.fn() } }));

const item = { id: 'schedule-1', scheduled_for: '2026-12-31', frequency: 'monthly' };
const owner = 'person-1';
let query;

beforeEach(() => {
  query = {
    update: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    maybeSingle: jest.fn().mockResolvedValue({ data: { id: item.id } }),
  };
  supabase.from.mockReturnValue(query);
});

test.each([
  [item, { scheduled_for: '2027-01-31', snoozed_until: null }],
  [{ ...item, frequency: 'once' }, { status: 'cancelled' }],
  [{ ...item, ends_on: '2027-01-15' }, { status: 'cancelled' }],
])('skips only the selected occurrence for %j', async (schedule, expected) => {
  await expect(skipScheduleOccurrence(schedule, owner)).resolves.toEqual({ id: item.id });
  expect(query.update).toHaveBeenCalledWith(expect.objectContaining(expected));
  expect(query.eq.mock.calls).toEqual([
    ['id', item.id], ['user_id', owner], ['status', 'scheduled'], ['scheduled_for', item.scheduled_for],
  ]);
});

test('reports that a stale occurrence was not skipped', async () => {
  query.maybeSingle.mockResolvedValue({ data: null });
  await expect(skipScheduleOccurrence(item, owner)).rejects.toThrow('This schedule is no longer available.');
});

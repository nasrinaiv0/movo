import { firstSeenAt, updateNotices } from './updateNotices';
import { notificationBody } from './alerts';

const memory = () => { const data = {}; return { getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = String(v); }, data }; };
const now = new Date('2026-12-23T08:00:00Z');
const later = new Date('2026-12-25T08:00:00Z');
const announcement = { version: '2026-12-01T00:00:00Z', title: '', body: 'Limits now work by week.', tone: 'notice' };

test('an update is new when this device first hears of it, and only once', () => {
  const storage = memory();
  const [first] = updateNotices({ announcement }, now, storage);
  expect(first).toMatchObject({ id: 'announcement-2026-12-01T00:00:00Z', at: now.toISOString(), title: 'Announcement', body: announcement.body, kind: 'System' });
  expect(updateNotices({ announcement }, later, storage)[0].at).toBe(now.toISOString());
  expect(updateNotices({ announcement: { ...announcement, version: 'next' } }, later, storage)[0].at).toBe(later.toISOString());
});

test('storage that is full, blocked or unreadable never stops the feed', () => {
  const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  expect(firstSeenAt('a', now, blocked)).toBe(now.toISOString());
  const odd = memory(); odd.setItem('movo.updateNotices.seenAt.v1', '{"a":"not a date"');
  expect(firstSeenAt('a', now, odd)).toBe(now.toISOString());
  for (let i = 0; i < 40; i += 1) firstSeenAt(`id-${i}`, now, odd);
  expect(Object.keys(JSON.parse(odd.data['movo.updateNotices.seenAt.v1'])).length).toBeLessThanOrEqual(12);
});

test('hiding balances hides amounts, not an update', () => {
  const tr = text => text;
  const notices = updateNotices({ announcement, appIcon: 'AppIcon-Plain' }, now, memory());
  expect(notices.map(n => n.action)).toEqual([undefined, 'appIcon']);
  notices.forEach(n => expect(notificationBody(n, tr, false)).toBe(n.body));
  expect(notificationBody({ body: 'You spent 500.' }, tr, false)).toBe('••••••');
  expect(updateNotices({}, now, memory())).toEqual([]);
});

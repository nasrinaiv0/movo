import { APP_CONFIG_CACHE, activeAnnouncement, configFromRows, fetchAppConfig, readCachedAppConfig } from './appConfig';
import { DEFAULTS } from './appConfigRules';

const memory = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; };
const announcement = { enabled: true, title: 'Holiday update', body: 'Limits now work by week.', tone: 'celebrate', startsOn: '2026-12-01', endsOn: '2026-12-31' };

test('only public settings are used, malformed ones fall back to defaults', () => {
  const config = configFromRows([
    { key: 'seasonal_theme', value: { mode: 'party' }, updated_at: '2026-12-04T01:00:00Z' },
    { key: 'announcement', value: announcement, updated_at: '2026-12-04T02:00:00Z' },
    { key: 'owner_dashboard', value: { cards: [] } },
  ]);
  expect(config.seasonal_theme).toBe(DEFAULTS.seasonal_theme);
  expect(config.announcement).toEqual(announcement);
  expect(config.owner_dashboard).toBeUndefined();
  expect(config.versions).toEqual({ seasonal_theme: '2026-12-04T01:00:00Z', announcement: '2026-12-04T02:00:00Z' });
});

test('reads from the database, caches the last good copy, and keeps it when a read fails', async () => {
  const storage = memory();
  const rows = [{ key: 'announcement', value: announcement, updated_at: '2026-12-04T02:00:00Z' }];
  const query = { select: jest.fn(() => query), in: jest.fn(async () => ({ data: rows, error: null })) };
  const client = { from: jest.fn(() => query) };
  const config = await fetchAppConfig({ client, storage });
  expect(client.from).toHaveBeenCalledWith('movo_app_config');
  expect(query.in).toHaveBeenCalledWith('key', ['seasonal_theme', 'announcement', 'review_prompt', 'loading_screen']);
  expect(config.announcement.body).toBe('Limits now work by week.');
  expect(readCachedAppConfig(storage).announcement.title).toBe('Holiday update');
  query.in.mockResolvedValueOnce({ data: null, error: { code: 'offline' } });
  expect(await fetchAppConfig({ client, storage })).toBeNull();
  expect(readCachedAppConfig(storage).announcement.title).toBe('Holiday update');
  storage.setItem(APP_CONFIG_CACHE, '{broken');
  expect(readCachedAppConfig(storage).announcement).toBe(DEFAULTS.announcement);
});

test('the announcement shows between its dates until dismissed, and again after the owner saves a new one', () => {
  const config = configFromRows([{ key: 'announcement', value: announcement, updated_at: 'v1' }]);
  expect(activeAnnouncement(config, '2026-11-30')).toBeNull();
  expect(activeAnnouncement(config, '2026-12-04')).toMatchObject({ title: 'Holiday update', version: 'v1' });
  expect(activeAnnouncement(config, '2027-01-01')).toBeNull();
  expect(activeAnnouncement(config, '2026-12-04', 'v1')).toBeNull();
  const next = configFromRows([{ key: 'announcement', value: announcement, updated_at: 'v2' }]);
  expect(activeAnnouncement(next, '2026-12-04', 'v1')).toMatchObject({ version: 'v2' });
  expect(activeAnnouncement(configFromRows([{ key: 'announcement', value: { ...announcement, enabled: false } }]), '2026-12-04')).toBeNull();
});

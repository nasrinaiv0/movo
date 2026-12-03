import { DEFAULTS, configValue, validateConfig } from './appConfigRules';

test('unknown keys and non-object values are refused', () => {
  expect(validateConfig('api_keys', {})).toEqual({ ok: false, error: 'unknown_key' });
  expect(validateConfig('announcement', ['x']).ok).toBe(false);
  expect(validateConfig('announcement', null).ok).toBe(false);
  expect(validateConfig('announcement', { enabled: true, body: 'x'.repeat(5000), title: '', tone: 'info' })).toEqual({ ok: false, error: 'value_too_large' });
});

test('holiday theme: modes, known themes, real dates in order, known holidays only', () => {
  const ok = validateConfig('seasonal_theme', { mode: 'theme', theme: 'diwali', startsOn: '2026-11-06', endsOn: '2026-11-10', holidays: ['diwali', 'bogus'], extra: 1 });
  expect(ok).toEqual({ ok: true, value: { mode: 'theme', theme: 'diwali', startsOn: '2026-11-06', endsOn: '2026-11-10', holidays: ['diwali'] } });
  expect(validateConfig('seasonal_theme', { ...DEFAULTS.seasonal_theme, mode: 'party' }).ok).toBe(false);
  expect(validateConfig('seasonal_theme', { ...DEFAULTS.seasonal_theme, theme: 'easter' }).ok).toBe(false);
  expect(validateConfig('seasonal_theme', { ...DEFAULTS.seasonal_theme, startsOn: '2026-02-30' }).ok).toBe(false);
  expect(validateConfig('seasonal_theme', { ...DEFAULTS.seasonal_theme, startsOn: '2026-12-10', endsOn: '2026-12-01' })).toEqual({ ok: false, error: 'invalid_dates' });
});

test('announcement text is plain, trimmed and capped; switching on needs a message', () => {
  const { value } = validateConfig('announcement', { enabled: true, title: '  New\u0007 in   MOVO ', body: 'Line one\nline two', tone: 'celebrate', startsOn: '', endsOn: '' });
  expect(value).toEqual({ enabled: true, title: 'New in MOVO', body: 'Line one line two', tone: 'celebrate', startsOn: '', endsOn: '' });
  expect(validateConfig('announcement', { enabled: true, title: 'Hi', body: '  ', tone: 'info', startsOn: '', endsOn: '' })).toEqual({ ok: false, error: 'announcement_body_required' });
  expect(validateConfig('announcement', { enabled: 'yes', title: '', body: 'x', tone: 'info', startsOn: '', endsOn: '' }).ok).toBe(false);
  expect(validateConfig('announcement', { enabled: false, title: 'x'.repeat(90), body: '', tone: 'info', startsOn: '', endsOn: '' }).value.title).toHaveLength(60);
});

test('rating request rules stay within the stores’ limits', () => {
  expect(validateConfig('review_prompt', { ...DEFAULTS.review_prompt, maxPerYear: 4 }).ok).toBe(false); // Apple allows 3
  expect(validateConfig('review_prompt', { ...DEFAULTS.review_prompt, gapDays: 7 }).ok).toBe(false);
  expect(validateConfig('review_prompt', { ...DEFAULTS.review_prompt, minRecords: 2.5 }).ok).toBe(false);
  expect(validateConfig('review_prompt', { ...DEFAULTS.review_prompt, enabled: false, minDays: 14 }).value).toMatchObject({ enabled: false, minDays: 14 });
});

test('owner dashboard keeps known cards once, in the chosen order', () => {
  expect(validateConfig('owner_dashboard', { cards: ['stores', 'kpis', 'stores', 'bogus'], landing: 'stores', refreshMinutes: 5 }).value)
    .toEqual({ cards: ['stores', 'kpis'], landing: 'stores', refreshMinutes: 5 });
  expect(validateConfig('owner_dashboard', { cards: [], landing: 'billing', refreshMinutes: 5 }).ok).toBe(false);
  expect(validateConfig('owner_dashboard', { cards: [], landing: 'overview', refreshMinutes: 3 }).ok).toBe(false);
});

test('configValue falls back to defaults for missing or malformed settings', () => {
  expect(configValue('seasonal_theme', null)).toBe(DEFAULTS.seasonal_theme);
  expect(configValue('seasonal_theme', { mode: 'auto' })).toBe(DEFAULTS.seasonal_theme);
  expect(DEFAULTS.seasonal_theme.mode).toBe('off'); // nothing changes in the app until the owner chooses
  expect(DEFAULTS.announcement.enabled).toBe(false);
});

'use strict';
// Owner studio (2026-12-04): settings the owner changes without a release (holiday theme, Home announcement, rating
// request rules, console dashboard) and store figures the owner records. Called only from api/owner after the
// owner allowlist, signature and MFA (aal2) checks. Every write goes through an audited, service-role-only function.
const { CONFIG_KEYS, PUBLIC_KEYS, OWNER_KEYS, validateConfig, configValue } = require('../../src/lib/appConfigRules');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PLATFORMS = new Set(['apple', 'google']);
const BIG = 1e12;

async function readConfig(admin, keys) {
  // Before the studio migration is applied the table is missing: show defaults, marked unavailable.
  const { data, error } = await Promise.resolve().then(() => admin.from('movo_app_config').select('key,value,updated_at').in('key', keys))
    .catch(() => ({ data: null, error: { code: 'unavailable' } }));
  if (error) return { status: 'unavailable', settings: Object.fromEntries(keys.map(key => [key, { value: configValue(key, null), updatedAt: null }])) };
  const rows = new Map((data || []).map(row => [row.key, row]));
  return {
    status: 'ready',
    settings: Object.fromEntries(keys.map(key => {
      const row = rows.get(key);
      return [key, { value: configValue(key, row?.value), updatedAt: row?.updated_at || null }];
    })),
  };
}

async function readStoreMetrics(admin, limit = 400) {
  const { data, error } = await Promise.resolve().then(() => admin.from('movo_owner_store_metrics')
    .select('id,platform,recorded_on,downloads,rating,ratings_count,reviews_count,note,updated_at')
    .order('recorded_on', { ascending: false }).limit(limit)).catch(() => ({ data: null, error: { code: 'unavailable' } }));
  if (error) return { status: 'unavailable', rows: [] };
  return {
    status: 'ready',
    rows: (data || []).map(r => ({
      id: r.id, platform: r.platform, day: r.recorded_on, downloads: r.downloads == null ? null : Number(r.downloads),
      rating: r.rating == null ? null : Number(r.rating), ratings: r.ratings_count == null ? null : Number(r.ratings_count),
      reviews: r.reviews_count == null ? null : Number(r.reviews_count), note: r.note || '', updatedAt: r.updated_at,
    })),
  };
}

const optionalCount = value => (value === null || value === undefined || value === '' ? null
  : Number.isInteger(value) && value >= 0 && value <= BIG ? value : undefined);

/** GET views served here: experience (public settings), stores (store figures). */
async function studioView(view, admin) {
  if (view === 'experience') return readConfig(admin, PUBLIC_KEYS);
  if (view === 'stores') return readStoreMetrics(admin);
  return null;
}

/** POST actions served here. Returns [status, body], or null when the action is not a studio action. */
async function studioAction(body, admin, actor) {
  if (body.action === 'config_set') {
    if (!CONFIG_KEYS.includes(body.key)) return [400, { error: 'unknown_setting' }];
    const checked = validateConfig(body.key, body.value);
    if (!checked.ok) return [400, { error: checked.error }];
    const expected = body.expectedUpdatedAt ?? null;
    if (expected !== null && (typeof expected !== 'string' || !Number.isFinite(Date.parse(expected))))
      return [400, { error: 'invalid_expected_version' }];
    const { data, error } = await admin.rpc('movo_owner_config_set', { p_actor: actor, p_key: body.key, p_value: checked.value, p_expected: expected });
    if (error) throw Error('config_unavailable');
    return data ? [200, { ok: true, key: body.key, value: checked.value, updatedAt: data }] : [409, { error: 'setting_changed_reload' }];
  }
  if (body.action === 'store_metric_save') {
    const downloads = optionalCount(body.downloads), ratings = optionalCount(body.ratingsCount), reviews = optionalCount(body.reviewsCount);
    const rating = body.rating === null || body.rating === undefined || body.rating === '' ? null
      : typeof body.rating === 'number' && body.rating >= 0 && body.rating <= 5 ? Math.round(body.rating * 100) / 100 : undefined;
    const note = typeof body.note === 'string' ? body.note.replace(/\s+/g, ' ').trim() : body.note == null ? '' : null;
    const today = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    if (!PLATFORMS.has(body.platform) || typeof body.day !== 'string' || !DAY.test(body.day) || body.day < '2020-01-01' || body.day > today
      || [downloads, ratings, reviews, rating].includes(undefined) || note === null || note.length > 300
      || [downloads, ratings, reviews, rating].every(v => v === null))
      return [400, { error: 'invalid_store_metric' }];
    const { data, error } = await admin.rpc('movo_owner_store_metric_save', {
      p_actor: actor, p_platform: body.platform, p_day: body.day, p_downloads: downloads, p_rating: rating,
      p_ratings: ratings, p_reviews: reviews, p_note: note,
    });
    if (error) throw Error('store_metrics_unavailable');
    return [200, { ok: true, id: data }];
  }
  if (body.action === 'store_metric_delete') {
    if (!UUID.test(body.id || '')) return [400, { error: 'invalid_store_metric' }];
    const { data, error } = await admin.rpc('movo_owner_store_metric_delete', { p_actor: actor, p_id: body.id });
    if (error) throw Error('store_metrics_unavailable');
    return [200, { ok: !!data }];
  }
  return null;
}

/*
 * Finds accounts by part of an email address (or a full user id) across every page of the Auth directory, using the
 * Auth admin API with the server-only service key. At most 20 matches; the caller masks emails before display.
 */
async function searchAuthUsers({ url, service, admin, query, fetchImpl = globalThis.fetch }) {
  const q = String(query || '').trim().toLowerCase();
  if (UUID.test(q)) {
    const { data, error } = await admin.auth.admin.getUserById(q);
    if (error || !data?.user?.id) return [];
    return [data.user];
  }
  if (q.length < 3 || q.length > 120 || /[\s\u0000-\u001f]/.test(q)) throw Object.assign(Error('invalid_search'), { status: 400 });
  const endpoint = `${String(url).replace(/\/+$/, '')}/auth/v1/admin/users?${new URLSearchParams({ filter: q, page: '1', per_page: '50' })}`;
  const response = await fetchImpl(endpoint, { headers: { apikey: service, Authorization: `Bearer ${service}` } });
  if (!response.ok) throw Error('user_search_unavailable');
  const body = await response.json();
  const users = Array.isArray(body?.users) ? body.users : [];
  // The Auth filter may also match names; keep only email matches so results are predictable.
  return users.filter(u => String(u.email || '').toLowerCase().includes(q)).slice(0, 20);
}

module.exports = { studioView, studioAction, searchAuthUsers, readConfig, readStoreMetrics, OWNER_KEYS, PUBLIC_KEYS };

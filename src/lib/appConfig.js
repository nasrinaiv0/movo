import { useEffect, useState } from 'react';
import { supabase } from './supabaseClient';
import { PUBLIC_KEYS, configValue } from './appConfigRules';

/*
 * Owner-managed app settings (lib/appConfigRules.js), read by everyone, signed in or not, from
 * public.movo_app_config (read-only for clients; only the owner API writes it). The last good copy is cached on the
 * device so holiday themes and the announcement appear at launch and offline; a failed read keeps that copy.
 * The cache holds only these public settings, never anything about the person.
 */
export const APP_CONFIG_CACHE = 'movo.appConfig.v1';
const REFRESH_MS = 15 * 60 * 1000;

const emptyConfig = () => Object.fromEntries(PUBLIC_KEYS.map(key => [key, configValue(key, null)]));

/** Builds the settings object from stored rows: { key: value, versions: { key: updatedAt } }. */
export function configFromRows(rows) {
  const config = emptyConfig();
  const versions = {};
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!PUBLIC_KEYS.includes(row?.key)) continue;
    config[row.key] = configValue(row.key, row.value);
    if (typeof row.updated_at === 'string') versions[row.key] = row.updated_at;
  }
  return { ...config, versions };
}

export function readCachedAppConfig(storage = globalThis.localStorage) {
  try {
    const cached = JSON.parse(storage?.getItem(APP_CONFIG_CACHE) || 'null');
    if (cached && Array.isArray(cached.rows)) return configFromRows(cached.rows);
  } catch { /* unreadable cache: defaults */ }
  return configFromRows([]);
}

export async function fetchAppConfig({ client = supabase, storage = globalThis.localStorage } = {}) {
  if (!client) return null;
  const { data, error } = await client.from('movo_app_config').select('key,value,updated_at').in('key', PUBLIC_KEYS);
  if (error || !Array.isArray(data)) return null;
  const rows = data.filter(row => PUBLIC_KEYS.includes(row?.key)).map(({ key, value, updated_at }) => ({ key, value, updated_at }));
  try { storage?.setItem(APP_CONFIG_CACHE, JSON.stringify({ rows, at: new Date().toISOString() })); } catch { /* storage full or blocked */ }
  return configFromRows(rows);
}

/** The owner's app settings, starting from the device copy and refreshed at launch and when MOVO comes back. */
export function useAppConfig() {
  const [config, setConfig] = useState(readCachedAppConfig);
  // Only a first online visit needs a short opportunity to receive the launch
  // setting. Never wait for the network on a cached or offline launch.
  const [launchPending, setLaunchPending] = useState(() => Boolean(supabase && !config.versions.loading_screen
    && navigator.onLine !== false && document.getElementById('movo-splash')));
  useEffect(() => {
    if (!supabase) return undefined;
    let alive = true, reading = false, last = 0, retryOnline = false, periodic;
    const deadline = window.setTimeout(() => setLaunchPending(false), 650);
    const refresh = (force = false) => {
      if (!alive || navigator.onLine === false) return;
      if (reading) { if (force) retryOnline = true; return; }
      if (!force && Date.now() - last < REFRESH_MS) return;
      reading = true;
      last = Date.now();
      let updated = false;
      fetchAppConfig().then(next => {
        if (alive && next) { updated = true; setConfig(next); }
      }).catch(() => {}).finally(() => {
        reading = false;
        if (!alive) return;
        window.clearTimeout(deadline);
        setLaunchPending(false);
        // A connection may have returned while the offline request was still failing.
        const retry = retryOnline && !updated;
        retryOnline = false;
        if (!updated) last = 0;
        if (retry) { refresh(true); return; }
        // Restart the interval after every response, including a mid-interval reconnect.
        window.clearTimeout(periodic);
        periodic = window.setTimeout(onVisible, REFRESH_MS);
      });
    };
    const timer = window.setTimeout(refresh, 0);
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    const onOnline = () => refresh(true);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    return () => {
      alive = false;
      window.clearTimeout(deadline);
      window.clearTimeout(timer);
      window.clearTimeout(periodic);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
  }, []);
  return { config, launchPending };
}

/** The announcement to show on `today`, or null (switched off, outside its dates, or dismissed on this device). */
export function activeAnnouncement(config, today, dismissed = '') {
  const a = configValue('announcement', config?.announcement);
  if (!a.enabled || !a.body) return null;
  if (a.startsOn && today < a.startsOn) return null;
  if (a.endsOn && today > a.endsOn) return null;
  // A new save by the owner (new updated_at) shows the message again even if the previous one was dismissed.
  const version = config?.versions?.announcement || `${a.title}|${a.body}`;
  if (dismissed === version) return null;
  return { ...a, version };
}

export const ANNOUNCEMENT_DISMISSED = 'movo.announcement.dismissed.v1';

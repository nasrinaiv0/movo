import { useEffect, useSyncExternalStore } from 'react';

/*
 * Chosen card styles live on the device (owner, 2026-12-07). When a person picks a picture or Live style, its files
 * (picture, thumbnail and Live video) are downloaded once into this IndexedDB store and shown from memory afterwards,
 * so the card no longer loads from the network every time. Files of styles no longer in use are removed once the store
 * is full, oldest first. Shared artwork only: uploads stay in their owner snapshot, and no financial data goes here.
 *
 * Rendering stays synchronous: once the store has been read, a kept file is an object URL in memory. A small index in
 * localStorage says which files are kept, so the first paint waits a moment for the local copy instead of fetching the
 * network copy and then swapping it.
 */
const DB = 'movo-card-styles-v1';
const STORE = 'files';
const INDEX_KEY = 'movo.cardStyleFiles.v1';
const MAX_BYTES = 4 * 1024 * 1024;
const MAX_FILES = 60;
const TYPES = { webp: 'image/webp', mp4: 'video/mp4' };
const WALLPAPER_FILE = /^\/(?:wallpapers\/(?:img|live)|card-art)\/[a-z0-9-]+\.(webp|mp4)$/;
const STORAGE_KEY = /^storage:[a-zA-Z0-9_/-]+\.webp$/;

const memory = new Map();
const saved = new Map();
const listeners = new Set();
let version = 0;
let warm = 'idle';
let warming = null;
let queue = Promise.resolve();

const emit = () => { version += 1; listeners.forEach(listener => listener()); };
const hasIndexedDb = () => typeof indexedDB !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';

function readIndex() {
  try {
    const list = JSON.parse(localStorage.getItem(INDEX_KEY) || '[]');
    return new Set(Array.isArray(list) ? list.filter(isStyleFileKey) : []);
  } catch { return new Set(); }
}
let index = readIndex();
function writeIndex() { try { localStorage.setItem(INDEX_KEY, JSON.stringify([...index])); } catch { /* storage full or blocked: files still work this session */ } }

/** Only same-origin wallpaper and card-art files and premium sticker paths can be kept. */
export function isStyleFileKey(key) { return typeof key === 'string' && (WALLPAPER_FILE.test(key) || STORAGE_KEY.test(key)); }

function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'key' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function run(mode, work) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const result = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(result.value);
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  } finally { db.close(); }
}
const remember = (key, buffer, type) => {
  if (memory.has(key)) URL.revokeObjectURL(memory.get(key));
  memory.set(key, URL.createObjectURL(new Blob([buffer], { type })));
};

/** Reads the kept files into memory once per session. */
export function warmCardStyles() {
  if (warming) return warming;
  if (!hasIndexedDb()) { warm = 'failed'; warming = Promise.resolve(); return warming; }
  warm = 'warming';
  warming = run('readonly', store => {
    const box = {}; const request = store.getAll();
    request.onsuccess = () => { box.value = request.result || []; };
    return box;
  }).then(rows => {
    for (const row of rows) if (isStyleFileKey(row.key) && row.buffer) { remember(row.key, row.buffer, row.type); saved.set(row.key, row.savedAt || 0); }
    index = new Set(rows.map(row => row.key).filter(isStyleFileKey));
    writeIndex(); warm = 'ready'; emit();
  }).catch(() => { warm = 'failed'; emit(); });
  return warming;
}

/**
 * The URL to show for a style file: the local copy when kept, '' while a kept copy is still being read, otherwise
 * `fallback` (the network address).
 */
export function localStyleUrl(key, fallback = '') {
  if (memory.has(key)) return memory.get(key);
  if (index.has(key) && warm !== 'failed' && warm !== 'ready') return '';
  return fallback;
}

/** Whether a file is kept on this device (it may still be loading into memory). */
export function hasKeptStyleFile(key) { return index.has(key); }

/** Hook form of localStyleUrl that re-renders when the store changes. */
export function useLocalStyleUrl(key, fallback = '') {
  useSyncExternalStore(subscribe, getVersion, getVersion);
  const kept = !!key && index.has(key);
  useEffect(() => { if (kept) warmCardStyles(); }, [kept]);
  return key ? localStyleUrl(key, fallback) : fallback;
}
function subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }
function getVersion() { return version; }

async function download(url, kind) {
  const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!response.ok || Number(response.headers.get('content-length')) > MAX_BYTES) return null;
  const buffer = await response.arrayBuffer();
  if (!buffer.byteLength || buffer.byteLength > MAX_BYTES) return null;
  const bytes = new Uint8Array(buffer.slice(0, 12));
  const text = (from, to) => String.fromCharCode(...bytes.slice(from, to));
  if (kind === 'webp' && (text(0, 4) !== 'RIFF' || text(8, 12) !== 'WEBP')) return null;
  if (kind === 'mp4' && text(4, 8) !== 'ftyp') return null;
  return buffer;
}

/**
 * Keeps these files on the device: downloads the missing ones. Files no longer in use stay until the store holds more
 * than MAX_FILES, then the oldest unused ones go first, so a preference that is still loading (another device, sign-in)
 * never wipes what is kept.
 * `files` is a list of { key, url? , resolve? }: `url` (or `resolve()` for signed premium URLs) is where to fetch it.
 * Calls run one after another, so quick style changes never race.
 */
export function keepCardStyleFiles(files) {
  queue = queue.then(() => sync(files)).catch(() => {});
  return queue;
}
async function sync(files) {
  if (!hasIndexedDb()) return;
  await warmCardStyles();
  if (warm !== 'ready') return;
  const wanted = files.filter(file => isStyleFileKey(file?.key)).slice(0, MAX_FILES);
  const keys = new Set(wanted.map(file => file.key));
  let changed = false;
  for (const file of wanted) {
    if (memory.has(file.key)) continue;
    const kind = file.key.split('.').pop();
    try {
      const url = file.url || (file.resolve ? await file.resolve() : '');
      const buffer = url ? await download(url, kind) : null;
      if (!buffer) continue;
      const savedAt = Date.now();
      await run('readwrite', store => { store.put({ key: file.key, buffer, type: TYPES[kind], savedAt }); return {}; });
      remember(file.key, buffer, TYPES[kind]); saved.set(file.key, savedAt); index.add(file.key); changed = true;
    } catch { /* offline or storage full: the network copy is still shown */ }
  }
  const over = index.size - MAX_FILES;
  const stale = over > 0 ? [...index].filter(key => !keys.has(key)).sort((a, b) => (saved.get(a) || 0) - (saved.get(b) || 0)).slice(0, over) : [];
  if (stale.length) {
    try {
      await run('readwrite', store => { stale.forEach(key => store.delete(key)); return {}; });
      for (const key of stale) { if (memory.has(key)) URL.revokeObjectURL(memory.get(key)); memory.delete(key); saved.delete(key); index.delete(key); }
      changed = true;
    } catch { /* kept for the next try */ }
  }
  if (changed) { writeIndex(); emit(); }
}

/* Test hook: forget in-memory state so each test starts clean. */
export function resetCardStyleCacheForTests() {
  memory.forEach(url => { try { URL.revokeObjectURL(url); } catch { /* jsdom */ } });
  memory.clear(); saved.clear(); listeners.clear(); version = 0; warm = 'idle'; warming = null; queue = Promise.resolve(); index = readIndex();
}

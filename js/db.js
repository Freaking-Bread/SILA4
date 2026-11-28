// Локальное хранилище: всё состояние в IndexedDB (офлайн-первый подход), фото — отдельным хранилищем.
// Коллекции — массивы записей {id, updatedAt, deleted?}; это позволяет сливать данные между устройствами.

const DB_NAME = 'sila4';
const COLLECTIONS = ['weights', 'sessions', 'runs', 'foods', 'meals', 'diary', 'plan', 'pantry', 'shopping', 'feedback', 'homePrograms', 'chat', 'daily'];
const OBJECTS = ['profile', 'prefs'];

export const DEFAULT_PROFILE = {
  sex: 'm', age: null, height: null, weight: 77.5, goalMin: 74.5, goalMax: 75,
  activity: 1.4, city: 'karaganda', rate: 0.35, proteinPerKg: 2.0, fatPerKg: 0.8, updatedAt: 0,
};
export const DEFAULT_PREFS = {
  excluded: [], allergies: [], budgetDay: { KZT: null, EUR: 15 }, budgetMax: { EUR: 23 }, maxPrep: null, updatedAt: 0,
};

let idb = null;
export const state = { profile: { ...DEFAULT_PROFILE }, prefs: structuredClone(DEFAULT_PREFS) };
for (const c of COLLECTIONS) state[c] = [];

const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);

function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('kv');
      r.result.createObjectStore('photos');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

function tx(store, mode, fn) {
  return new Promise((res, rej) => {
    const t = idb.transaction(store, mode);
    const s = t.objectStore(store);
    const out = fn(s);
    t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
    t.onerror = () => rej(t.error);
  });
}

export async function load() {
  idb = await open();
  const saved = await tx('kv', 'readonly', (s) => s.get('state'));
  if (saved) {
    for (const k of [...COLLECTIONS, ...OBJECTS]) if (saved[k] !== undefined) state[k] = saved[k];
    state.profile = { ...DEFAULT_PROFILE, ...state.profile };
    state.prefs = { ...structuredClone(DEFAULT_PREFS), ...state.prefs };
  }
  return state;
}

let saveTimer = null;
let dirty = false;
export function save(reason = '') {
  dirty = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 250);
  for (const fn of listeners) fn(reason);
}
export async function flush() {
  if (!idb || !dirty) return;
  dirty = false;
  const snap = {};
  for (const k of [...COLLECTIONS, ...OBJECTS]) snap[k] = state[k];
  await tx('kv', 'readwrite', (s) => s.put(snap, 'state'));
}
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => document.hidden && flush());

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const now = () => Date.now();

// ---- записи коллекций ----
export const live = (c) => state[c].filter((r) => !r.deleted);
export const get = (c, id) => state[c].find((r) => r.id === id && !r.deleted);

export function put(c, rec, reason) {
  rec.updatedAt = now();
  if (!rec.id) rec.id = uid();
  const i = state[c].findIndex((r) => r.id === rec.id);
  if (i >= 0) state[c][i] = rec; else state[c].push(rec);
  save(reason || c);
  return rec;
}
export function del(c, id, reason) {
  const i = state[c].findIndex((r) => r.id === id);
  if (i >= 0) state[c][i] = { id, deleted: true, updatedAt: now() };
  save(reason || c);
}
export function setObj(k, patch) {
  state[k] = { ...state[k], ...patch, updatedAt: now() };
  save(k);
}

// ---- локальные настройки устройства (ключи не синхронизируются) ----
const LS = 'sila4_';
export const local = {
  get: (k, d = null) => { try { const v = localStorage.getItem(LS + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => localStorage.setItem(LS + k, JSON.stringify(v)),
};

// ---- фото ----
export const photos = {
  get: (id) => tx('photos', 'readonly', (s) => s.get(id)),
  put: (id, blob) => tx('photos', 'readwrite', (s) => s.put(blob, id)),
  del: (id) => tx('photos', 'readwrite', (s) => s.delete(id)),
  keys: () => tx('photos', 'readonly', (s) => s.getAllKeys()),
};

// ---- слияние (для синхронизации и импорта) ----
export function mergeInto(remote) {
  let changed = false;
  for (const c of COLLECTIONS) {
    if (!Array.isArray(remote[c])) continue;
    const map = new Map(state[c].map((r) => [r.id, r]));
    for (const r of remote[c]) {
      const mine = map.get(r.id);
      if (!mine || (r.updatedAt || 0) > (mine.updatedAt || 0)) { map.set(r.id, r); changed = true; }
    }
    state[c] = [...map.values()];
  }
  for (const k of OBJECTS) {
    if (remote[k] && (remote[k].updatedAt || 0) > (state[k].updatedAt || 0)) {
      state[k] = { ...state[k], ...remote[k] }; changed = true;
    }
  }
  if (changed) save('merge');
  return changed;
}

export function snapshot({ withChat = false } = {}) {
  const out = { app: 'SILA4', version: 1, exportedAt: new Date().toISOString() };
  for (const k of [...COLLECTIONS, ...OBJECTS]) if (withChat || k !== 'chat') out[k] = state[k];
  return out;
}

export { COLLECTIONS, OBJECTS };

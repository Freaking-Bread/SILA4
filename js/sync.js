// Синхронизация между устройствами через приватный репозиторий GitHub (бесплатно).
// Данные: sila4.json; фото блюд: photos/<id>.jpg. Токен (fine-grained PAT, Contents: R/W) хранится только на устройстве.
import { local, mergeInto, snapshot, onChange, photos, flush } from './db.js';

const API = 'https://api.github.com';
const FILE = 'sila4.json';

export const syncCfg = () => ({ token: local.get('gh_token', ''), repo: local.get('gh_repo', 'Freaking-Bread/SILA4-data') });
export const syncOn = () => !!syncCfg().token;

let status = { state: 'off', at: local.get('sync_at', 0), error: '' };
const subs = new Set();
export const onSync = (fn) => subs.add(fn);
const set = (patch) => { status = { ...status, ...patch }; subs.forEach((f) => f(status)); };
export const syncStatus = () => status;

function headers() {
  return { Authorization: 'Bearer ' + syncCfg().token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
}
const b64enc = (str) => { const bytes = new TextEncoder().encode(str); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(bin); };
const b64dec = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g, '')), (c) => c.charCodeAt(0)));

async function getFile() {
  const { repo } = syncCfg();
  const r = await fetch(`${API}/repos/${repo}/contents/${FILE}?t=${Date.now()}`, { headers: headers(), cache: 'no-store' });
  if (r.status === 404) return { sha: null, data: null };
  if (!r.ok) throw new Error(r.status === 401 ? 'Неверный токен' : `GitHub ответил ${r.status}`);
  const j = await r.json();
  let text;
  if (j.content) text = b64dec(j.content);
  else { // файл > 1 МБ — забираем сырые байты
    const raw = await fetch(j.git_url, { headers: { ...headers(), Accept: 'application/vnd.github.raw' } });
    text = await raw.text();
  }
  return { sha: j.sha, data: JSON.parse(text) };
}

async function putFile(sha) {
  const { repo } = syncCfg();
  const body = { message: 'sync ' + new Date().toISOString(), content: b64enc(JSON.stringify(snapshot())) };
  if (sha) body.sha = sha;
  const r = await fetch(`${API}/repos/${repo}/contents/${FILE}`, { method: 'PUT', headers: headers(), body: JSON.stringify(body) });
  if (r.status === 409 || r.status === 422) return 'conflict';
  if (!r.ok) throw new Error(`Не удалось сохранить: ${r.status}`);
  return 'ok';
}

let running = null, pendingPush = false;
export async function syncNow() {
  if (!syncOn()) { set({ state: 'off' }); return; }
  if (!navigator.onLine) { set({ state: 'offline' }); return; }
  if (running) { pendingPush = true; return running; }
  running = (async () => {
    set({ state: 'syncing', error: '' });
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const { sha, data } = await getFile();
        if (data) mergeInto(data);
        await flush();
        if (data && sameData(data, snapshot())) break;
        const res = await putFile(sha);
        if (res === 'ok') break;
      }
      await syncPhotos();
      const at = Date.now();
      local.set('sync_at', at);
      set({ state: 'ok', at });
    } catch (e) {
      set({ state: 'error', error: e.message || String(e) });
    } finally {
      running = null;
      if (pendingPush) { pendingPush = false; setTimeout(syncNow, 500); }
    }
  })();
  return running;
}

function sameData(a, b) {
  const strip = (o) => { const x = { ...o }; delete x.exportedAt; return JSON.stringify(x); };
  return strip(a) === strip(b);
}

// ---- фото ----
async function syncPhotos() {
  const done = new Set(local.get('photos_up', []));
  const keys = await photos.keys();
  const { repo } = syncCfg();
  for (const id of keys) {
    if (done.has(id)) continue;
    const blob = await photos.get(id);
    if (!blob) continue;
    const b64 = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
    const path = `photos/${id}.jpg`;
    let sha;
    const head = await fetch(`${API}/repos/${repo}/contents/${path}`, { headers: headers() });
    if (head.ok) sha = (await head.json()).sha;
    const r = await fetch(`${API}/repos/${repo}/contents/${path}`, { method: 'PUT', headers: headers(), body: JSON.stringify({ message: 'photo', content: b64, ...(sha ? { sha } : {}) }) });
    if (r.ok) { done.add(id); local.set('photos_up', [...done]); }
  }
}

// Фото, которого нет на этом устройстве, подтягиваем из репозитория
export async function fetchPhoto(id) {
  if (!syncOn() || !navigator.onLine) return null;
  try {
    const r = await fetch(`${API}/repos/${syncCfg().repo}/contents/photos/${id}.jpg`, { headers: { ...headers(), Accept: 'application/vnd.github.raw' } });
    if (!r.ok) return null;
    const blob = await r.blob();
    await photos.put(id, blob);
    const done = new Set(local.get('photos_up', [])); done.add(id); local.set('photos_up', [...done]);
    return blob;
  } catch { return null; }
}

// ---- авто-синхронизация ----
let timer = null;
export function startAutoSync() {
  onChange((reason) => {
    if (!syncOn() || reason === 'merge' || reason === 'chat') return;
    clearTimeout(timer);
    timer = setTimeout(syncNow, 4000);
  });
  addEventListener('online', syncNow);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });
  if (syncOn()) syncNow(); else set({ state: 'off' });
}

export async function checkRepo() {
  const { repo } = syncCfg();
  const r = await fetch(`${API}/repos/${repo}`, { headers: headers() });
  if (r.status === 401) return 'Неверный токен';
  if (r.status === 404) return 'Репозиторий не найден или нет доступа';
  if (!r.ok) return `Ошибка ${r.status}`;
  return '';
}

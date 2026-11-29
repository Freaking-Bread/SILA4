// Видео домашних тренировок офлайн: при наличии сети приложение само докачивает все видео
// в отдельный кэш «sila4-video» (его читает service worker, в том числе кусками для перемотки на iPhone).
import { VIDEOS } from './videos.js';
import { local } from './db.js';

const CACHE = 'sila4-video';
const abs = (src) => new URL(src, location.href).href.split('?')[0];
export const vstate = { cached: new Set(), busy: false, done: 0, total: 0, error: null };
let listeners = [];
export const onVideoState = (fn) => listeners.push(fn);
const emit = () => listeners.forEach((fn) => fn(vstate));

export async function refreshCached() {
  if (!('caches' in window)) return vstate.cached;
  const c = await caches.open(CACHE);
  const keys = new Set((await c.keys()).map((r) => r.url));
  const ver = local.get('videoVer', {});
  vstate.cached = new Set(VIDEOS.filter((v) => keys.has(abs(v.src)) && ver[v.id] === v.v).map((v) => v.id));
  return vstate.cached;
}

// Докачать недостающие видео и удалить те, которых больше нет в приложении
export async function syncVideos() {
  if (vstate.busy || !('caches' in window)) return;
  await refreshCached();
  const c = await caches.open(CACHE);
  const wanted = new Set(VIDEOS.map((v) => abs(v.src)));
  for (const r of await c.keys()) if (!wanted.has(r.url)) await c.delete(r);
  const need = VIDEOS.filter((v) => !vstate.cached.has(v.id));
  if (!need.length || !navigator.onLine) { emit(); return; }
  try { await navigator.storage?.persist?.(); } catch { /* браузер может отказать — не страшно */ }
  vstate.busy = true; vstate.done = 0; vstate.total = need.length; vstate.error = null; emit();
  const ver = local.get('videoVer', {});
  for (const v of need) {
    try {
      const res = await fetch(v.src + '?v=' + v.v, { cache: 'no-store' });
      if (!res.ok) throw new Error(res.status);
      await c.put(abs(v.src), res);
      ver[v.id] = v.v; local.set('videoVer', ver);
      vstate.cached.add(v.id);
    } catch (e) { vstate.error = 'Не все видео скачались — попробую снова при следующем запуске'; }
    vstate.done++; emit();
  }
  vstate.busy = false; emit();
}

export const videosOf = (sec) => VIDEOS.filter((v) => v.sec === sec);
export const totalMB = (list = VIDEOS) => list.reduce((t, v) => t + v.size, 0) / 1048576;

// Service worker: офлайн-режим. Оболочка и картинки — из кэша (мгновенно), обновление — в фоне.
const CACHE = 'sila4-v6';
const SHELL = [
 "./",
 "index.html",
 "manifest.webmanifest",
 "css/app.css",
 "icons/icon.svg",
 "icons/icon-180.png",
 "icons/icon-192.png",
 "icons/icon-512.png",
 "img/program.jpg",
 "js/ai.js",
 "js/app.js",
 "js/assistant.js",
 "js/db.js",
 "js/exercises.js",
 "js/fit.js",
 "js/food.js",
 "js/foods.js",
 "js/muscles.js",
 "js/nav.js",
 "js/nutrition.js",
 "js/parse.js",
 "js/program.js",
 "js/settings.js",
 "js/sync.js",
 "js/training.js",
 "js/ui.js",
 "img/ex/abductor-0.webp",
 "img/ex/abductor-1.webp",
 "img/ex/adductor-0.webp",
 "img/ex/adductor-1.webp",
 "img/ex/bb_curl-0.webp",
 "img/ex/bb_curl-1.webp",
 "img/ex/bench-0.webp",
 "img/ex/bench-1.webp",
 "img/ex/cable_row-0.webp",
 "img/ex/cable_row-1.webp",
 "img/ex/calves-0.webp",
 "img/ex/calves-1.webp",
 "img/ex/chest_press-0.webp",
 "img/ex/chest_press-1.webp",
 "img/ex/crossover-0.webp",
 "img/ex/crossover-1.webp",
 "img/ex/crunch-0.webp",
 "img/ex/crunch-1.webp",
 "img/ex/db_overhead-0.webp",
 "img/ex/db_overhead-1.webp",
 "img/ex/db_press-0.webp",
 "img/ex/db_press-1.webp",
 "img/ex/dips-0.webp",
 "img/ex/dips-1.webp",
 "img/ex/french-0.webp",
 "img/ex/french-1.webp",
 "img/ex/hack-0.webp",
 "img/ex/hack-1.webp",
 "img/ex/hammer_curl-0.webp",
 "img/ex/hammer_curl-1.webp",
 "img/ex/hammer_row-0.webp",
 "img/ex/hammer_row-1.webp",
 "img/ex/hyper-0.webp",
 "img/ex/hyper-1.webp",
 "img/ex/incline_curl-0.webp",
 "img/ex/incline_curl-1.webp",
 "img/ex/incline_db-0.webp",
 "img/ex/incline_db-1.webp",
 "img/ex/lateral-0.webp",
 "img/ex/lateral-1.webp",
 "img/ex/leg_curl-0.webp",
 "img/ex/leg_curl-1.webp",
 "img/ex/leg_ext-0.webp",
 "img/ex/leg_ext-1.webp",
 "img/ex/leg_press-0.webp",
 "img/ex/leg_press-1.webp",
 "img/ex/lunges-0.webp",
 "img/ex/lunges-1.webp",
 "img/ex/pec_deck-0.webp",
 "img/ex/pec_deck-1.webp",
 "img/ex/pulldown_close-0.webp",
 "img/ex/pulldown_close-1.webp",
 "img/ex/pulldown_wide-0.webp",
 "img/ex/pulldown_wide-1.webp",
 "img/ex/pullup-0.webp",
 "img/ex/pullup-1.webp",
 "img/ex/pullup_free-0.webp",
 "img/ex/pullup_free-1.webp",
 "img/ex/pushdown-0.webp",
 "img/ex/pushdown-1.webp",
 "img/ex/pushup-0.webp",
 "img/ex/pushup-1.webp",
 "img/ex/rev_fly-0.webp",
 "img/ex/rev_fly-1.webp",
 "img/ex/treadmill-0.webp",
 "img/ex/treadmill-1.webp"
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // GitHub, Gemini, Open Food Facts — только сеть
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const key = url.pathname.endsWith('/') ? req : new Request(url.origin + url.pathname);
    const cached = await cache.match(key, { ignoreSearch: true });
    const net = fetch(req).then((res) => { if (res.ok) cache.put(key, res.clone()); return res; }).catch(() => null);
    if (cached) { e.waitUntil(net); return cached; }
    return (await net) || (req.mode === 'navigate' ? cache.match('./') : Response.error());
  }));
});

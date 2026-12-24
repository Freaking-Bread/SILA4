// Service worker: офлайн-режим. Оболочка и картинки — из кэша (мгновенно), обновление — в фоне.
const CACHE = 'sila4-v44';
const SHELL = [
 "./",
 "index.html",
 "manifest.webmanifest",
 "css/app.css",
 "fonts/KULAG-Regular.otf",
 "icons/favicon-64.png",
 "icons/icon-180.png",
 "icons/icon-192.png",
 "icons/icon-512.png",
 "icons/icon-maskable-512.png",
 "icons/mark.png",
 "img/program.jpg",
 "js/ai.js",
 "js/app.js",
 "js/assistant.js",
 "js/db.js",
 "js/dishicons.js",
 "js/exercises.js",
 "js/fit.js",
 "js/food.js",
 "js/foods.js",
 "js/main.js",
 "js/muscles.js",
 "js/nav.js",
 "js/nutrition.js",
 "js/parse.js",
 "js/program.js",
 "js/settings.js",
 "js/sync.js",
 "js/training.js",
 "js/ui.js",
 "js/vcache.js",
 "js/videos.js",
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
 "img/ex/treadmill-1.webp",
 "img/dish/bacon.webp",
 "img/dish/banana.webp",
 "img/dish/beet.webp",
 "img/dish/bento_box.webp",
 "img/dish/bowl_with_spoon.webp",
 "img/dish/broccoli.webp",
 "img/dish/burrito.webp",
 "img/dish/cheese_wedge.webp",
 "img/dish/chocolate_bar.webp",
 "img/dish/cooked_rice.webp",
 "img/dish/cooking.webp",
 "img/dish/croissant.webp",
 "img/dish/cup_with_straw.webp",
 "img/dish/curry_rice.webp",
 "img/dish/custard.webp",
 "img/dish/egg.webp",
 "img/dish/falafel.webp",
 "img/dish/flatbread.webp",
 "img/dish/fondue.webp",
 "img/dish/french_fries.webp",
 "img/dish/garlic.webp",
 "img/dish/glass_of_milk.webp",
 "img/dish/green_salad.webp",
 "img/dish/hamburger.webp",
 "img/dish/hot_beverage.webp",
 "img/dish/ice_cream.webp",
 "img/dish/pancakes.webp",
 "img/dish/pineapple.webp",
 "img/dish/pizza.webp",
 "img/dish/pomegranate.webp",
 "img/dish/poultry_leg.webp",
 "img/dish/sandwich.webp",
 "img/dish/shallow_pan_of_food.webp",
 "img/dish/sheaf_of_rice.webp",
 "img/dish/shortcake.webp",
 "img/dish/spaghetti.webp",
 "img/dish/strawberry.webp",
 "img/dish/tomato.webp",
 "img/ui/biceps.webp",
 "img/ui/bone.webp",
 "img/ui/calendar.webp",
 "img/ui/cartwheel.webp",
 "img/ui/fire.webp",
 "img/ui/giraffe.webp",
 "img/ui/house.webp",
 "img/ui/leg.webp",
 "img/ui/lifter.webp",
 "img/ui/lotus.webp",
 "img/ui/lungs.webp",
 "img/ui/man.webp",
 "img/ui/trophy.webp",
 "img/ui/wind.webp",
 "img/avatar/lvl1.webp",
 "img/avatar/lvl2.webp",
 "img/avatar/lvl3.webp",
 "img/avatar/lvl4.webp",
 "img/avatar/lvl5.webp",
 "img/avatar/lvl6.webp",
 "img/avatar/lvl7.webp",
 "img/avatar/lvl8.webp"
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
// Видео домашних тренировок — отдельный кэш: его не стираем при обновлении приложения
const VIDEO = 'sila4-video';
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== VIDEO).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// iPhone запрашивает видео кусками (Range) — отдаём нужный кусок из кэша со статусом 206
async function videoResponse(req, url) {
  const cache = await caches.open(VIDEO);
  const res = await cache.match(url.origin + url.pathname);
  if (!res) return fetch(req);
  const range = req.headers.get('range');
  if (!range) return res;
  const blob = await res.blob();
  const size = blob.size;
  const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
  let start = m[1] ? +m[1] : 0, end = m[2] ? +m[2] : size - 1;
  if (!m[1] && m[2]) { start = Math.max(0, size - +m[2]); end = size - 1; }
  end = Math.min(end, size - 1);
  return new Response(blob.slice(start, end + 1), { status: 206, headers: {
    'Content-Type': res.headers.get('Content-Type') || 'video/mp4', 'Content-Range': `bytes ${start}-${end}/${size}`,
    'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' } });
}
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // GitHub, Gemini, Open Food Facts — только сеть
  if (url.pathname.includes('/media/')) { e.respondWith(videoResponse(req, url)); return; }
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const key = url.pathname.endsWith('/') ? req : new Request(url.origin + url.pathname);
    const cached = await cache.match(key, { ignoreSearch: true });
    const net = fetch(req).then((res) => { if (res.ok) cache.put(key, res.clone()); return res; }).catch(() => null);
    if (cached) { e.waitUntil(net); return cached; }
    return (await net) || (req.mode === 'navigate' ? cache.match('./') : Response.error());
  }));
});

// Питание: расчёт КБЖУ и стоимости, цели, тренд веса, офлайн-рекомендательный движок, планировщик, покупки.
// Все цифры считаются детерминированно из справочника; оценки (фото/ИИ) помечаются флагом est.

import { state, live, get, put, del, uid } from './db.js';
import { BASE_FOODS } from './foods.js';

// Сколько раз в день он обычно ест (для плана): 1–2 больших приёма
export const mealsPerDay = () => state.prefs.mealsPerDay || 2;

export const city = () => (state.profile.city === 'rome' ? 'rome' : 'karaganda');
export const CITIES = { rome: { name: 'Рим', cur: 'EUR' }, karaganda: { name: 'Караганда', cur: 'KZT' } };
export const cur = () => CITIES[city()].cur;
const inCity = (r) => !r.city || r.city === city();
// Деньги временно скрыты: цены будут пересчитаны позже. Вернуть — поставить true.
export const SHOW_MONEY = false;
export const curSign = (c = cur()) => (c === 'EUR' ? '€' : '₸');
export const money = (v, c = cur()) => v == null || isNaN(v) ? '—' : c === 'EUR' ? v.toFixed(2) + ' €' : Math.round(v).toLocaleString('ru-RU') + ' ₸';
export const r0 = (x) => Math.round(x || 0);
export const r1 = (x) => Math.round((x || 0) * 10) / 10;

export const today = () => isoDate(new Date());
export function isoDate(d) {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
}
export const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDate(d); };

// ---------- продукты ----------
let foodCache = null, foodCacheKey = '';
export function allFoods() {
  const key = state.foods.length + ':' + state.foods.reduce((m, f) => Math.max(m, f.updatedAt || 0), 0);
  if (foodCache && key === foodCacheKey) return foodCache;
  const map = new Map(BASE_FOODS.map((f) => [f.id, f]));
  for (const f of state.foods) {
    if (f.deleted) { if (map.get(f.id)?.base) map.set(f.id, { ...map.get(f.id), hidden: true }); continue; }
    map.set(f.id, { ...(map.get(f.id) || {}), ...f, aliases: f.aliases || map.get(f.id)?.aliases || [] });
  }
  foodCache = [...map.values()].filter((f) => !f.hidden);
  foodCacheKey = key;
  return foodCache;
}
export const food = (id) => allFoods().find((f) => f.id === id);

export function priceOf(f, c = cur()) {
  const p = f?.price?.[c];
  return p == null || p === '' ? null : +p;
}

export function nutr(foodId, g) {
  const f = food(foodId);
  if (!f) return { kcal: 0, p: 0, f: 0, c: 0, cost: null };
  const k = g / 100;
  const price = priceOf(f);
  return { kcal: f.kcal * k, p: f.p * k, f: f.f * k, c: f.c * k, cost: price == null ? null : price * g / 1000 };
}

export function sum(list) {
  const t = { kcal: 0, p: 0, f: 0, c: 0, cost: 0, costKnown: true };
  for (const x of list) {
    t.kcal += x.kcal || 0; t.p += x.p || 0; t.f += x.f || 0; t.c += x.c || 0;
    if (x.cost == null) t.costKnown = false; else t.cost += x.cost;
  }
  return t;
}

// ---------- блюда ----------
// Ингредиенты рецепта заданы на весь рецепт (meal.yield порций); servings — сколько порций.
// Пряности и «по вкусу» (без foodId) в КБЖУ не входят; опциональные — только если включены (opts).
export const mealYield = (meal) => meal.yield || 1;
// opt — по желанию (включается: id в opts), rm — входит по умолчанию, но его можно убрать ('-id' в opts)
// adj — количество можно менять (яйца в омлете): токен 'egg=6' в opts; i.q — сколько штук по умолчанию, i.g — их граммы
export const adjCount = (i, opts) => { const t = (opts || []).find((x) => typeof x === 'string' && x.startsWith(i.foodId + '=')); return t ? +t.split('=')[1] : i.q; };
const withAdj = (i, opts) => (i.adj && i.q ? { ...i, g: i.g / i.q * adjCount(i, opts) } : i);
export const countedIngs = (meal, opts = null) => (meal.ingredients || []).filter((i) => i.foodId && i.g && (!i.opt || opts?.includes(i.foodId)) && !(i.rm && opts?.includes('-' + i.foodId))).map((i) => withAdj(i, opts));
// meal.kbju — точные КБЖУ на порцию (из его книги рецептов): тогда состав нужен только для цены и граммов.
// У опционального ингредиента может быть своё i.kbju (на порцию), например пармезан +80 ккал.
export function mealNutr(meal, servings = 1, opts = null) {
  const k = servings / mealYield(meal);
  const ings = countedIngs(meal, opts);
  const t = sum(ings.map((i) => nutr(i.foodId, i.g * k)));
  t.g = ings.reduce((s, i) => s + i.g * k, 0);
  if (!ings.length) { const pr = meal.price?.[cur()]; t.cost = pr == null ? null : pr * servings; t.costKnown = pr != null; }
  if (!meal.kbju) return t;
  const kb = meal.kbju;
  const out = { ...t, kcal: kb.kcal * servings, p: kb.p * servings, f: kb.f * servings, c: kb.c * servings };
  for (const i of ings.filter((x) => x.opt)) {
    const add = i.kbju ? { kcal: i.kbju.kcal * servings, p: i.kbju.p * servings, f: i.kbju.f * servings, c: i.kbju.c * servings } : nutr(i.foodId, i.g * k);
    out.kcal += add.kcal; out.p += add.p; out.f += add.f; out.c += add.c;
  }
  for (const i of (meal.ingredients || []).filter((x) => x.adj && x.q && adjCount(x, opts) !== x.q)) {
    const d = nutr(i.foodId, i.g / i.q * (adjCount(i, opts) - i.q) * k);
    out.kcal += d.kcal; out.p += d.p; out.f += d.f; out.c += d.c;
  }
  for (const i of (meal.ingredients || []).filter((x) => x.rm && opts?.includes('-' + x.foodId))) {
    const sub = i.kbju ? { kcal: i.kbju.kcal * servings, p: i.kbju.p * servings, f: i.kbju.f * servings, c: i.kbju.c * servings } : nutr(i.foodId, i.g * k);
    out.kcal -= sub.kcal; out.p -= sub.p; out.f -= sub.f; out.c -= sub.c;
  }
  return out;
}

// ---------- дневник ----------
export const dayEntries = (date) => live('diary').filter((e) => e.date === date).sort((a, b) => (a.t || 0) - (b.t || 0));
export const dayTotals = (date) => {
  // стоимость считаем только в валюте текущего города
  return sum(dayEntries(date).map((e) => ({ ...e, cost: e.cur && e.cur !== cur() ? 0 : e.cost })));
};

export function entryFromFood(foodId, g, extra = {}) {
  const f = food(foodId);
  const n = nutr(foodId, g);
  return { name: f?.name || foodId, ref: { type: 'food', id: foodId }, g, ...n, cur: cur(), ...extra };
}
export function entryFromMeal(meal, servings = 1, extra = {}, opts = null) {
  const n = mealNutr(meal, servings, opts);
  return { name: meal.name, ref: { type: 'meal', id: meal.id }, servings, opts: opts?.length ? opts : undefined, g: n.g, kcal: n.kcal, p: n.p, f: n.f, c: n.c, cost: n.costKnown ? n.cost : null, cur: cur(), ...extra };
}
export function logEntry(date, entry) {
  const rec = put('diary', { id: uid(), date, t: Date.now(), ...entry }, 'diary');
  if (entry.ref) learn(entry.ref.type + ':' + entry.ref.id, 'log');
  return rec;
}

// Быстрый повтор: последние уникальные записи (по блюду/продукту + порции)
export function recentEntries(limit = 12) {
  const seen = new Set(), out = [];
  for (const e of live('diary').sort((a, b) => (b.t || 0) - (a.t || 0))) {
    const key = e.ref ? e.ref.type + e.ref.id + (e.servings || e.g) : e.name + e.kcal;
    if (seen.has(key)) continue;
    seen.add(key); out.push(e);
    if (out.length >= limit) break;
  }
  return out;
}

// ---------- вес и цели ----------
export function weightSeries() {
  return live('weights').sort((a, b) => a.date.localeCompare(b.date));
}
export function weightTrend() {
  const s = weightSeries();
  if (!s.length) return { trend: null, rate: null, last: null, series: [] };
  let ema = s[0].kg; const out = [];
  let prevDate = s[0].date;
  for (const w of s) {
    const days = Math.max(1, (new Date(w.date) - new Date(prevDate)) / 864e5);
    const a = 1 - Math.pow(0.9, days);
    ema = ema + a * (w.kg - ema);
    out.push({ date: w.date, kg: w.kg, ema });
    prevDate = w.date;
  }
  // наклон по последним 21 дням — линейная регрессия
  const lastD = new Date(s[s.length - 1].date);
  const win = s.filter((w) => (lastD - new Date(w.date)) / 864e5 <= 21);
  let rate = null;
  if (win.length >= 4) {
    const xs = win.map((w) => (new Date(w.date) - lastD) / 864e5), ys = win.map((w) => w.kg);
    const mx = avg(xs), my = avg(ys);
    const num = xs.reduce((t, x, i) => t + (x - mx) * (ys[i] - my), 0);
    const den = xs.reduce((t, x) => t + (x - mx) ** 2, 0);
    if (den > 0 && (xs[xs.length - 1] - xs[0]) >= 7) rate = (num / den) * 7;
  }
  return { trend: ema, rate, last: s[s.length - 1].kg, series: out };
}
const avg = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);

// ---------- шаги ----------
// Чистый расход на ходьбу ≈ 0,5 ккал на кг веса на км; длина шага ≈ 0,415 × рост.
export const STEP_GOAL = 10000;
const STEP_BASE = 3000;      // столько шагов уже заложено в коэффициент 1,2 (сидячий образ жизни)
const GYM_KCAL_DAY = 170;    // 3 силовые по 1,5–2 ч в неделю ≈ 400 ккал за тренировку, в среднем на день
export function stepsKcal(steps, w = state.profile.weight || 75, h = state.profile.height || 180) {
  return (steps || 0) * (0.415 * h / 100) / 1000 * w * 0.5;
}
export const stepsOn = (iso) => live('daily').find((r) => r.date === iso)?.steps || 0;
export function avgSteps(days = 7) {
  const xs = [];
  for (let i = 0; i < days; i++) { const s = stepsOn(addDays(today(), -i)); if (s > 0) xs.push(s); }
  return { avg: xs.length ? avg(xs) : 0, n: xs.length };
}

export function targets() {
  const pr = state.profile;
  const wt = weightTrend();
  const w = wt.trend ?? pr.weight;
  const bmr = pr.age && pr.height
    ? 10 * w + 6.25 * pr.height - 5 * pr.age + (pr.sex === 'f' ? -161 : 5)
    : 22.5 * w;
  // если шаги вводятся (3+ дня за неделю) — расход считаем по частям: покой ×1,2 + зал + ходьба сверх базовых шагов
  const st = avgSteps();
  const formula = st.n >= 3
    ? bmr * 1.2 + GYM_KCAL_DAY + stepsKcal(Math.max(0, st.avg - STEP_BASE), w, pr.height)
    : bmr * (pr.activity || 1.4);
  let tdee = formula, source = st.n >= 3 ? 'steps' : 'formula';
  // адаптивная поправка: реальный расход по дневнику и динамике веса
  if (wt.rate != null) {
    const days = [];
    for (let i = 1; i <= 21; i++) {
      const d = addDays(today(), -i);
      const t = dayTotals(d);
      if (t.kcal > 1000) days.push(t.kcal);
    }
    if (days.length >= 10) {
      const observed = avg(days) - (wt.rate / 7) * 7700;
      const blended = 0.5 * formula + 0.5 * observed;
      tdee = Math.min(formula * 1.25, Math.max(formula * 0.75, blended));
      source = 'adaptive';
    }
  }
  const maintain = w <= pr.goalMax + 0.2;
  const deficit = maintain ? 0 : (pr.rate || 0.35) * 7700 / 7;
  const kcal = Math.round((tdee - deficit) / 10) * 10;
  const p = Math.round((pr.proteinPerKg || 2) * w);
  const f = Math.round(Math.max((pr.fatPerKg || 0.8) * w, kcal * 0.22 / 9));
  const c = Math.max(50, Math.round((kcal - p * 4 - f * 9) / 4));
  return { kcal, p, f, c, bmr: Math.round(bmr), tdee: Math.round(tdee), stepsAvg: Math.round(st.avg), mode: maintain ? 'maintain' : 'cut', source, weight: w, rate: wt.rate, needsProfile: !(pr.age && pr.height) };
}

export function remaining(date = today()) {
  const t = targets(), d = dayTotals(date);
  const { soft, hard } = budget();
  return { kcal: t.kcal - d.kcal, p: t.p - d.p, f: t.f - d.f, c: t.c - d.c, budget: soft == null ? null : soft - d.cost, budgetHard: hard == null ? null : hard - d.cost, t, d };
}
// Бюджет на день: мягкая цель и предел для исключительных случаев
export function budget() {
  const c = cur();
  const soft = state.prefs.budgetDay?.[c];
  const hard = state.prefs.budgetMax?.[c];
  return { soft: soft == null || soft === '' ? null : +soft, hard: hard == null || hard === '' ? null : +hard };
}

// ---------- обучение на предпочтениях ----------
const W = { log: 1, accept: 1.5, like: 3, dislike: -3, reject: -1.5, plan: 0.5 };
export function learn(key, action) {
  put('feedback', { id: uid(), key, action, t: Date.now() }, 'feedback');
}
let prefCache = null, prefKey = '';
export function prefScores() {
  const key = state.feedback.length + ':' + (state.feedback.at(-1)?.t || 0);
  if (prefCache && key === prefKey) return prefCache;
  const m = new Map();
  const nowT = Date.now();
  for (const fb of state.feedback) {
    if (fb.deleted) continue;
    const ageDays = (nowT - fb.t) / 864e5;
    const decay = Math.pow(0.5, ageDays / 45);
    m.set(fb.key, (m.get(fb.key) || 0) + (W[fb.action] || 0) * decay);
  }
  prefCache = m; prefKey = key;
  return m;
}
function prefOf(cand) {
  const m = prefScores();
  let s = m.get(cand.key) || 0;
  if (cand.ingredients?.length) {
    const ing = cand.ingredients.map((i) => m.get('food:' + i.foodId) || 0);
    s += avg(ing) * 0.5;
  }
  return Math.tanh(s / 4);
}

// ---------- предпочтения по продуктам ----------
// prefs.foods[id] = { s: 'eat'|'avoid'|'unknown', rare, dish (только в составе блюд), cities: ['rome'] }
export const foodPref = (id) => state.prefs.foods?.[id] || {};
export function foodBadge(id) {
  const fp = foodPref(id);
  if (fp.s === 'avoid') return 'не ем';
  if (fp.s === 'unknown') return 'не пробовал';
  if (fp.cities && !fp.cities.includes(city())) return 'не здесь';
  if (fp.rare) return 'редко';
  if (fp.dish) return 'в блюдах';
  return '';
}
function norm(s) { return (s || '').toLowerCase().replace(/ё/g, 'е'); }
function strictHit(ids, names) {
  const bad = [...(state.prefs.excluded || []), ...(state.prefs.allergies || [])].map(norm).filter(Boolean);
  return bad.some((b) => ids.includes(b) || names.some((n) => n.includes(b)));
}
const equipmentHere = () => state.prefs.regions?.[city()]?.equipment || null;
// Можно ли предлагать кандидата (блюдо или продукт) в текущем городе
export function isExcluded(cand) {
  const ids = cand.ingredients ? cand.ingredients.map((i) => i.foodId) : [cand.id];
  const names = (cand.ingredients ? cand.ingredients.map((i) => norm(food(i.foodId)?.name)) : []).concat(norm(cand.name));
  if (strictHit(ids, names)) return true;
  if (cand.ingredients) {
    const m = cand.meal || cand;
    if (m.cities && !m.cities.includes(city())) return true;
    const eq = equipmentHere();
    if (eq && m.equipment?.some((e) => !eq.includes(e))) return true;
    return cand.ingredients.some((i) => {
      const fp = foodPref(i.foodId);
      return fp.s === 'avoid' || fp.s === 'unknown' || (fp.cities && !fp.cities.includes(city()));
    });
  }
  const fp = foodPref(cand.id);
  return fp.s === 'avoid' || fp.s === 'unknown' || fp.rare || fp.dish || (fp.cities && !fp.cities.includes(city()));
}

// Веса из порядка приоритетов пользователя (вкус → цена → белок → разнообразие → простота → калории → польза)
const RANK_W = [1.6, 1.25, 1.0, 0.85, 0.6, 0.5, 0.35];
function weights() {
  const order = state.prefs.ranking || ['protein', 'calories', 'taste', 'price', 'variety', 'ease', 'health'];
  const w = {};
  order.forEach((k, i) => (w[k] = RANK_W[i] ?? 0.3));
  for (const k of ['taste', 'price', 'protein', 'variety', 'ease', 'calories', 'health']) if (w[k] == null) w[k] = 0.3;
  return w;
}

// ---------- кандидаты ----------
function c0Scales(f) { return ['банка', 'пачка', 'порция', 'стакан', 'лист'].includes(f.unit) ? [0.5, 1, 1.5] : f.unitG <= 60 ? [1, 2, 3, 4] : [0.5, 1, 1.5, 2]; }
function pantryMap() {
  const m = new Map();
  for (const p of live('pantry').filter(inCity)) m.set(p.foodId, p.g == null ? Infinity : p.g);
  return m;
}
export function candidates({ includeFoods = true } = {}) {
  const out = [];
  for (const meal of live('meals')) {
    if (meal.out) continue; // кафе и фастфуд — только по его выбору, не предлагаем
    out.push({ kind: 'meal', id: meal.id, key: 'meal:' + meal.id, name: meal.name, meal, ingredients: countedIngs(meal), time: meal.time || 15, scales: [0.75, 1, 1.25, 1.5] });
  }
  if (includeFoods) {
    for (const f of allFoods()) {
      if (!f.tags?.includes('без готовки') || f.tags.includes('напиток') || f.tags.includes('соус')) continue;
      out.push({ kind: 'food', id: f.id, key: 'food:' + f.id, name: f.name, food: f, time: 1, scales: c0Scales(f) });
    }
  }
  return out.filter((c) => !isExcluded(c));
}

function candNutr(c, s) {
  if (c.kind === 'meal') {
    const n = mealNutr(c.meal, s);
    return { ...n, cost: n.costKnown ? n.cost : null, label: s === 1 ? '1 порция' : `${fmtNum(s)} порции`, servings: s };
  }
  const g = c.food.unitG * s;
  return { ...nutr(c.id, g), g, label: unitLabel(c.food, g) };
}
export function unitLabel(f, g) {
  if (!f) return r0(g) + ' г';
  const units = g / f.unitG;
  if (['шт', 'снэк', 'ломтик', 'скуп', 'банка', 'лист', 'кусок', 'стакан', 'ложка'].includes(f.unit) && Math.abs(units - Math.round(units * 2) / 2) < 0.01) {
    return `${fmtNum(units)} ${f.unit} · ${r0(g)} г`;
  }
  return r0(g) + ' г';
}
export const fmtNum = (x) => (Math.round(x * 100) / 100).toString().replace('.', ',');

// Разнообразие: одно и то же два дня подряд — сильный штраф (иногда повтор допустим)
function recentlyEaten(c, date) {
  let pen = 0;
  for (const e of live('diary')) {
    if (!e.ref || e.ref.type + ':' + e.ref.id !== c.key) continue;
    const days = (new Date(date) - new Date(e.date)) / 864e5;
    if (days >= 0 && days < 1) pen = Math.max(pen, 0.9);
    else if (days >= 1 && days < 2) pen = Math.max(pen, 1.3);
    else if (days >= 2 && days < 4) pen = Math.max(pen, 0.3);
  }
  if (c.kind === 'meal') {
    for (const d of [addDays(date, -1), addDays(date, 1)]) if (planFor(d).some((p) => p.mealId === c.id)) pen = Math.max(pen, 1.3);
  }
  return pen;
}

// Главная функция рекомендаций. rem — оставшиеся {kcal,p,f,c,budget,budgetHard}.
export function recommend({ date = today(), rem = null, n = 6, exclude = [], includeFoods = true, quickOnly = false } = {}) {
  rem = rem || remaining(date);
  const W = weights();
  // одна рекомендация — это один приём пищи, а не весь остаток дня
  const tg = rem.t || targets();
  const R = { kcal: Math.min(Math.max(rem.kcal, 0), Math.max(450, tg.kcal * 0.4)), p: Math.min(Math.max(rem.p, 0), Math.max(35, tg.p * 0.4)), f: Math.max(rem.f, 0) };
  const pantry = pantryMap();
  const maxPrep = state.prefs.maxPrep || null;
  const c0 = cur();
  const scored = [];
  for (const c of candidates({ includeFoods })) {
    if (exclude.includes(c.key)) continue;
    if (quickOnly && c.time > 10) continue;
    let best = null;
    for (const s of c.scales) {
      const x = candNutr(c, s);
      if (x.kcal <= 0) continue;
      const pFit = Math.min(x.p, R.p) / Math.max(R.p, 25) * 1.6 + Math.min(1, (x.p * 4) / x.kcal) * 0.6;
      let kFit = x.kcal > R.kcal * 1.05 + 40 ? -(x.kcal - R.kcal) / 180 * 1.6 : Math.min(1, x.kcal / Math.max(R.kcal, 200)) * 0.6;
      if (x.f > R.f + 8) kFit -= (x.f - R.f) / 15;
      if (c.kind === 'food' && x.g > 250) kFit -= (x.g - 250) / 200 * 0.6; // нереально большие порции
      if (c.kind === 'meal' && s > 1.5) kFit -= (s - 1.5) * 0.6;
      const fit = pFit * W.protein + kFit * Math.max(W.calories, 0.8);
      if (!best || fit > best.fit) best = { s, x, fit };
    }
    if (!best) continue;
    const reasons = [];
    // вкус: обучение на выборе + отмеченные любимые блюда
    let taste = prefOf(c);
    if (c.meal?.status === 'liked') { taste += 0.5; reasons.push('любимое'); }
    else if (c.meal?.status === 'suggested') taste -= 0.15;
    else if (taste > 0.25) reasons.push('тебе нравится');
    let score = best.fit + taste * W.taste;
    // простота
    if (maxPrep && c.time > maxPrep) score -= 0.6 * W.ease;
    else if (c.time <= 10) { score += 0.25 * W.ease; reasons.push(c.time <= 3 ? 'без готовки' : `${c.time} мин`); }
    // кладовая
    if (c.ingredients) {
      const ky = best.s / mealYield(c.meal);
      const have = c.ingredients.length ? c.ingredients.filter((i) => (pantry.get(i.foodId) || 0) >= i.g * ky).length / c.ingredients.length : 0;
      score += have * 0.6;
      if (have === 1) reasons.push('всё есть дома'); else if (have >= 0.5) reasons.push('почти всё есть дома');
    } else if (pantry.has(c.id)) { score += 0.45; reasons.push('есть дома'); }
    // цена
    const cost = SHOW_MONEY ? best.x.cost : null;
    if (cost != null && best.x.p > 3) {
      const perP = cost / best.x.p;
      const cheapRef = c0 === 'EUR' ? 0.06 : 25; // «нормальная» цена грамма белка
      score += Math.max(-0.4, Math.min(0.5, (cheapRef - perP) / cheapRef * 0.5)) * W.price;
      if (perP < cheapRef * 0.7) reasons.push('дёшево за белок');
    }
    if (cost != null && rem.budgetHard != null && cost > rem.budgetHard) score -= 3; // выше предела — почти никогда
    else if (cost != null && rem.budget != null && cost > rem.budget) score -= 0.5 * W.price;
    // разнообразие
    score -= recentlyEaten(c, date) * W.variety;
    if (best.x.p >= 25) reasons.unshift(`+${r0(best.x.p)} г белка`);
    scored.push({ ...c, scale: best.s, n: best.x, score, reasons });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, n);
}

// Комбинации блюд, закрывающие остаток дня
export function combos({ date = today(), count = 3 } = {}) {
  const rem0 = remaining(date);
  if (rem0.kcal < 150 && rem0.p < 10) return [];
  const firsts = recommend({ date, rem: rem0, n: count * 2 });
  const out = [], used = new Set();
  for (const first of firsts) {
    if (out.length >= count) break;
    if (used.has(first.key)) continue;
    const parts = [first];
    let rem = sub(rem0, first.n);
    for (let k = 0; k < 2 && (rem.kcal > 180 || rem.p > 15); k++) {
      const next = recommend({ date, rem, n: 1, exclude: parts.map((p) => p.key) })[0];
      if (!next || next.n.kcal > rem.kcal + 150) break;
      parts.push(next); rem = sub(rem, next.n);
    }
    used.add(first.key);
    const tot = sum(parts.map((p) => p.n));
    out.push({ parts, tot, left: rem });
  }
  return out;
}
const sub = (r, x) => ({ kcal: r.kcal - x.kcal, p: r.p - x.p, f: r.f - x.f, c: r.c - x.c, budget: r.budget == null || x.cost == null ? r.budget : r.budget - x.cost });

// ---------- планировщик ----------
export const planFor = (date) => live('plan').filter((p) => p.date === date && inCity(p)).sort((a, b) => (a.t || 0) - (b.t || 0) || a.id.localeCompare(b.id));
// План дня — просто список блюд (обычно 1–2 больших приёма). Заполняем до mealsPerDay.
export function planDay(date, { overwrite = false } = {}) {
  const t = targets();
  const n = mealsPerDay();
  if (overwrite) for (const p of planFor(date)) del('plan', p.id);
  const usedWeek = new Map();
  for (let i = -6; i <= 6; i++) for (const p of planFor(addDays(date, i))) usedWeek.set(p.mealId, (usedWeek.get(p.mealId) || 0) + 1);
  const created = [];
  while (planFor(date).length < n) {
    const left = n - planFor(date).length;
    const pt = planTotals(date);
    const share = (x) => Math.max(0, (t[x] - pt[x]) / left);
    const rem = { kcal: share('kcal'), p: share('p'), f: share('f'), c: share('c'), budget: null, t };
    const usedToday = planFor(date).map((p) => 'meal:' + p.mealId);
    const pick = recommend({ date, rem, n: 8, includeFoods: false, exclude: usedToday })
      .map((c) => ({ ...c, score: c.score - (usedWeek.get(c.id) || 0) * 0.45 }))
      .sort((a, b) => b.score - a.score)[0];
    if (!pick) break;
    usedWeek.set(pick.id, (usedWeek.get(pick.id) || 0) + 1);
    created.push(put('plan', { id: city() + ':' + date + ':' + uid(), city: city(), date, mealId: pick.id, servings: pick.scale, t: Date.now() }, 'plan'));
  }
  return created;
}
export function swapOptions(planItem, n = 5) {
  const t = targets();
  const k = 1 / mealsPerDay();
  const rem = { kcal: t.kcal * k, p: t.p * k, f: t.f * k, c: t.c * k, budget: null, t };
  const others = planFor(planItem.date).filter((p) => p.id !== planItem.id).map((p) => 'meal:' + p.mealId);
  return recommend({ date: planItem.date, rem, n: n + 1, includeFoods: false, exclude: others })
    .filter((c) => c.id !== planItem.mealId).slice(0, n);
}
export function planTotals(date) {
  return sum(planFor(date).map((p) => { const m = get('meals', p.mealId); return m ? mealNutr(m, p.servings || 1) : {}; }));
}

// ---------- покупки ----------
export function shoppingFromPlan(from, days) {
  const need = new Map();
  for (let i = 0; i < days; i++) {
    for (const p of planFor(addDays(from, i))) {
      const m = get('meals', p.mealId); if (!m) continue;
      for (const ing of countedIngs(m)) need.set(ing.foodId, (need.get(ing.foodId) || 0) + ing.g * (p.servings || 1) / mealYield(m));
    }
  }
  const pantry = pantryMap();
  const out = [];
  for (const [foodId, g] of need) {
    const have = pantry.get(foodId) || 0;
    const left = have === Infinity ? 0 : g - have;
    if (left <= 0) continue;
    const f = food(foodId);
    const price = priceOf(f);
    out.push({ foodId, name: f?.name || foodId, g: Math.ceil(left / 10) * 10, cost: price == null ? null : price * left / 1000 });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}

// ---------- дешёвый белок ----------
export function cheapProtein(n = 8) {
  return allFoods()
    .filter((f) => f.p >= 8 && priceOf(f) != null && !isExcluded(f))
    .map((f) => ({ f, perP: priceOf(f) / 1000 / (f.p / 100), dens: f.p * 4 / f.kcal }))
    .sort((a, b) => a.perP - b.perP)
    .slice(0, n);
}

// ---------- начальные данные ----------
export function ensureSeeds(seedMeals) {
  if (state.meals.length) return;
  for (const m of seedMeals) {
    state.meals.push({ id: m.id, name: m.name, time: m.time, steps: m.steps,
      ingredients: m.ingredients.map(([foodId, g]) => ({ foodId, g })), fav: true, updatedAt: 1 });
  }
}

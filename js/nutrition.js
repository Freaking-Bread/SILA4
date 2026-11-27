// Питание: расчёт КБЖУ и стоимости, цели, тренд веса, офлайн-рекомендательный движок, планировщик, покупки.
// Все цифры считаются детерминированно из справочника; оценки (фото/ИИ) помечаются флагом est.

import { state, live, get, put, uid } from './db.js';
import { BASE_FOODS } from './foods.js';

export const SLOTS = [
  { id: 'breakfast', name: 'Завтрак', share: 0.25 },
  { id: 'lunch', name: 'Обед', share: 0.35 },
  { id: 'dinner', name: 'Ужин', share: 0.3 },
  { id: 'snack', name: 'Перекус', share: 0.1 },
];
export const slotName = (id) => SLOTS.find((s) => s.id === id)?.name || 'Перекус';

export const cur = () => (state.profile.city === 'rome' ? 'EUR' : 'KZT');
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
export function mealNutr(meal, servings = 1) {
  const t = sum((meal.ingredients || []).map((i) => nutr(i.foodId, i.g * servings)));
  t.g = (meal.ingredients || []).reduce((s, i) => s + i.g * servings, 0);
  return t;
}

// ---------- дневник ----------
export const dayEntries = (date) => live('diary').filter((e) => e.date === date).sort((a, b) => (a.t || 0) - (b.t || 0));
export const dayTotals = (date) => sum(dayEntries(date));

export function entryFromFood(foodId, g, extra = {}) {
  const f = food(foodId);
  const n = nutr(foodId, g);
  return { name: f?.name || foodId, ref: { type: 'food', id: foodId }, g, ...n, cur: cur(), ...extra };
}
export function entryFromMeal(meal, servings = 1, extra = {}) {
  const n = mealNutr(meal, servings);
  return { name: meal.name, ref: { type: 'meal', id: meal.id }, servings, g: n.g, kcal: n.kcal, p: n.p, f: n.f, c: n.c, cost: n.costKnown ? n.cost : null, cur: cur(), ...extra };
}
export function logEntry(date, slot, entry) {
  const rec = put('diary', { id: uid(), date, slot, t: Date.now(), ...entry }, 'diary');
  if (entry.ref) learn(entry.ref.type + ':' + entry.ref.id, 'log');
  return rec;
}
export function guessSlot(d = new Date()) {
  const h = d.getHours();
  return h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 21 ? 'dinner' : 'snack';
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

export function targets() {
  const pr = state.profile;
  const wt = weightTrend();
  const w = wt.trend ?? pr.weight;
  const bmr = pr.age && pr.height
    ? 10 * w + 6.25 * pr.height - 5 * pr.age + (pr.sex === 'f' ? -161 : 5)
    : 22.5 * w;
  const formula = bmr * (pr.activity || 1.4);
  let tdee = formula, source = 'formula';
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
  return { kcal, p, f, c, bmr: Math.round(bmr), tdee: Math.round(tdee), mode: maintain ? 'maintain' : 'cut', source, weight: w, rate: wt.rate, needsProfile: !(pr.age && pr.height) };
}

export function remaining(date = today()) {
  const t = targets(), d = dayTotals(date);
  const budget = state.prefs.budgetDay?.[cur()] ?? null;
  return { kcal: t.kcal - d.kcal, p: t.p - d.p, f: t.f - d.f, c: t.c - d.c, budget: budget == null ? null : budget - d.cost, t, d };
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
  if (cand.ingredients) {
    const ing = cand.ingredients.map((i) => m.get('food:' + i.foodId) || 0);
    s += avg(ing) * 0.5;
  }
  return Math.tanh(s / 4);
}

// ---------- исключения ----------
function norm(s) { return (s || '').toLowerCase().replace(/ё/g, 'е'); }
export function isExcluded(cand) {
  const bad = [...(state.prefs.excluded || []), ...(state.prefs.allergies || [])].map(norm).filter(Boolean);
  if (!bad.length) return false;
  const ids = cand.ingredients ? cand.ingredients.map((i) => i.foodId) : [cand.id];
  const names = cand.ingredients ? cand.ingredients.map((i) => norm(food(i.foodId)?.name)) : [norm(cand.name)];
  names.push(norm(cand.name));
  return bad.some((b) => ids.includes(b) || names.some((n) => n.includes(b)));
}

// ---------- кандидаты ----------
function c0Scales(f) { return ['банка', 'пачка', 'порция', 'стакан', 'лист'].includes(f.unit) ? [0.5, 1, 1.5] : f.unitG <= 60 ? [1, 2, 3, 4] : [0.5, 1, 1.5, 2]; }
function pantryMap() {
  const m = new Map();
  for (const p of live('pantry')) m.set(p.foodId, p.g == null ? Infinity : p.g);
  return m;
}
export function candidates({ includeFoods = true } = {}) {
  const out = [];
  for (const meal of live('meals')) {
    out.push({ kind: 'meal', id: meal.id, key: 'meal:' + meal.id, name: meal.name, meal, ingredients: meal.ingredients, time: meal.time || 15, slots: meal.slots || [], scales: [0.75, 1, 1.25, 1.5, 2] });
  }
  if (includeFoods) {
    for (const f of allFoods()) {
      if (!f.tags?.includes('без готовки') || f.tags.includes('напиток') || f.tags.includes('соус')) continue;
      out.push({ kind: 'food', id: f.id, key: 'food:' + f.id, name: f.name, food: f, time: 1, slots: [], scales: c0Scales(f) });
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
  if (['шт', 'ломтик', 'скуп', 'банка', 'лист', 'кусок', 'стакан', 'ложка'].includes(f.unit) && Math.abs(units - Math.round(units * 2) / 2) < 0.01) {
    return `${fmtNum(units)} ${f.unit} · ${r0(g)} г`;
  }
  return r0(g) + ' г';
}
export const fmtNum = (x) => (Math.round(x * 100) / 100).toString().replace('.', ',');

function recentlyEaten(key, date) {
  let pen = 0;
  for (const e of live('diary')) {
    if (!e.ref || e.ref.type + ':' + e.ref.id !== key) continue;
    const days = (new Date(date) - new Date(e.date)) / 864e5;
    if (days >= 0 && days < 1) pen = Math.max(pen, 0.7);
    else if (days >= 1 && days < 3) pen = Math.max(pen, 0.3);
  }
  return pen;
}

// Главная функция рекомендаций. rem — оставшиеся {kcal,p,f,c,budget}.
export function recommend({ date = today(), slot = null, rem = null, n = 6, exclude = [], includeFoods = true, quickOnly = false } = {}) {
  rem = rem || remaining(date);
  // одна рекомендация — это один приём пищи, а не весь остаток дня
  const tg = rem.t || targets();
  const R = { kcal: Math.min(Math.max(rem.kcal, 0), Math.max(450, tg.kcal * 0.4)), p: Math.min(Math.max(rem.p, 0), Math.max(35, tg.p * 0.4)), f: Math.max(rem.f, 0) };
  const pantry = pantryMap();
  const maxPrep = state.prefs.maxPrep || 30;
  const c0 = cur();
  const scored = [];
  for (const c of candidates({ includeFoods })) {
    if (exclude.includes(c.key)) continue;
    if (quickOnly && c.time > 10) continue;
    let best = null;
    for (const s of c.scales) {
      const x = candNutr(c, s);
      if (x.kcal <= 0) continue;
      let fit = 0;
      fit += Math.min(x.p, R.p) / Math.max(R.p, 25) * 2.2;
      if (x.kcal > R.kcal * 1.05 + 40) fit -= (x.kcal - R.kcal) / 180 * 1.6;
      else fit += Math.min(1, x.kcal / Math.max(R.kcal, 200)) * 0.6;
      if (x.f > R.f + 8) fit -= (x.f - R.f) / 15;
      fit += Math.min(1, (x.p * 4) / x.kcal) * 0.9; // белковая плотность
      if (c.kind === 'food' && x.g > 250) fit -= (x.g - 250) / 200 * 0.6; // нереально большие порции — штраф
      if (c.kind === 'meal' && s > 1.5) fit -= (s - 1.5) * 0.6;
      if (!best || fit > best.fit) best = { s, x, fit };
    }
    if (!best) continue;
    const reasons = [];
    const pref = prefOf(c);
    let score = best.fit + pref * 1.3;
    if (pref > 0.25) reasons.push('тебе нравится');
    // слот
    if (slot && c.slots.includes(slot)) score += 0.35;
    // время приготовления
    if (c.time > maxPrep) score -= 0.6; else if (c.time <= 10) { score += 0.15; reasons.push(c.time <= 3 ? 'без готовки' : `${c.time} мин`); }
    // кладовая
    if (c.ingredients) {
      const have = c.ingredients.filter((i) => (pantry.get(i.foodId) || 0) >= i.g * best.s).length / c.ingredients.length;
      score += have * 0.7;
      if (have === 1) reasons.push('всё есть дома'); else if (have >= 0.5) reasons.push('почти всё есть дома');
    } else if (pantry.has(c.id)) { score += 0.5; reasons.push('есть дома'); }
    // цена
    const cost = best.x.cost;
    if (cost != null && best.x.p > 3) {
      const perP = cost / best.x.p;
      const cheapRef = c0 === 'EUR' ? 0.06 : 25; // цена грамма белка, которую считаем «нормальной»
      score += Math.max(-0.4, Math.min(0.5, (cheapRef - perP) / cheapRef * 0.5));
      if (perP < cheapRef * 0.7) reasons.push('дёшево за белок');
    }
    if (rem.budget != null && cost != null && cost > rem.budget) score -= 0.5;
    // разнообразие
    const pen = recentlyEaten(c.key, date);
    score -= pen;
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
export const planFor = (date) => live('plan').filter((p) => p.date === date);
export function planDay(date, { overwrite = false } = {}) {
  const t = targets();
  const usedWeek = new Map();
  for (let i = -6; i <= 6; i++) for (const p of planFor(addDays(date, i))) usedWeek.set(p.mealId, (usedWeek.get(p.mealId) || 0) + 1);
  const created = [];
  for (const slot of SLOTS) {
    const existing = planFor(date).find((p) => p.slot === slot.id);
    if (existing && !overwrite) continue;
    const rem = { kcal: t.kcal * slot.share, p: t.p * slot.share, f: t.f * slot.share, c: t.c * slot.share, budget: null };
    const list = recommend({ date, slot: slot.id, rem, n: 8, includeFoods: false })
      .filter((c) => !c.slots.length || c.slots.includes(slot.id))
      .map((c) => ({ ...c, score: c.score - (usedWeek.get(c.id) || 0) * 0.45 }))
      .sort((a, b) => b.score - a.score);
    const pick = list[0];
    if (!pick) continue;
    usedWeek.set(pick.id, (usedWeek.get(pick.id) || 0) + 1);
    if (existing) created.push(put('plan', { ...existing, mealId: pick.id, servings: pick.scale }, 'plan'));
    else created.push(put('plan', { id: date + ':' + slot.id, date, slot: slot.id, mealId: pick.id, servings: pick.scale }, 'plan'));
  }
  return created;
}
export function swapOptions(planItem, n = 5) {
  const t = targets();
  const share = SLOTS.find((s) => s.id === planItem.slot)?.share || 0.25;
  const rem = { kcal: t.kcal * share, p: t.p * share, f: t.f * share, c: t.c * share, budget: null };
  return recommend({ date: planItem.date, slot: planItem.slot, rem, n: n + 1, includeFoods: false })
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
      for (const ing of m.ingredients) need.set(ing.foodId, (need.get(ing.foodId) || 0) + ing.g * (p.servings || 1));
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
    state.meals.push({ id: m.id, name: m.name, time: m.time, slots: m.slots, steps: m.steps,
      ingredients: m.ingredients.map(([foodId, g]) => ({ foodId, g })), fav: true, updatedAt: 1 });
  }
}

// Локальный разбор фраз о еде: «четыре яйца, два чизбургера и протеиновый коктейль», «200 г творога».
import { allFoods, food } from './nutrition.js';

const NUM = {
  'один': 1, 'одна': 1, 'одно': 1, 'одну': 1, 'два': 2, 'две': 2, 'три': 3, 'четыре': 4, 'пять': 5, 'шесть': 6,
  'семь': 7, 'восемь': 8, 'девять': 9, 'десять': 10, 'пол': 0.5, 'половину': 0.5, 'половина': 0.5,
  'полтора': 1.5, 'полторы': 1.5, 'пару': 2, 'пара': 2, 'несколько': 2, 'сто': 100, 'двести': 200, 'триста': 300,
};
const UNIT = [
  [/^(кг|килограмм)/, 'kg'], [/^(г|гр|грамм)/, 'g'], [/^(мл|миллилитр)/, 'g'], [/^(л|литр)/, 'l'],
  [/^ложк/, 'spoon'], [/^стакан/, 'glass'], [/^(шт|штук)/, 'unit'], [/^(порци|тарелк)/, 'unit'],
  [/^(банк|бутылк)/, 'unit'], [/^(кус|ломт|скуп|мерн)/, 'unit'],
];

export const norm = (s) => (s || '').toLowerCase().replace(/ё/g, 'е');

let aliasIndex = null, aliasKey = null;
function index() {
  const foods = allFoods();
  if (aliasIndex && aliasKey === foods) return aliasIndex;
  const list = [];
  for (const f of foods) {
    const names = new Set([...(f.aliases || []), f.name]);
    for (const a of names) { const n = norm(a).trim(); if (n.length >= 3) list.push({ a: n, id: f.id }); }
  }
  list.sort((x, y) => y.a.length - x.a.length);
  aliasIndex = list; aliasKey = foods;
  return list;
}

// Ищет все упоминания продуктов в тексте
function findFoods(text) {
  const t = norm(text);
  const taken = new Array(t.length).fill(false);
  const hits = [];
  for (const { a, id } of index()) {
    let from = 0;
    while (true) {
      const i = t.indexOf(a, from);
      if (i < 0) break;
      from = i + 1;
      if (i > 0 && /[а-яa-z]/.test(t[i - 1])) continue; // только с начала слова
      let j = i + a.length;
      while (j < t.length && /[а-яa-z]/.test(t[j])) j++;
      const tail = j - (i + a.length);
      if (tail > (a.length <= 4 ? 2 : 6)) continue;
      if (taken.slice(i, j).some(Boolean)) continue;
      for (let k = i; k < j; k++) taken[k] = true;
      hits.push({ i, j, id });
    }
  }
  return hits.sort((x, y) => x.i - y.i);
}

function qtyBefore(chunk) {
  // берём последние слова перед названием продукта
  const words = chunk.trim().split(/\s+/).slice(-4);
  let n = null, unit = null;
  for (let k = 0; k < words.length; k++) {
    const w = words[k];
    const m = w.match(/^(\d+(?:[.,]\d+)?)([а-яa-z]*)$/);
    if (m) { n = parseFloat(m[1].replace(',', '.')); unit = unitOf(m[2]) || unitOf(words[k + 1] || '') || null; continue; }
    if (NUM[w] != null) { n = (n && n >= 100 ? n : 0) + NUM[w]; unit = unitOf(words[k + 1] || '') || unit; continue; }
  }
  return { n, unit };
}
function unitOf(w) {
  for (const [re, u] of UNIT) if (re.test(w)) return u;
  return null;
}

export function parseFoods(text) {
  const t = norm(text);
  const hits = findFoods(text);
  const items = [];
  let prevEnd = 0;
  for (const h of hits) {
    const before = t.slice(prevEnd, h.i).split(/[,.;!?\n]| и | плюс | а также /).pop();
    const after = t.slice(h.j, h.j + 18);
    let { n, unit } = qtyBefore(before);
    // «творог 200 г», «рис 150гр»
    const am = after.match(/^\s*(\d+(?:[.,]\d+)?)\s*(кг|г|гр|грамм|мл|л)\b/);
    if (am && n == null) { n = parseFloat(am[1].replace(',', '.')); unit = unitOf(am[2]); }
    const f = food(h.id);
    let g;
    if (n == null) g = f.unitG;
    else if (unit === 'kg' || unit === 'l') g = n * 1000;
    else if (unit === 'g') g = n;
    else if (unit === 'spoon') g = f.unit === 'ложка' ? n * f.unitG : n * 15;
    else if (unit === 'glass') g = f.unit === 'стакан' ? n * f.unitG : n * 250;
    else g = n * f.unitG;
    items.push({ foodId: h.id, g: Math.round(g), qty: n, unit });
    prevEnd = h.j;
  }
  // объединяем дубли
  const m = new Map();
  for (const it of items) { const x = m.get(it.foodId); if (x) x.g += it.g; else m.set(it.foodId, { ...it }); }
  return [...m.values()];
}

export function intents(text) {
  const t = norm(text);
  return {
    calc: /рассчитай|посчитай|кбжу|калори|сколько (в|было|съел)/.test(t),
    suggest: /что (мне )?(еще|ещё)?\s*(съесть|поесть|покушать)|предлож|посоветуй|чем (до)?брать|что съесть|что поесть/.test(t),
    add: /добавь|запиши|внеси|занеси/.test(t),
    planDay: /(план|меню|рацион).{0,12}(день|сегодня|завтра)/.test(t),
    planWeek: /(план|меню|рацион).{0,12}недел/.test(t),
    pantry: /из того,? что есть|что приготовить|рецепт|в холодильник|из кладов|из продуктов/.test(t),
    cheap: /дешев|дёшев|бюджет|эконом/.test(t),
    left: /сколько осталось|остаток|осталось/.test(t),
    ate: /съел|поел|выпил|скушал|сожрал|навернул|захавал|похавал/.test(t),
  };
}

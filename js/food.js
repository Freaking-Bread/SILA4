// Раздел «Похавать»: дневник, ассистент, блюда, план на неделю, кладовая и покупки, продукты.
import { state, live, get, put, del, uid, photos, local, setObj } from './db.js';
import {
  cur, curSign, money, SHOW_MONEY, r0, today, addDays, isoDate, allFoods, food, nutr, sum, mealNutr, mealYield, countedIngs, adjCount, dayEntries, dayTotals,
  entryFromFood, entryFromMeal, logEntry, recentEntries, targets, remaining, weightTrend, weightSeries,
  learn, recommend, combos, planFor, planDay, swapOptions, planTotals, shoppingFromPlan, cheapProtein, unitLabel, fmtNum, priceOf,
  city, budget, foodBadge, foodPref, isExcluded,
} from './nutrition.js';
import { ask } from './assistant.js';
import { aiEnabled, blobToBase64 } from './ai.js';
import { fetchPhoto } from './sync.js';
import { DISH_ICON, FOOD_ICON } from './dishicons.js';
import { ui, render, go } from './nav.js';
import { actions, esc, ic, on, openSheet, closeSheet, sheetHead, toast, lineChart, fmt, md, dateLong, dateShort, dow, RU_DOW, RU_DOW_S, $, $$, compressImage, pickFile, monoCover } from './ui.js';

// Креатин — личное напоминание на каждый день; ни на прогресс, ни на стрики не влияет
function creatineRow(d) {
  const done = !!get('daily', 'd_' + d)?.creatine;
  return `<button class="card creat ${done ? 'on' : ''}" data-a="creatine" data-d="${d}" aria-pressed="${done}"><span class="creat__box">${ic('check')}</span><b>Креатин</b></button>`;
}
on('creatine', (el) => {
  const d = el.dataset.d, id = 'd_' + d, r = get('daily', id) || { id, date: d };
  put('daily', { ...r, creatine: !r.creatine }, 'daily'); render();
});

export const FOOD_SUBS = [
  ['diary', 'Дневник', 'flame'], ['meals', 'Блюда', 'book'], ['plan', 'План', 'cal'],
  ['pantry', 'Дома и покупки', 'cart'], ['chat', 'Ассистент', 'spark'],
];

let diaryDate = today();
const here = (r) => !r.city || r.city === city();
const badge = (id) => { const b = foodBadge(id); return b ? `<span class="pill ${b === 'не ем' ? 'down' : b === 'не пробовал' ? '' : 'warn'}">${b}</span>` : ''; };
const badRank = (id) => { const s = foodPref(id).s; return s === 'avoid' ? 2 : s === 'unknown' ? 1 : 0; };
const macroLine = (x) => `<span class="macros"><i class="P">Б</i> ${r0(x.p)} · <i class="F">Ж</i> ${r0(x.f)} · <i class="C">У</i> ${r0(x.c)}</span>`;

export function renderFood() {
  const sub = ui.sub.food;
  if (sub === 'chat') return chatView();
  if (sub === 'meals') return mealsView();
  if (sub === 'plan') return planView();
  if (sub === 'pantry') return pantryView();
  return diaryView();
}

// ================= ДНЕВНИК =================
function dayLabel(d) {
  if (d === today()) return 'Сегодня';
  if (d === addDays(today(), -1)) return 'Вчера';
  if (d === addDays(today(), 1)) return 'Завтра';
  return `${dateLong(d)}, ${RU_DOW[dow(d)]}`;
}
function ring(val, goal) {
  const R = 54, C = 2 * Math.PI * R;
  const k = Math.min(1, goal > 0 ? val / goal : 0);
  return `<div class="ring"><svg viewBox="0 0 132 132"><circle class="bgc" cx="66" cy="66" r="${R}"/><circle class="fg ${val > goal * 1.05 ? 'over' : ''}" cx="66" cy="66" r="${R}" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - k)}"/></svg>
    <div class="ring__c"><b>${r0(Math.max(0, goal - val))}</b><span>${val > goal ? 'сверх: ' + r0(val - goal) : 'ккал осталось'}</span></div></div>`;
}
function mbar(label, val, goal, color) {
  return `<div class="mbar"><div class="mbar__top"><span>${label}</span><b>${r0(val)} <span class="dim">/ ${r0(goal)} г</span></b></div>
    <div class="mbar__track"><div class="mbar__fill" style="width:${Math.min(100, goal ? val / goal * 100 : 0)}%;background:${color}"></div></div></div>`;
}

function diaryView() {
  const d = diaryDate;
  const t = targets();
  const tot = dayTotals(d);
  const entries = dayEntries(d);
  const bd = budget();
  const costCls = bd.hard != null && tot.cost > bd.hard ? 'var(--down)' : bd.soft != null && tot.cost > bd.soft ? 'var(--warn)' : '';
  const recents = recentEntries(14);
  const recs = d === today() ? recommend({ n: 3 }) : [];
  const wt = weightTrend();
  const ws = weightSeries().slice(-30);
  return `<div class="page">
    <div class="datebar"><button class="iconbtn" data-a="dDate" data-d="-1">${ic('left')}</button><b>${dayLabel(d)}</b><button class="iconbtn" data-a="dDate" data-d="1">${ic('right')}</button></div>
    <section class="hero food-hero">
      <div class="rings">${ring(tot.kcal, t.kcal)}
        <div>${mbar('Белок', tot.p, t.p, 'var(--p)')}${mbar('Жиры', tot.f, t.f, 'var(--f)')}${mbar('Углеводы', tot.c, t.c, 'var(--c)')}</div></div>
      <div class="row between wrap" style="margin-top:14px;gap:8px">
        <span class="pill acc" style="background:rgba(255,159,67,.14);color:var(--food)">${t.mode === 'cut' ? 'Снижение веса' : 'Поддержание'} · ${r0(t.kcal)} ккал</span>
        <span class="muted small num">${ic('flame')} ${r0(tot.kcal)} ккал${SHOW_MONEY ? ` · <span style="color:${costCls}">${money(tot.cost)}</span>${bd.soft != null ? ' из ' + money(bd.soft) : ''}${bd.hard != null && tot.cost > bd.soft ? ' · предел ' + money(bd.hard) : ''}` : ''}</span>
      </div>
    </section>
    ${t.needsProfile ? `<button class="card row" style="width:100%;text-align:left;margin-top:12px" data-a="settings" data-sec="profile"><span class="ind same">${ic('info')}</span><div class="grow"><b>Возраст и рост</b><div class="muted small">для точной нормы калорий</div></div>${ic('right')}</button>` : ''}
    ${creatineRow(d)}
    <div class="sec"><h2>Съедено</h2><button class="btn sm food" data-a="addFood">${ic('plus')}Добавить</button></div>
    ${entries.length ? `<div class="list">${entries.map(entryRow).join('')}</div>` : `<div class="empty small">Пока пусто</div>`}
    ${recents.length ? `<div class="sec"><h2>Быстро</h2></div>
      <div class="quick">${recents.map((e) => `<button class="qchip" data-a="quickLog" data-id="${e.id}">${mealOf(e) ? mealThumb(mealOf(e), 'sm') : ''}<span><b>${esc(e.name)}</b><span>${e.servings && e.servings !== 1 ? fmtNum(e.servings) + ' порц. · ' : e.g ? r0(e.g) + ' г · ' : ''}${r0(e.kcal)} ккал · Б ${r0(e.p)}</span></span></button>`).join('')}</div>` : ''}
    ${recs.length && t.kcal - tot.kcal > 120 ? `<div class="sec"><h2>Что съесть дальше</h2><button class="btn sm ghost" data-a="combos">${ic('spark')}Комбинации</button></div>
      ${recs.map((c, i) => recCard(c, i)).join('')}` : ''}
    <div class="sec"><h2>Вес</h2><span class="muted">цель ${fmt(state.profile.goalMin)}–${fmt(state.profile.goalMax)} кг</span></div>
    <div class="card">
      <div class="row between"><div><b style="font:800 28px var(--fontD)" class="num">${wt.last != null ? fmt(wt.last) : fmt(state.profile.weight)}</b> <span class="muted">кг</span>
        <div class="muted small">${wt.trend != null ? `тренд ${fmt(wt.trend, 2)} кг` : 'нет замеров'}${wt.rate != null ? ` · ${wt.rate > 0 ? '+' : ''}${fmt(wt.rate, 2)} кг/нед` : ''}</div></div>
        <div class="row" style="gap:6px"><input class="input num" id="wIn" inputmode="decimal" placeholder="${fmt(wt.last ?? state.profile.weight)}" style="width:92px;text-align:center"><button class="btn food" data-a="saveWeight">${ic('check')}</button></div></div>
      ${ws.length >= 2 ? `<div style="margin-top:10px">${lineChart(ws.map((w, i) => ({ x: dateShort(w.date), y: w.kg, tip: `${dateShort(w.date)}: <b>${fmt(w.kg)} кг</b>` })), { color: 'food', goal: state.profile.goalMax, ghost: wt.series.slice(-30).map((x) => x.ema) })}</div>
        <div class="legend" style="justify-content:flex-start;margin-top:4px"><span><i style="background:var(--food)"></i>замеры</span><span><i style="background:var(--t3)"></i>тренд</span><span><i style="background:var(--up)"></i>цель</span></div>` : ''}
    </div>
  </div>`;
}

function entryRow(e) {
  const m = mealOf(e);
  const fi = e.ref?.type === 'food' && FOOD_ICON[e.ref.id];
  return `<div class="li tap" data-a="editEntry" data-id="${e.id}" role="button">${m ? mealThumb(m) : fi ? `<span class="thumb"><img class="ic3d" src="img/dish/${fi}.webp" alt=""></span>` : `<span class="thumb food-dot">${ic(e.ref?.type === 'food' ? 'leaf' : 'food')}</span>`}
    <div class="li__main"><div class="li__t ellipsis">${esc(e.name)} ${e.est ? '<span class="pill est">≈ оценка</span>' : ''}</div>
      <div class="li__s">${e.servings ? fmtNum(e.servings) + ' порц.' : e.label ? esc(e.label) + ' · ' + r0(e.g) + ' г' : e.g ? r0(e.g) + ' г' : ''} · ${macroLine(e)}</div></div>
    <div class="li__r"><b>${r0(e.kcal)}</b><div class="dim small">${SHOW_MONEY && e.cost != null ? money(e.cost, e.cur) : ''}</div></div>
  </div>`;
}

function recCard(c, i) {
  return `<div class="rec">${c.meal ? mealThumb(c.meal) : ''}
    <div class="grow"><div class="li__t">${esc(c.name)}</div>
      <div class="li__s">${esc(c.n.label)} · ${r0(c.n.kcal)} ккал · ${macroLine(c.n)}${SHOW_MONEY && c.n.cost != null ? ' · ' + money(c.n.cost) : ''}</div>
      ${c.reasons.length ? `<div class="rec__why">${c.reasons.slice(0, 3).map((r) => `<span class="pill">${esc(r)}</span>`).join('')}</div>` : ''}</div>
    <div class="rec__acts"><button class="iconbtn" data-a="recNo" data-key="${c.key}" aria-label="Не хочу">${ic('x')}</button><button class="btn sm food" data-a="recYes" data-i="${i}" data-key="${c.key}" data-scale="${c.scale}">Съел</button></div>
  </div>`;
}

on('dDate', (el) => { diaryDate = addDays(diaryDate, +el.dataset.d); render(); });
on('quickLog', (el) => {
  const e = get('diary', el.dataset.id); if (!e) return;
  let rec;
  if (e.ref?.type === 'meal' && get('meals', e.ref.id)) rec = logEntry(diaryDate, entryFromMeal(get('meals', e.ref.id), e.servings || 1, { src: 'quick' }, e.opts));
  else if (e.ref?.type === 'food' && food(e.ref.id)) rec = logEntry(diaryDate, entryFromFood(e.ref.id, e.g, { src: 'quick' }));
  else { const { id, date, t, updatedAt, slot, ...rest } = e; rec = logEntry(diaryDate, { ...rest, src: 'quick' }); }
  render();
  toast(`${e.name} — записано`, () => { del('diary', rec.id); render(); });
});
on('recYes', (el) => {
  const key = el.dataset.key, scale = +el.dataset.scale;
  const [type, id] = key.split(':');
  learn(key, 'accept');
  const rec = type === 'meal' ? logEntry(today(), entryFromMeal(get('meals', id), scale, { src: 'rec' })) : logEntry(today(), entryFromFood(id, food(id).unitG * scale, { src: 'rec' }));
  render();
  toast('Записано', () => { del('diary', rec.id); render(); });
});
on('recNo', (el) => { learn(el.dataset.key, 'reject'); render(); toast('Учту — буду предлагать реже'); });
on('combos', () => {
  const list = combos({ count: 3 });
  openSheet(`${sheetHead('Чем закрыть день')}
    ${list.length ? list.map((cb, i) => `<div class="card" style="margin-top:${i ? 10 : 0}px">
      ${cb.parts.map((p) => `<div class="row between" style="padding:4px 0"><span>${esc(p.name)} <span class="dim small">${esc(p.n.label)}</span></span><span class="num">${r0(p.n.kcal)} ккал</span></div>`).join('')}
      <div class="hr" style="margin:8px 0"></div>
      <div class="row between"><span>${macroLine(cb.tot)}</span><b class="num">${r0(cb.tot.kcal)} ккал${SHOW_MONEY && cb.tot.costKnown ? ' · ' + money(cb.tot.cost) : ''}</b></div>
      <button class="btn food block" style="margin-top:10px" data-a="logCombo" data-i="${i}">${ic('check')}Записать всё</button></div>`).join('')
    : '<div class="empty">Норма на сегодня уже закрыта</div>'}`);
  lastCombos = list;
});
let lastCombos = [];
on('logCombo', (el) => {
  const cb = lastCombos[+el.dataset.i]; if (!cb) return;
  for (const p of cb.parts) {
    learn(p.key, 'accept');
    if (p.kind === 'meal') logEntry(today(), entryFromMeal(p.meal, p.scale, { src: 'rec' }));
    else logEntry(today(), entryFromFood(p.id, p.food.unitG * p.scale, { src: 'rec' }));
  }
  closeSheet(); render(); toast('Комбинация записана');
});
on('saveWeight', () => {
  const v = parseFloat(($('#wIn').value || '').replace(',', '.'));
  if (!v || v < 30 || v > 250) { toast('Введи вес в кг'); return; }
  const date = today();
  const ex = live('weights').find((w) => w.date === date);
  put('weights', { id: ex?.id || uid(), date, kg: v }, 'weights');
  setObj('profile', { weight: v });
  render(); toast('Вес записан');
});

// ---------- редактирование записи ----------
on('editEntry', (el) => {
  const e = get('diary', el.dataset.id); if (!e) return;
  portion = {};
  const isMeal = e.ref?.type === 'meal' && get('meals', e.ref.id);
  const isFood = e.ref?.type === 'food' && food(e.ref.id);
  openSheet(`${sheetHead(e.name)}
    ${e.est ? '<div class="pill est" style="margin:-6px 0 12px">≈ значения — оценка</div>' : ''}
    ${isMeal || isFood ? portionEditor(isMeal ? { meal: get('meals', e.ref.id), servings: e.servings || 1, opts: e.opts } : { food: food(e.ref.id), g: e.g }) : `
      <div class="grid2">${['kcal', 'p', 'f', 'c'].map((k) => `<label class="field"><span>${{ kcal: 'Ккал', p: 'Белок', f: 'Жиры', c: 'Углеводы' }[k]}</span><input class="input" inputmode="decimal" data-mf="${k}" value="${r0(e[k])}"></label>`).join('')}</div>`}
    <div class="foot"><button class="btn danger" data-a="delEntry" data-id="${e.id}">${ic('trash')}</button><button class="btn food" data-a="saveEntry" data-id="${e.id}">${ic('check')}Сохранить</button></div>`, { mount: mountPortion });
});
on('delEntry', (el) => { const e = get('diary', el.dataset.id); del('diary', el.dataset.id); closeSheet(); render(); toast('Удалено', () => { put('diary', { ...e }); render(); }); });
on('saveEntry', (el) => {
  const e = get('diary', el.dataset.id);
  let upd;
  if (portion.meal) upd = entryFromMeal(portion.meal, portion.servings, {}, e.opts);
  else if (portion.food) upd = entryFromFood(portion.food.id, portion.g);
  else { upd = { ...e }; $$('[data-mf]').forEach((i) => (upd[i.dataset.mf] = parseFloat(i.value.replace(',', '.')) || 0)); }
  put('diary', { ...e, ...upd, est: portion.meal || portion.food ? false : e.est }, 'diary');
  closeSheet(); render();
});


// ---------- редактор порции (пересчёт на лету) ----------
let portion = {};
function portionEditor(p) {
  portion = { ...p };
  if (p.meal) {
    return `<div class="row between"><span class="muted">Порций</span>
      <div class="stepper"><button data-ps="-0.25">${ic('minus')}</button><input id="pVal" inputmode="decimal" value="${fmtNum(p.servings)}"><button data-ps="0.25">${ic('plus')}</button></div></div>
      <div class="card" style="margin-top:12px" id="pOut"></div>`;
  }
  const f = p.food;
  return `<div class="row between"><span class="muted">Граммы</span>
    <div class="stepper"><button data-ps="-${f.unitG >= 50 ? 10 : 5}">${ic('minus')}</button><input id="pVal" inputmode="decimal" value="${r0(p.g)}"><button data-ps="${f.unitG >= 50 ? 10 : 5}">${ic('plus')}</button></div></div>
    <div class="row wrap" style="margin-top:8px;gap:6px">${(f.unit === 'снэк' ? [1, 2, 3, 4, 5] : [0.5, 1, 2, 3]).map((k) => `<button class="chip" data-pu="${k}">${fmtNum(k)} ${esc(f.unit === 'снэк' ? plural(k, 'снэк', 'снэка', 'снэков') : f.unit)}</button>`).join('')}<button class="chip" data-pu="g100">100 г</button></div>
    <div class="card" style="margin-top:12px" id="pOut"></div>`;
}
function portionOut() {
  const out = $('#pOut'); if (!out) return;
  const n = portion.meal ? mealNutr(portion.meal, portion.servings, portion.opts) : nutr(portion.food.id, portion.g);
  out.innerHTML = `<div class="row between"><b style="font:800 24px var(--fontD)" class="num">${r0(n.kcal)} <span class="muted" style="font-size:14px">ккал</span></b><span class="num">${SHOW_MONEY && n.cost != null && (n.costKnown ?? true) ? money(n.cost) : ''}</span></div><div style="margin-top:4px">${macroLine(n)}</div>`;
}
function mountPortion(sheet) {
  portionOut();
  const inp = $('#pVal', sheet);
  if (!inp) return;
  const setV = (v) => {
    if (portion.meal) { portion.servings = Math.max(0.25, Math.round(v * 4) / 4); inp.value = fmtNum(portion.servings); }
    else { portion.g = Math.max(1, Math.round(v)); inp.value = portion.g; }
    portionOut();
  };
  inp.addEventListener('input', () => {
    const v = parseFloat(inp.value.replace(',', '.'));
    if (!v) return;
    if (portion.meal) portion.servings = v; else portion.g = v;
    portionOut();
  });
  sheet.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-ps]');
    if (b) setV((portion.meal ? portion.servings : portion.g) + parseFloat(b.dataset.ps));
    const u = ev.target.closest('[data-pu]');
    if (u) setV(u.dataset.pu === 'g100' ? 100 : portion.food.unitG * parseFloat(u.dataset.pu));
  });
}

// ---------- добавление ----------
let addTab = 'meals';
on('addFood', (el) => {
  openSheet(`${sheetHead('Добавить')}
    <div class="row" style="gap:8px"><input class="input" id="addQ" placeholder="Поиск" autocomplete="off"></div>
    <div class="seg" style="margin-top:10px" id="addTabs">${[['meals', 'Блюда'], ['foods', 'Продукты'], ['custom', 'Своё']].map(([k, l]) => `<button data-t="${k}" class="${addTab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="results" id="addRes"></div>`, {
    mount(sheet) {
      const q = $('#addQ', sheet);
      const draw = () => drawAddResults(q.value);
      q.addEventListener('input', draw);
      $('#addTabs', sheet).addEventListener('click', (ev) => { const b = ev.target.closest('[data-t]'); if (!b) return; addTab = b.dataset.t; $$('#addTabs button').forEach((x) => x.classList.toggle('on', x === b)); draw(); });
      draw();
    },
  });
});
function normQ(s) { return (s || '').toLowerCase().replace(/ё/g, 'е').trim(); }
function drawAddResults(q) {
  const box = $('#addRes'); if (!box) return;
  const nq = normQ(q);
  if (addTab === 'custom') {
    box.innerHTML = `<div class="stack" style="margin-top:10px">
      <label class="field"><span>Название</span><input class="input" id="cName" value="${esc(q)}"></label>
      <div class="grid2">${[['kcal', 'Ккал'], ['p', 'Белок, г'], ['f', 'Жиры, г'], ['c', 'Углеводы, г']].map(([k, l]) => `<label class="field"><span>${l}</span><input class="input" inputmode="decimal" id="c_${k}"></label>`).join('')}</div>
      ${SHOW_MONEY ? `<label class="field"><span>Стоимость, ${curSign()}</span><input class="input" inputmode="decimal" id="c_cost"></label>` : ''}
      <button class="btn food block" data-a="addCustom">${ic('plus')}Записать</button></div>`;
    return;
  }
  const items = addTab === 'meals'
    ? live('meals').filter((m) => !nq || normQ(m.name).includes(nq)).sort((a, b) => blocked(a) - blocked(b) || a.name.localeCompare(b.name, 'ru')).map((m) => ({ id: m.id, name: m.name, sub: `${r0(mealNutr(m).kcal)} ккал · Б ${r0(mealNutr(m).p)} на порцию`, t: 'meal', pic: mealThumb(m) }))
    : allFoods().filter((f) => !nq || normQ(f.name).includes(nq) || (f.aliases || []).some((a) => normQ(a).startsWith(nq))).sort((a, b) => badRank(a.id) - badRank(b.id)).map((f) => ({ id: f.id, name: f.name, sub: `${f.kcal} ккал · Б ${f.p} на 100 г`, t: 'food', badge: badge(f.id) }));
  box.innerHTML = items.length ? `<div class="list" style="margin-top:10px">${items.slice(0, 60).map((x) => `<button class="li" data-a="addPick" data-t="${x.t}" data-id="${x.id}">${x.pic || ''}<div class="li__main"><div class="li__t">${esc(x.name)} ${x.badge || ''}</div><div class="li__s">${esc(x.sub)}</div></div>${ic('plus')}</button>`).join('')}</div>`
    : `<div class="empty small">Ничего не нашлось</div>`;
}
on('addPick', (el) => {
  const isMeal = el.dataset.t === 'meal';
  const m = isMeal ? get('meals', el.dataset.id) : null, f = isMeal ? null : food(el.dataset.id);
  openSheet(`${sheetHead(isMeal ? m.name : f.name)}
    ${portionEditor(isMeal ? { meal: m, servings: 1, opts: local.get('mealOpts', {})[m.id] || [] } : { food: f, g: f.unitG })}
    <div class="foot"><button class="btn food" data-a="addConfirm">${ic('check')}Добавить</button></div>`, { mount: mountPortion });
});
on('addConfirm', () => {
  const e = portion.meal ? entryFromMeal(portion.meal, portion.servings, {}, portion.opts) : entryFromFood(portion.food.id, portion.g);
  logEntry(diaryDate, { ...e, src: 'manual' });
  closeSheet(); render(); toast('Добавлено');
});
on('addCustom', () => {
  const v = (k) => parseFloat(($('#c_' + k).value || '').replace(',', '.')) || 0;
  const name = $('#cName').value.trim();
  if (!name || !v('kcal')) { toast('Нужны название и калории'); return; }
  logEntry(diaryDate, { name, kcal: v('kcal'), p: v('p'), f: v('f'), c: v('c'), cost: SHOW_MONEY ? (v('cost') || null) : null, cur: cur(), src: 'manual' });
  closeSheet(); render(); toast('Добавлено');
});

// ================= АССИСТЕНТ =================
const SUGGEST = ['Что мне ещё съесть сегодня?', 'Сколько осталось?', 'План на завтра', ...(SHOW_MONEY ? ['Дешёвый белок'] : []), 'Что приготовить из того, что есть?'];
function chatView() {
  const msgs = live('chat').sort((a, b) => a.t - b.t).slice(-60);
  return `<div class="page">
    <div class="row between" style="margin-bottom:10px">
      <span class="pill ${aiEnabled() ? 'acc' : ''}" style="${aiEnabled() ? 'background:rgba(255,159,67,.14);color:var(--food)' : ''}">${ic(aiEnabled() ? 'spark' : 'bolt')}${aiEnabled() ? 'ИИ + локальный движок' : 'Локальный движок'}</span>
      ${msgs.length ? `<button class="btn sm ghost" data-a="chatClear">${ic('trash')}Очистить</button>` : ''}
    </div>
    <div class="chat" id="chat">
      ${msgs.length ? msgs.map(msgView).join('') : `<div class="empty" style="padding-top:40px">${ic('chat')}<div>Напиши, что съел, или спроси совета</div></div>`}
    </div>
    <div class="suggests" style="margin-top:12px">${SUGGEST.map((s) => `<button class="chip" data-a="chatSuggest">${esc(s)}</button>`).join('')}</div>
    <div class="composer">
      <button class="iconbtn" data-a="chatPhoto" aria-label="Фото еды">${ic('camera')}</button>
      <textarea id="chatIn" rows="1" placeholder="Сегодня съел четыре яйца и творог…"></textarea>
      <button class="iconbtn" data-a="chatMic" id="micBtn" aria-label="Голос">${ic('mic')}</button>
      <button class="sendbtn" data-a="chatSend" aria-label="Отправить">${ic('send')}</button>
    </div>
  </div>`;
}

function msgView(m) {
  if (m.role === 'me') return `<div class="msg me">${m.image ? `<img src="${m.image}" alt="">` : ''}<div class="msg__text">${esc(m.text || '')}</div></div>`;
  if (m.typing) return `<div class="msg bot typing"><span></span><span></span><span></span></div>`;
  return `<div class="msg bot" data-mid="${m.id}"><div class="msg__text">${md(m.text || '')}</div>
    ${m.items?.length ? `<div class="msg__items">${m.items.map((it, i) => `<div class="msg__item">
        <span class="check ${it.off ? '' : 'on'}" data-a="chatItemToggle" data-mid="${m.id}" data-i="${i}" role="checkbox">${ic('check')}</span>
        <div class="grow"><div>${esc(it.name)} ${it.est ? '<span class="pill est">≈</span>' : ''}</div><div class="macros">${r0(it.kcal)} ккал · Б ${r0(it.p)} · Ж ${r0(it.f)} · У ${r0(it.c)}</div></div>
        <input class="input num" inputmode="decimal" value="${it.mealId ? fmtNum(it.g) : r0(it.g)}" data-chatg="${i}" data-mid="${m.id}" ${m.logged ? 'disabled' : ''}><span class="dim small">${it.mealId ? 'порц.' : 'г'}</span></div>`).join('')}
      <div class="msg__item" style="justify-content:space-between"><b class="num" data-tot="${m.id}">${totLine(m)}</b>
        ${m.logged ? `<span class="pill up">${ic('check')}${m.planDate ? 'в плане' : 'в дневнике'}</span>` : `<button class="btn sm food" data-a="chatLog" data-mid="${m.id}">${ic('plus')}${m.planDate ? 'В план на завтра' : 'В дневник'}</button>`}</div></div>` : ''}
    ${m.suggest?.length ? `<div class="msg__items">${m.suggest.map((c, i) => `<div class="msg__item"><div class="grow"><div>${esc(c.name)} <span class="dim small">${esc(c.label)}</span></div><div class="macros">${r0(c.kcal)} ккал · Б ${r0(c.p)}${SHOW_MONEY && c.cost != null ? ' · ' + money(c.cost) : ''}</div></div>
        ${m.planDate && c.kind !== 'meal' ? '' : `<button class="btn sm" data-a="chatSugLog" data-mid="${m.id}" data-i="${i}">${m.planDate ? 'В план' : 'Съел'}</button>`}</div>`).join('')}</div>` : ''}
    ${m.dishes?.length ? `<div class="dishes">${m.dishes.map((d, i) => `<div class="aidish">
      <div class="aidish__h"><b>${esc(d.name)}</b><span class="num">${r0(d.kcal)} ккал</span></div>
      <div class="macros">${macroLine(d)}${SHOW_MONEY && d.cost != null ? ' · ' + money(d.cost) : ''}</div>
      ${d.why ? `<div class="aidish__why">${esc(d.why)}</div>` : ''}
      <div class="aidish__ing">${d.ingredients.map((x) => `${esc(food(x.foodId)?.name || x.foodId)} ${r0(x.g)} г`).join(' · ')}</div>
      ${d.steps ? `<div class="aidish__st">${esc(d.steps)}</div>` : ''}
      <div class="row wrap" style="gap:6px;margin-top:10px">${d.saved ? `<span class="pill up">${ic('check')}в блюдах</span>` : `<button class="btn sm" data-a="dishSave" data-mid="${m.id}" data-i="${i}">${ic('book')}В блюда</button>`}
        <button class="btn sm" data-a="dishPlan" data-mid="${m.id}" data-i="${i}">${ic('cal')}${m.planDate ? 'В план на завтра' : 'В план'}</button>
        <button class="btn sm food" data-a="dishLog" data-mid="${m.id}" data-i="${i}">${ic('check')}Съел</button></div>
    </div>`).join('')}</div>` : ''}
    ${m.estimate ? '<div class="small" style="margin-top:8px;color:var(--warn)">≈ Значения по фото или оценке ИИ — приблизительные</div>' : ''}
    <div class="msg__src"><span class="pill">${m.source === 'ai' ? ic('spark') + 'ИИ' : ic('bolt') + 'офлайн'}</span>${m.note ? `<span class="pill warn">${esc(m.note)}</span>` : ''}</div>
  </div>`;
}
const totLine = (m) => { const t = sum((m.items || []).filter((x) => !x.off)); return `${r0(t.kcal)} ккал · Б ${r0(t.p)} · Ж ${r0(t.f)} · У ${r0(t.c)}`; };

function packSuggest(res) {
  const list = [];
  for (const c of res.suggest || []) list.push({ key: c.key, kind: c.kind, id: c.id, scale: c.scale, name: c.name, label: c.n.label, kcal: c.n.kcal, p: c.n.p, f: c.n.f, c: c.n.c, cost: c.n.cost });
  for (const cb of res.combos || []) for (const c of cb.parts) if (!list.some((x) => x.key === c.key)) list.push({ key: c.key, kind: c.kind, id: c.id, scale: c.scale, name: c.name, label: c.n.label, kcal: c.n.kcal, p: c.n.p, f: c.n.f, c: c.n.c, cost: c.n.cost });
  return list.slice(0, 6);
}

async function sendChat({ text = '', image = null, audio = null, thumb = null }) {
  if (!text && !image && !audio) return;
  put('chat', { id: uid(), role: 'me', text: text || (audio ? '🎙 Голосовое сообщение' : ''), image: thumb, t: Date.now() }, 'chat');
  const typing = put('chat', { id: uid(), role: 'bot', typing: true, t: Date.now() + 1 }, 'chat');
  render(); scrollChat();
  let res;
  try { res = await ask({ text, image, audio }); } catch (e) { res = { text: 'Что-то пошло не так. Попробуй ещё раз.', source: 'local' }; }
  del('chat', typing.id, 'chat');
  put('chat', {
    id: uid(), role: 'bot', t: Date.now(), text: res.text, source: res.source, note: res.note, estimate: res.estimate,
    planDate: res.planDate || null, dishes: res.dishes || [],
    items: (res.items || []).map((it) => ({ mealId: it.mealId, foodId: it.foodId, name: it.name, g: it.g, kcal: it.kcal, p: it.p, f: it.f, c: it.c, cost: it.cost, est: it.est, per: it.g ? { kcal: it.kcal / it.g, p: it.p / it.g, f: it.f / it.g, c: it.c / it.g, cost: it.cost == null ? null : it.cost / it.g } : null })),
    suggest: packSuggest(res),
  }, 'chat');
  render(); scrollChat();
}
function scrollChat() { requestAnimationFrame(() => { const c = $('#chat'); if (c) c.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }); }

on('chatSend', () => { const inp = $('#chatIn'); const text = inp.value.trim(); inp.value = ''; sendChat({ text }); });
on('chatSuggest', (el) => sendChat({ text: el.textContent }));
on('chatClear', () => { for (const m of live('chat')) del('chat', m.id, 'chat'); render(); });
on('chatPhoto', async () => {
  if (!aiEnabled()) { toast('Распознавание фото работает с ключом Gemini (Настройки → ИИ)'); return; }
  const file = await pickFile('image/*', true); if (!file) return;
  const blob = await compressImage(file, 1024, 0.8);
  const thumbBlob = await compressImage(file, 360, 0.7);
  const thumb = 'data:image/jpeg;base64,' + await blobToBase64(thumbBlob);
  const text = $('#chatIn').value.trim(); $('#chatIn').value = '';
  sendChat({ text, image: { mime: 'image/jpeg', data: await blobToBase64(blob) }, thumb });
});
// голос: системное распознавание речи, иначе запись и расшифровка через Gemini
let recog = null, mediaRec = null;
on('chatMic', async (el) => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (recog) { recog.stop(); return; }
  if (mediaRec) { mediaRec.stop(); return; }
  if (SR) {
    recog = new SR(); recog.lang = 'ru-RU'; recog.interimResults = true; recog.continuous = false;
    const inp = $('#chatIn'); const base = inp.value;
    el.classList.add('rec-on');
    recog.onresult = (e) => { inp.value = (base + ' ' + [...e.results].map((r) => r[0].transcript).join(' ')).trim(); };
    recog.onend = () => { el.classList.remove('rec-on'); recog = null; if (inp.value.trim()) $('[data-a="chatSend"]').click(); };
    recog.onerror = () => { el.classList.remove('rec-on'); recog = null; };
    recog.start();
    return;
  }
  if (!aiEnabled() || !navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { toast('Голосовой ввод недоступен на этом устройстве'); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = [];
    mediaRec = new MediaRecorder(stream);
    mediaRec.ondataavailable = (e) => chunks.push(e.data);
    mediaRec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop()); el.classList.remove('rec-on');
      const blob = new Blob(chunks, { type: mediaRec.mimeType || 'audio/mp4' }); mediaRec = null;
      sendChat({ audio: { mime: (blob.type || 'audio/mp4').split(';')[0], data: await blobToBase64(blob) } });
    };
    mediaRec.start(); el.classList.add('rec-on');
  } catch { toast('Нет доступа к микрофону'); mediaRec = null; }
});
on('chatItemToggle', (el) => {
  const m = get('chat', el.dataset.mid); if (!m || m.logged) return;
  const it = m.items[+el.dataset.i]; it.off = !it.off;
  put('chat', m, 'chat'); el.classList.toggle('on', !it.off);
  const t = $(`[data-tot="${m.id}"]`); if (t) t.textContent = totLine(m);
});
export function onChatGrams(inp) {
  const m = get('chat', inp.dataset.mid); if (!m) return;
  const it = m.items[+inp.dataset.chatg];
  const g = parseFloat(inp.value.replace(',', '.')); if (!g) return;
  if (it.mealId && get('meals', it.mealId)) { const n = mealNutr(get('meals', it.mealId), g); Object.assign(it, { g, kcal: n.kcal, p: n.p, f: n.f, c: n.c, cost: n.costKnown ? n.cost : null }); }
  else if (it.foodId && food(it.foodId)) Object.assign(it, nutr(it.foodId, g), { g });
  else if (it.per) Object.assign(it, { g, kcal: it.per.kcal * g, p: it.per.p * g, f: it.per.f * g, c: it.per.c * g, cost: it.per.cost == null ? null : it.per.cost * g });
  put('chat', m, 'chat');
  const row = inp.closest('.msg__item'); row.querySelector('.macros').textContent = `${r0(it.kcal)} ккал · Б ${r0(it.p)} · Ж ${r0(it.f)} · У ${r0(it.c)}`;
  const t = $(`[data-tot="${m.id}"]`); if (t) t.textContent = totLine(m);
}
on('chatLog', (el) => {
  const m = get('chat', el.dataset.mid); if (!m) return;
  if (m.planDate) {
    let n = 0;
    for (const it of m.items.filter((x) => !x.off && x.mealId && get('meals', x.mealId))) {
      put('plan', { id: city() + ':' + m.planDate + ':' + uid(), city: city(), date: m.planDate, mealId: it.mealId, servings: it.g || 1, t: Date.now() + n++ }, 'plan');
    }
    m.logged = true; put('chat', m, 'chat'); render(); toast(n ? 'Добавлено в план на завтра' : 'В план попадают только блюда'); return;
  }
  for (const it of m.items.filter((x) => !x.off)) {
    if (it.mealId && get('meals', it.mealId)) logEntry(today(), entryFromMeal(get('meals', it.mealId), it.g || 1, { src: m.source === 'ai' ? 'ai' : 'chat' }));
    else if (it.foodId && food(it.foodId)) logEntry(today(), entryFromFood(it.foodId, it.g, { src: m.source === 'ai' ? 'ai' : 'chat', est: !!it.est }));
    else logEntry(today(), { name: it.name, g: it.g, kcal: it.kcal, p: it.p, f: it.f, c: it.c, cost: it.cost, cur: cur(), est: true, src: 'ai' });
  }
  m.logged = true; put('chat', m, 'chat'); render(); toast('Записано в дневник');
});
// предложенные ИИ блюда: сохранить как своё блюдо (в «Попробовать»), в план или сразу в дневник
function dishToMeal(m, i) {
  const d = m.dishes[i];
  if (d.mealId && get('meals', d.mealId)) return get('meals', d.mealId);
  const meal = put('meals', { id: 'ai_' + uid(), name: d.name, status: 'suggested', yield: 1, ingredients: d.ingredients.map((x) => ({ ...x })), steps: d.steps ? [{ d: d.steps }] : [], src: 'ai' }, 'meals');
  d.mealId = meal.id; d.saved = true; put('chat', m, 'chat');
  return meal;
}
on('dishSave', (el) => { const m = get('chat', el.dataset.mid); if (!m) return; dishToMeal(m, +el.dataset.i); render(); toast('Сохранено в «Блюда» → «Попробовать»'); });
on('dishPlan', (el) => {
  const m = get('chat', el.dataset.mid); if (!m) return;
  const meal = dishToMeal(m, +el.dataset.i);
  const date = m.planDate || today();
  put('plan', { id: city() + ':' + date + ':' + uid(), city: city(), date, mealId: meal.id, servings: 1, t: Date.now() }, 'plan');
  render(); toast(date === today() ? 'Добавлено в план на сегодня' : 'Добавлено в план на завтра');
});
on('dishLog', (el) => {
  const m = get('chat', el.dataset.mid); const d = m?.dishes?.[+el.dataset.i]; if (!d) return;
  const rec = logEntry(today(), { name: d.name, g: d.ingredients.reduce((t, x) => t + x.g, 0), kcal: d.kcal, p: d.p, f: d.f, c: d.c, cost: d.cost, cur: cur(), src: 'ai' });
  toast('Записано в дневник', () => { del('diary', rec.id); render(); });
});
on('chatSugLog', (el) => {
  const m = get('chat', el.dataset.mid); const c = m?.suggest?.[+el.dataset.i]; if (!c) return;
  learn(c.key, 'accept');
  if (m.planDate) {
    if (c.kind !== 'meal' || !get('meals', c.id)) return;
    put('plan', { id: city() + ':' + m.planDate + ':' + uid(), city: city(), date: m.planDate, mealId: c.id, servings: c.scale || 1, t: Date.now() }, 'plan');
    el.outerHTML = `<span class="pill up">${ic('check')}</span>`; toast('Добавлено в план на завтра'); return;
  }
  if (c.kind === 'meal' && get('meals', c.id)) logEntry(today(), entryFromMeal(get('meals', c.id), c.scale, { src: 'chat' }));
  else if (food(c.id)) logEntry(today(), entryFromFood(c.id, food(c.id).unitG * c.scale, { src: 'chat' }));
  el.outerHTML = `<span class="pill up">${ic('check')}</span>`;
  toast('Записано');
});

// ================= БЛЮДА =================
let mealsQ = '';
const photoUrls = new Map();
export async function hydratePhotos(root = document) {
  for (const img of $$('img[data-photo]', root)) {
    const id = img.dataset.photo;
    if (photoUrls.has(id)) { img.src = photoUrls.get(id); img.hidden = false; img.parentElement.querySelector('.mono')?.remove(); continue; }
    let blob = await photos.get(id);
    if (!blob) blob = await fetchPhoto(id);
    if (!blob) continue;
    const url = URL.createObjectURL(blob);
    photoUrls.set(id, url); img.src = url; img.hidden = false;
    img.parentElement.querySelector('.mono')?.remove();
  }
}
// Иконка блюда: своё фото (если загружено) или 3D-иконка, иначе первая буква
const iconOf = (m) => (m && !m.photo ? DISH_ICON[m.id] || null : null);
export function mealPic(m) {
  if (!m) return '';
  if (m.photo) return `<img class="ph" data-photo="${m.photo}" alt="" hidden><span class="mono">${esc(m.name[0] || '?')}</span>`;
  const i = iconOf(m);
  if (i) return `<img class="ic3d" src="img/dish/${i}.webp" alt="" decoding="async">`;
  return `<span class="mono">${esc(m.name[0] || '?')}</span>`;
}
const tileStyle = (m) => (m && !m.photo && !iconOf(m) ? monoCover(m.name) : '');
export const mealThumb = (m, cls = '') => `<span class="thumb ${cls}" style="${tileStyle(m)}">${mealPic(m)}</span>`;
const mealOf = (e) => (e?.ref?.type === 'meal' ? get('meals', e.ref.id) : null);
const blocked = (m) => isExcluded({ kind: 'meal', meal: m, ingredients: countedIngs(m), name: m.name });

// «Мужское здоровье»: продукты с готовыми порциями — одно нажатие записывает в дневник
const MEN = [
  { id: 'beet', ic: 'beet', units: [['½ шт', 75], ['1 шт', 150], ['100 г', 100]] },
  { id: 'garlic', ic: 'garlic', units: [['1 зубчик', 5], ['2 зубчика', 10], ['3 зубчика', 15]] },
  { id: 'banana', ic: 'banana', units: [['1 шт', 120], ['2 шт', 240]] },
  { id: 'egg', ic: 'egg', units: [['2 шт', 110], ['3 шт', 165], ['4 шт', 220]] },
  { id: 'pomegranate', ic: 'pomegranate', units: [['½ граната', 75], ['1 гранат', 150], ['стакан зёрен', 170]] },
];
function menView() {
  return `<div class="sec" style="margin-top:18px"><h2>Мужское здоровье</h2></div>
    <div class="men">${MEN.filter((x) => food(x.id)).map((x) => { const f = food(x.id); const n0 = nutr(x.id, x.units[0][1]); return `<div class="menc">
      <img src="img/dish/${x.ic}.webp" alt="">
      <div class="menc__t">${esc(f.name.replace(' (зёрна)', ''))}</div>
      <div class="menc__k">100 г: ${f.kcal} ккал · Б ${fmt(f.p)} · Ж ${fmt(f.f)} · У ${fmt(f.c)}</div>
      <div class="menc__u">${x.units.map(([l, g]) => `<button class="chip" data-a="menLog" data-id="${x.id}" data-g="${g}" data-l="${esc(l)}">${esc(l)}<span>${r0(nutr(x.id, g).kcal)}</span></button>`).join('')}</div>
    </div>`; }).join('')}</div>`;
}
on('menLog', (el) => {
  const rec = logEntry(today(), { ...entryFromFood(el.dataset.id, +el.dataset.g, { src: 'men' }), label: el.dataset.l });
  render(); toast(`${food(el.dataset.id).name.replace(' (зёрна)', '')}, ${el.dataset.l} — в дневнике`, () => { del('diary', rec.id); render(); });
});

function mealsView() {
  const q = normQ(mealsQ);
  const all = live('meals').filter((m) => !q || normQ(m.name).includes(q) || (m.ingredients || []).some((i) => normQ(i.name || food(i.foodId)?.name).includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const mine = all.filter((m) => !blocked(m) && !m.out && m.status !== 'suggested');
  const outList = all.filter((m) => !blocked(m) && m.out);
  const tryList = all.filter((m) => !blocked(m) && !m.out && m.status === 'suggested');
  const off = all.filter(blocked);
  const sec = (title, list, cls = '') => list.length ? `<div class="sec"><h2>${title}</h2><span class="muted num">${list.length}</span></div><div class="meals ${cls}">${list.map(mealCard).join('')}</div>` : '';
  return `<div class="page">
    <div class="row" style="gap:8px;margin-bottom:4px">
      <input class="input grow" id="mealsQ" placeholder="Найти блюдо или продукт" value="${esc(mealsQ)}" autocomplete="off">
      <button class="btn food" data-a="editMeal" aria-label="Новое блюдо">${ic('plus')}</button>
    </div>
    ${q ? '' : menView()}
    ${sec('Мои блюда', mine)}${sec('Кафе и фастфуд', outList)}${sec('Попробовать', tryList)}${sec(`Не для ${city() === 'rome' ? 'Рима' : 'Караганды'}`, off, 'dimmed')}
    ${all.length ? '' : '<div class="empty">Ничего не нашлось</div>'}
  </div>`;
}
export function onMealsQ(inp) { mealsQ = inp.value; const pos = inp.selectionStart; render(); const n = $('#mealsQ'); n.focus(); n.setSelectionRange(pos, pos); }
function mealCard(m) {
  const n = mealNutr(m);
  return `<button class="meal" data-a="openMeal" data-id="${m.id}">
    <div class="meal__img ${m.photo ? 'photo' : ''}" style="${tileStyle(m)}">${mealPic(m)}</div>
    <div class="meal__b"><div class="meal__t">${esc(m.name)}</div><div class="meal__k">${r0(n.kcal)} ккал · Б ${r0(n.p)}${SHOW_MONEY && n.costKnown && n.cost ? ' · ' + money(n.cost) : ''}</div></div>
  </button>`;
}

// ---------- карточка блюда: только КБЖУ и «Съел» ----------
let rcp = null; // { m, eat (порций), opts: [foodId] }
on('openMeal', (el) => {
  const m = get('meals', el.dataset.id); if (!m) return;
  const y = mealYield(m);
  rcp = { m, eat: 1, opts: local.get('mealOpts', {})[m.id] || [] };
  const optIngs = (m.ingredients || []).filter((i) => (i.opt || i.rm) && i.foodId);
  const adjIngs = (m.ingredients || []).filter((i) => i.adj && i.q && i.foodId);
  const tok = (i) => (i.opt ? i.foodId : '-' + i.foodId);
  const isOn = (i) => (i.opt ? rcp.opts.includes(i.foodId) : !rcp.opts.includes('-' + i.foodId));
  const optK = (i) => (i.kbju ? i.kbju : nutr(i.foodId, i.g / y));
  openSheet(`<div class="dish">
      <span class="dish__ic" style="${tileStyle(m)}">${mealPic(m)}</span>
      <div class="dish__t"><h2>${esc(m.name)}</h2>${m.portion ? `<div class="muted small">${esc(m.portion)}</div>` : ''}${y > 1 ? `<div class="muted small">рецепт на ${y} ${plural(y, 'порцию', 'порции', 'порций')}</div>` : ''}</div>
      <button class="iconbtn" data-a="closeSheet" aria-label="Закрыть">${ic('x')}</button>
    </div>
    <div class="rcp__nut" id="rNut"></div>
    ${adjIngs.map((i) => `<div class="adj"><span>${esc(i.name || food(i.foodId)?.name)}</span>
      <div class="stepper sm"><button data-radj="${i.foodId}" data-d="-1" aria-label="Меньше">${ic('minus')}</button><b data-adjv="${i.foodId}">${adjCount(i, rcp.opts)} ${esc(i.u || 'шт')}</b><button data-radj="${i.foodId}" data-d="1" aria-label="Больше">${ic('plus')}</button></div></div>`).join('')}
    ${optIngs.length ? `<div class="rcp__opts">${optIngs.map((i) => `<button class="opt ${isOn(i) ? 'on' : ''}" data-ropt="${tok(i)}"><span class="check">${ic('check')}</span>${i.opt ? '+ ' : ''}${esc(i.name || food(i.foodId)?.name)} <span class="dim">${i.opt ? '+' : ''}${r0(optK(i).kcal)} ккал · Б ${fmt(optK(i).p)}</span></button>`).join('')}</div>` : ''}
    ${kindOf(m) === 'try' ? `<button class="btn" style="width:100%;margin-top:12px" data-a="mealKind" data-id="${m.id}" data-k="mine">${ic('plus')}В мои блюда</button>` : ''}
    <div class="dish__foot">
      <button class="btn" data-a="editMeal" data-id="${m.id}" aria-label="Изменить">${ic('edit')}</button>
      <button class="btn" data-a="mealToPlan" data-id="${m.id}" aria-label="В план">${ic('cal')}</button>
      <div class="stepper"><button data-reat="-0.5" aria-label="Меньше">${ic('minus')}</button><b id="rEat"></b><button data-reat="0.5" aria-label="Больше">${ic('plus')}</button></div>
      <button class="btn food grow" data-a="mealLog" data-id="${m.id}">${ic('check')}Съел</button>
    </div>`, {
    mount(sheet) {
      drawRcp();
      hydratePhotos(sheet);
      sheet.addEventListener('click', (ev) => {
        const e = ev.target.closest('[data-reat]'); if (e) { rcp.eat = Math.max(0.5, rcp.eat + +e.dataset.reat); drawRcp(); return; }
        const a = ev.target.closest('[data-radj]'); if (a) {
          const i = adjIngs.find((x) => x.foodId === a.dataset.radj);
          const n = Math.min(12, Math.max(1, adjCount(i, rcp.opts) + +a.dataset.d));
          rcp.opts = rcp.opts.filter((x) => !String(x).startsWith(i.foodId + '=')).concat(n === i.q ? [] : [i.foodId + '=' + n]);
          $(`[data-adjv="${i.foodId}"]`, sheet).textContent = `${n} ${i.u || 'шт'}`;
          local.set('mealOpts', { ...local.get('mealOpts', {}), [m.id]: rcp.opts }); drawRcp(); return;
        }
        const o = ev.target.closest('[data-ropt]'); if (o) {
          const id = o.dataset.ropt;
          rcp.opts = rcp.opts.includes(id) ? rcp.opts.filter((x) => x !== id) : [...rcp.opts, id];
          o.classList.toggle('on'); local.set('mealOpts', { ...local.get('mealOpts', {}), [m.id]: rcp.opts }); drawRcp();
        }
      });
    },
  });
});
function drawRcp() {
  const n = mealNutr(rcp.m, rcp.eat, rcp.opts);
  const tile = (v, l, cls) => `<div class="nt ${cls}"><b class="num">${r0(v)}</b><span>${l}</span></div>`;
  const tile1 = (v, l, cls) => `<div class="nt ${cls}"><b class="num">${fmt(v, 1)}</b><span>${l}</span></div>`;
  $('#rNut').innerHTML = `${tile(n.kcal, 'ккал', 'k')}${tile1(n.p, 'белок', 'P')}${tile1(n.f, 'жиры', 'F')}${tile1(n.c, 'углев.', 'C')}
    <div class="rcp__per">${rcp.eat === 1 ? '1 порция' : fmtNum(rcp.eat) + ' порц.'}${SHOW_MONEY && n.costKnown && n.cost ? ` · ≈ ${money(n.cost)}` : ''}</div>`;
  $('#rEat').textContent = `${fmtNum(rcp.eat)} порц.`;
}
function plural(n, a, b, c) { n = Math.abs(Math.round(n)); const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? b : c; }
on('mealLog', (el) => {
  const m = get('meals', el.dataset.id);
  // в названии записи — выбранное количество («Омлет с сыром · 6 яиц»)
  const extra = (m.ingredients || []).filter((i) => i.adj && i.q).map((i) => { const n = adjCount(i, rcp?.opts); return `${n} ${plural(n, ...(Array.isArray(i.adj) ? i.adj : ['шт', 'шт', 'шт']))}`; }).join(', ');
  const rec = logEntry(today(), entryFromMeal(m, rcp?.eat || 1, { src: 'meal', ...(extra ? { name: `${m.name} · ${extra}` } : {}) }, rcp?.opts));
  closeSheet(); render(); toast('Записано в дневник', () => { del('diary', rec.id); render(); });
});
// перенос между разделами: меняются только status/out, всё остальное (фото, КБЖУ, состав) остаётся как было
const withKind = (m, k) => ({ ...m, out: k === 'out', status: k === 'try' ? 'suggested' : 'liked' });
on('mealKind', (el) => {
  const m = get('meals', el.dataset.id); if (!m) return;
  const before = structuredClone(m);
  put('meals', withKind(m, el.dataset.k), 'meals');
  closeSheet(); render(); toast('Перенесено в «Мои блюда»', () => { put('meals', before, 'meals'); render(); });
});
on('mealToPlan', (el) => {
  const m = get('meals', el.dataset.id);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today(), i));
  openSheet(`${sheetHead('В план')}<div class="list">${days.map((d) => `<button class="li" data-a="planAddMeal" data-date="${d}" data-meal="${m.id}">
    <div class="li__main"><div class="li__t">${d === today() ? 'Сегодня' : d === addDays(today(), 1) ? 'Завтра' : RU_DOW[dow(d)]}, ${dateShort(d)}</div>
    <div class="li__s">${planFor(d).map((p) => esc(get('meals', p.mealId)?.name || '')).filter(Boolean).join(' · ') || 'пусто'}</div></div>${ic('plus')}</button>`).join('')}</div>`);
});
on('planAddMeal', (el) => {
  const { date, meal } = el.dataset;
  learn('meal:' + meal, 'plan');
  put('plan', { id: city() + ':' + date + ':' + uid(), city: city(), date, mealId: meal, servings: 1, t: Date.now() }, 'plan');
  closeSheet(); render(); toast('Добавлено в план');
});

// ---------- редактор блюда ----------
let draft = null;
const MKIND = [['mine', 'Мои блюда'], ['out', 'Фастфуд'], ['try', 'Попробовать']];
const MCITY = [['karaganda', 'Караганда'], ['rome', 'Италия']];
function kindOf(m) { return m.out ? 'out' : m.status === 'suggested' ? 'try' : 'mine'; }
const KB = [['kcal', 'Ккал'], ['p', 'Белок'], ['f', 'Жиры'], ['c', 'Углеводы']];
on('editMeal', (el) => {
  const m = el.dataset.id ? get('meals', el.dataset.id) : null;
  draft = m ? structuredClone(m) : { id: uid(), name: '', yield: 1, ingredients: [], fav: true };
  draft._newPhoto = null;
  openSheet(`${sheetHead(m ? 'Изменить блюдо' : 'Новое блюдо')}
    <div class="row" style="gap:12px;align-items:center">
      <button class="dish__ic pick" data-a="mealPhoto" style="${tileStyle(draft)}">${m ? mealPic(draft) : ic('image')}</button>
      <label class="field grow"><span>Название</span><input class="input" id="mName" value="${esc(draft.name)}"></label>
    </div>
    <div class="sec"><h2 style="font-size:17px">Раздел</h2></div>
    <div class="seg mseg" id="mKind">${MKIND.map(([k, l]) => `<button data-mk="${k}" class="${kindOf(draft) === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="sec"><h2 style="font-size:17px">Город</h2></div>
    <div class="mcity" id="mCity">${MCITY.map(([k, l]) => `<button class="opt ${!draft.cities?.length || draft.cities.includes(k) ? 'on' : ''}" data-mc="${k}"><span class="check">${ic('check')}</span>${l}</button>`).join('')}</div>
    <div class="sec"><h2 style="font-size:17px">КБЖУ на порцию</h2><span class="muted small" id="mTot"></span></div>
    <div class="grid4">${KB.map(([k, l]) => `<label class="field"><span>${l}</span><input class="input num" inputmode="decimal" data-kb="${k}" value="${draft.kbju?.[k] ?? ''}" placeholder="авто"></label>`).join('')}</div>
    <div class="sec"><h2 style="font-size:17px">Состав</h2><label class="row small muted" style="gap:6px">порций <input class="input num" style="width:56px;min-height:34px;text-align:center" inputmode="numeric" id="mYield" value="${mealYield(draft)}"></label></div>
    <div id="mIngs"></div>
    <input class="input" id="mIngQ" placeholder="Добавить продукт…" style="margin-top:8px" autocomplete="off">
    <div id="mIngRes"></div>
    <div class="foot">${m ? `<button class="btn danger" data-a="delMeal" data-id="${m.id}">${ic('trash')}</button>` : ''}<button class="btn food" data-a="saveMeal">${ic('check')}Сохранить</button></div>`, {
    mount(sheet) {
      drawIngs(); hydratePhotos(sheet);
      $('#mKind', sheet).addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-mk]'); if (!b) return;
        draft._kind = b.dataset.mk; $$('[data-mk]', sheet).forEach((x) => x.classList.toggle('on', x === b));
      });
      $('#mCity', sheet).addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-mc]'); if (!b) return;
        b.classList.toggle('on');
        if (!$$('[data-mc].on', sheet).length) { b.classList.add('on'); toast('Хотя бы один город'); }
      });
      $('#mIngQ', sheet).addEventListener('input', (ev) => {
        const q = normQ(ev.target.value.trim());
        $('#mIngRes').innerHTML = q ? `<div class="list" style="margin-top:6px">${allFoods().filter((f) => normQ(f.name).includes(q) || (f.aliases || []).some((a) => normQ(a).startsWith(q))).slice(0, 8).map((f) => `<button class="li" data-a="mIngAdd" data-id="${f.id}"><div class="li__main"><div class="li__t">${esc(f.name)}</div></div>${ic('plus')}</button>`).join('')}</div>` : '';
      });
      $('#mIngs', sheet).addEventListener('input', (ev) => { const i = ev.target.dataset.ig; if (i == null) return; const ing = draft.ingredients[+i]; ing.g = parseFloat(ev.target.value.replace(',', '.')) || 0; delete ing.q; delete ing.u; drawTot(); });
      $('#mYield', sheet).addEventListener('input', (ev) => { draft.yield = Math.max(1, parseInt(ev.target.value, 10) || 1); drawTot(); });
    },
  });
});
function drawIngs() {
  $('#mIngs').innerHTML = draft.ingredients.filter((i) => i.foodId).map((i) => { const k = draft.ingredients.indexOf(i); return `<div class="ing"><span class="ellipsis">${esc(i.name || food(i.foodId)?.name || i.foodId)}</span><input class="input num" inputmode="decimal" data-ig="${k}" value="${r0(i.g)}"><span class="dim small">г</span><button class="iconbtn" data-a="mIngDel" data-k="${k}">${ic('x')}</button></div>`; }).join('');
  drawTot();
}
function drawTot() { const n = mealNutr({ ...draft, kbju: null }, 1); $('#mTot').textContent = `по составу: ${r0(n.kcal)} ккал · Б ${r0(n.p)} · Ж ${r0(n.f)} · У ${r0(n.c)}`; }
on('mIngAdd', (el) => { const f = food(el.dataset.id); draft.ingredients.push({ foodId: f.id, g: f.unitG }); $('#mIngQ').value = ''; $('#mIngRes').innerHTML = ''; drawIngs(); });
on('mIngDel', (el) => { draft.ingredients.splice(+el.dataset.k, 1); drawIngs(); });
// Фото из галереи может приходить с задержкой (докачка из облака, сжатие) —
// «Сохранить» ждёт его, чтобы новое блюдо не сохранилось без фото
// Кнопку фото можно нажимать сколько угодно раз — учитывается последний выбор.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const withTimeout = (p, ms) => Promise.race([p, sleep(ms).then(() => { throw new Error('timeout'); })]);
on('mealPhoto', async (el) => {
  const d = draft, my = (d._pickSeq || 0) + 1;
  d._pickSeq = my; d._picking = 'pick'; d._pickAt = Date.now();
  const mine = () => d._pickSeq === my;
  const file = await pickFile('image/*');
  if (!mine()) return;
  if (!file) { d._picking = null; return; }
  d._picking = 'file'; d._pickAt = Date.now(); el.classList.add('busy');
  let blob = null;
  try { blob = await withTimeout(compressImage(file, 600, 0.8), 20000); } catch {}
  if (!blob && /jpe?g|png|webp/i.test(file.type) && file.size < 4e6) blob = file; // не получилось ужать — берём как есть
  el.classList.remove('busy');
  if (!mine()) return;
  d._picking = null;
  if (!blob) { toast('Не удалось открыть это фото — попробуй другое'); return; }
  d._newPhoto = blob;
  if (d === draft) el.innerHTML = `<img class="ph" src="${URL.createObjectURL(blob)}" alt="">`;
});
on('saveMeal', async (btn) => {
  if (btn.disabled) return;
  // фото ещё в пути: ждём — 6 с, пока файл не пришёл, и до 25 с, пока он ужимается
  if (draft._picking) {
    const d = draft; btn.disabled = true; const label = btn.innerHTML; btn.textContent = 'Жду фото…';
    while (d._picking && Date.now() - d._pickAt < (d._picking === 'file' ? 25000 : 6000)) await sleep(150);
    btn.disabled = false; btn.innerHTML = label;
    if (d !== draft) return;
    if (d._picking) { d._picking = null; toast('Фото не пришло — выбери ещё раз или нажми «Сохранить» без него'); return; }
  }
  draft.name = $('#mName').value.trim();
  draft.yield = Math.max(1, parseInt($('#mYield').value, 10) || 1);
  const kb = {}; let any = false;
  for (const inp of $$('[data-kb]')) { const v = parseFloat(inp.value.replace(',', '.')); if (!isNaN(v)) { kb[inp.dataset.kb] = v; any = true; } }
  if (any) draft.kbju = { kcal: 0, p: 0, f: 0, c: 0, ...kb }; else delete draft.kbju;
  if (!draft.name) { toast('Назови блюдо'); return; }
  if (!any && !draft.ingredients.some((i) => i.foodId)) { toast('Добавь состав или КБЖУ'); return; }
  if (draft._newPhoto) {
    const pid = 'p' + uid();
    await photos.put(pid, draft._newPhoto);
    if (draft.photo) photos.del(draft.photo);
    draft.photo = pid;
  }
  Object.assign(draft, withKind(draft, draft._kind || kindOf(draft)));
  const cs = $$('[data-mc].on').map((b) => b.dataset.mc);
  if (cs.length && cs.length < MCITY.length) draft.cities = cs; else delete draft.cities; // оба города = без ограничения
  delete draft._newPhoto; delete draft._picking; delete draft._pickSeq; delete draft._pickAt; delete draft._kind; delete draft.slots;
  put('meals', draft, 'meals');
  closeSheet(); render(); toast('Блюдо сохранено');
});
on('delMeal', (el) => { const m = get('meals', el.dataset.id); del('meals', el.dataset.id); closeSheet(); render(); toast('Блюдо удалено', () => { put('meals', { ...m }); render(); }); });

// ================= ПЛАН =================
let weekOffset = 0;
function mondayOf(iso) { return addDays(iso, -((dow(iso) + 6) % 7)); }
function planView() {
  const start = addDays(mondayOf(today()), weekOffset * 7);
  const t = targets();
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  return `<div class="page">
    <div class="datebar"><button class="iconbtn" data-a="week" data-d="-1">${ic('left')}</button><b>${dateLong(days[0])} — ${dateLong(days[6])}</b><button class="iconbtn" data-a="week" data-d="1">${ic('right')}</button></div>
    <div class="row" style="gap:8px;margin-bottom:12px">
      <button class="btn food grow" data-a="fillWeek" data-start="${start}">${ic('spark')}Заполнить пустые</button>
      <button class="btn" data-a="planShop" data-start="${start}">${ic('cart')}Покупки</button>
    </div>
    <div class="week">${days.map((d) => { const pt = planTotals(d); const items = planFor(d); return `<div class="day ${d === today() ? 'today' : ''}">
      <div class="day__h"><b>${RU_DOW_S[dow(d)]}, ${dateShort(d)}</b><span class="muted small num">${items.length ? `${r0(pt.kcal)} / ${t.kcal} ккал · Б ${r0(pt.p)}` : ''}</span></div>
      ${items.map((p) => { const m = get('meals', p.mealId); return m ? `<button class="pmeal" data-a="planItem" data-id="${p.id}">${mealThumb(m)}
        <span class="pmeal__n ellipsis">${esc(m.name)}${p.servings !== 1 ? ` <span class="dim">×${fmtNum(p.servings)}</span>` : ''}</span><span class="pmeal__k num">${r0(mealNutr(m, p.servings).kcal)}</span></button>` : ''; }).join('')}
      <button class="pmeal add" data-a="planNew" data-date="${d}"><span class="thumb">${ic('plus')}</span><span class="pmeal__n">Добавить</span></button>
    </div>`; }).join('')}</div>
  </div>`;
}
on('week', (el) => { weekOffset += +el.dataset.d; render(); });
on('fillWeek', (el) => { for (let i = 0; i < 7; i++) { const d = addDays(el.dataset.start, i); if (d >= today()) planDay(d); } render(); toast('План заполнен'); });
on('planShop', (el) => { shopFrom = el.dataset.start; go('food', 'pantry'); });
function planPicker(date, item) {
  const m = item && get('meals', item.mealId);
  const opts = swapOptions(item || { date, mealId: null }, 5);
  const ds = `${RU_DOW_S[dow(date)]}, ${dateShort(date)}`;
  const pick = (c, scale) => `data-a="planSet" data-date="${date}" data-id="${item?.id || ''}" data-meal="${c.id}" data-scale="${scale}"`;
  openSheet(`${sheetHead(m ? m.name : 'Добавить · ' + ds)}
    ${m ? `<div class="card row" style="gap:12px">${mealThumb(m, 'lg')}<div class="grow"><div class="muted small">${ds} · ${fmtNum(item.servings)} порц.</div><div class="small" style="margin-top:2px">${r0(mealNutr(m, item.servings).kcal)} ккал · ${macroLine(mealNutr(m, item.servings))}</div>
      <div class="row wrap" style="gap:8px;margin-top:10px"><button class="btn sm" data-a="openMeal" data-id="${m.id}">${ic('book')}Открыть</button>${date <= today() ? `<button class="btn sm food" data-a="planLog" data-id="${item.id}">${ic('check')}Съел</button>` : ''}<button class="btn sm ghost" data-a="planRm" data-id="${item.id}">${ic('trash')}</button></div></div></div>` : ''}
    <div class="sec"><h2 style="font-size:17px">${m ? 'Заменить на' : 'Подходит'}</h2></div>
    ${opts.length ? opts.map((c) => `<button class="rec" style="width:100%;text-align:left" ${pick(c, c.scale)}>${mealThumb(c.meal)}
      <div class="grow"><div class="li__t">${esc(c.name)}</div><div class="li__s">${esc(c.n.label)} · ${r0(c.n.kcal)} ккал · ${macroLine(c.n)}</div>
      ${c.reasons.length ? `<div class="rec__why">${c.reasons.slice(0, 3).map((r) => `<span class="pill">${esc(r)}</span>`).join('')}</div>` : ''}</div>${ic(m ? 'swap' : 'plus')}</button>`).join('')
    : '<div class="empty small">Добавь рецепты в разделе «Блюда»</div>'}
    <div class="sec"><h2 style="font-size:17px">Все рецепты</h2></div>
    <div class="list">${live('meals').filter((x) => !blocked(x)).sort((a, b) => a.name.localeCompare(b.name, 'ru')).map((x) => `<button class="li" ${pick(x, 1)}>${mealThumb(x)}<div class="li__main"><div class="li__t">${esc(x.name)}</div><div class="li__s">${r0(mealNutr(x).kcal)} ккал · Б ${r0(mealNutr(x).p)}</div></div></button>`).join('')}</div>`);
}
on('planNew', (el) => planPicker(el.dataset.date, null));
on('planItem', (el) => { const p = get('plan', el.dataset.id); if (p) planPicker(p.date, p); });
on('planSet', (el) => {
  const { date, id, meal, scale } = el.dataset;
  const ex = id ? get('plan', id) : null;
  if (ex?.mealId && ex.mealId !== meal) learn('meal:' + ex.mealId, 'reject');
  learn('meal:' + meal, 'plan');
  put('plan', { ...(ex || {}), id: ex?.id || city() + ':' + date + ':' + uid(), city: city(), date, mealId: meal, servings: +scale || 1, t: ex?.t || Date.now() }, 'plan');
  closeSheet(); render();
});
on('planRm', (el) => { del('plan', el.dataset.id); closeSheet(); render(); });
on('planLog', (el) => {
  const p = get('plan', el.dataset.id); const m = get('meals', p.mealId);
  logEntry(p.date, entryFromMeal(m, p.servings || 1, { src: 'plan' }));
  closeSheet(); render(); toast('Записано в дневник');
});

// ================= ДОМА И ПОКУПКИ =================
let shopFrom = null;
function pantryView() {
  const pantry = live('pantry').filter(here).map((p) => ({ ...p, f: food(p.foodId) })).filter((p) => p.f).sort((a, b) => a.f.name.localeCompare(b.f.name, 'ru'));
  const shop = live('shopping').filter(here).sort((a, b) => (a.done - b.done) || a.name.localeCompare(b.name, 'ru'));
  const total = shop.filter((s) => !s.done).reduce((t, s) => t + (s.cost || 0), 0);
  return `<div class="page">
    <div class="sec" style="margin-top:4px"><h2>Дома есть</h2><button class="btn sm food" data-a="pantryAdd">${ic('plus')}Продукт</button></div>
    ${pantry.length ? `<div class="list">${pantry.map((p) => `<div class="li"><div class="li__main"><div class="li__t">${esc(p.f.name)}</div></div>
      <input class="input num" style="width:86px;text-align:center;min-height:36px" inputmode="numeric" data-pantry="${p.id}" value="${p.g ?? ''}" placeholder="есть"><span class="dim small">г</span>
      <button class="iconbtn" data-a="pantryDel" data-id="${p.id}">${ic('x')}</button></div>`).join('')}</div>`
    : `<div class="empty">${ic('box')}<div>Кладовая пуста</div></div>`}
    <div class="sec"><h2>Покупки</h2><span class="muted num">${SHOW_MONEY && total ? '≈ ' + money(total) : ''}</span></div>
    <div class="row" style="gap:8px;margin-bottom:10px">
      <button class="btn food grow" data-a="shopGen">${ic('cal')}Из плана на 7 дней</button>
      <button class="btn" data-a="shopAdd">${ic('plus')}</button>
    </div>
    ${shop.length ? `<div class="list">${shop.map((s) => `<div class="li tap" data-a="shopToggle" data-id="${s.id}" role="button">
      <span class="check ${s.done ? 'on' : ''}">${ic('check')}</span>
      <div class="li__main"><div class="li__t ${s.done ? 'done-text' : ''}">${esc(s.name)}</div><div class="li__s">${s.g ? r0(s.g) + ' г' : ''}${SHOW_MONEY && s.cost ? ' · ≈ ' + money(s.cost) : ''}</div></div>
      <button class="iconbtn" data-a="shopDel" data-id="${s.id}">${ic('x')}</button></div>`).join('')}</div>
      <div class="row" style="gap:8px;margin-top:10px">${shop.some((s) => s.done) ? `<button class="btn grow" data-a="shopToPantry">${ic('box')}Купленное → домой</button>` : ''}<button class="btn ghost" data-a="shopClear">${ic('trash')}Очистить</button></div>`
    : `<div class="empty small">Список пуст</div>`}
  </div>`;
}
function foodPicker(title, onPick) {
  openSheet(`${sheetHead(title)}<input class="input" id="fpQ" placeholder="Поиск" autocomplete="off"><div class="results" id="fpRes"></div>`, {
    mount(sheet) {
      const draw = () => {
        const q = normQ($('#fpQ').value);
        $('#fpRes').innerHTML = `<div class="list" style="margin-top:8px">${allFoods().filter((f) => !q || normQ(f.name).includes(q) || (f.aliases || []).some((a) => normQ(a).startsWith(q))).slice(0, 60).map((f) => `<button class="li" data-fp="${f.id}"><div class="li__main"><div class="li__t">${esc(f.name)}</div></div>${ic('plus')}</button>`).join('')}</div>`;
      };
      $('#fpQ', sheet).addEventListener('input', draw);
      sheet.addEventListener('click', (ev) => { const b = ev.target.closest('[data-fp]'); if (b) { onPick(b.dataset.fp); } });
      draw();
    },
  });
}
on('pantryAdd', () => foodPicker('Что есть дома', (id) => {
  if (!live('pantry').filter(here).some((p) => p.foodId === id)) put('pantry', { id: 'pn_' + city() + '_' + id, city: city(), foodId: id, g: null }, 'pantry');
  toast(food(id).name + ' — дома'); render();
}));
on('pantryDel', (el) => { del('pantry', el.dataset.id); render(); });
export function onPantryInput(inp) {
  const p = get('pantry', inp.dataset.pantry); if (!p) return;
  const v = parseFloat(inp.value.replace(',', '.'));
  put('pantry', { ...p, g: isNaN(v) ? null : v }, 'pantry');
}
on('shopGen', () => {
  const from = shopFrom && shopFrom >= today() ? shopFrom : today();
  const list = shoppingFromPlan(from, 7);
  if (!list.length) { toast(live('plan').length ? 'Всё нужное уже есть дома' : 'Сначала заполни план'); return; }
  for (const s of live('shopping').filter(here)) if (s.auto && !s.done) del('shopping', s.id);
  for (const it of list) put('shopping', { id: uid(), city: city(), foodId: it.foodId, name: it.name, g: it.g, cost: it.cost, done: false, auto: true }, 'shopping');
  render(); toast(`В списке ${list.length} позиций`);
});
on('shopAdd', () => foodPicker('Добавить в покупки', (id) => {
  const f = food(id);
  put('shopping', { id: uid(), city: city(), foodId: id, name: f.name, g: f.unitG, cost: priceOf(f) == null ? null : priceOf(f) * f.unitG / 1000, done: false }, 'shopping');
  closeSheet(); render();
}));
on('shopToggle', (el, ev) => { if (ev.target.closest('[data-a="shopDel"]')) return; const s = get('shopping', el.dataset.id); put('shopping', { ...s, done: !s.done }, 'shopping'); render(); });
on('shopDel', (el) => { del('shopping', el.dataset.id); render(); });
on('shopClear', () => { for (const s of live('shopping').filter(here)) del('shopping', s.id); render(); });
on('shopToPantry', () => {
  for (const s of live('shopping').filter((x) => x.done && here(x))) {
    if (s.foodId) {
      const ex = live('pantry').filter(here).find((p) => p.foodId === s.foodId);
      put('pantry', { id: ex?.id || 'pn_' + city() + '_' + s.foodId, city: city(), foodId: s.foodId, g: ex?.g != null && s.g ? ex.g + s.g : (s.g || null) }, 'pantry');
    }
    del('shopping', s.id);
  }
  render(); toast('Перенесено в кладовую');
});

// ================= ПРОДУКТЫ =================
let foodsMode = 'all', foodsQ = '';
function foodsView() {
  const c = cur();
  let body;
  if (foodsMode === 'cheap') {
    body = `<div class="list">${cheapProtein(20).map((x) => `<button class="li" data-a="editFood" data-id="${x.f.id}"><div class="li__main"><div class="li__t">${esc(x.f.name)}</div><div class="li__s">Б ${x.f.p} г на 100 г · ${money(priceOf(x.f))}/кг</div></div><div class="li__r"><b>${money(x.perP * 100)}</b><div class="dim small">за 100 г белка</div></div></button>`).join('')}</div>`;
  } else {
    const q = normQ(foodsQ);
    const list = allFoods().filter((f) => !q || normQ(f.name).includes(q) || (f.aliases || []).some((a) => normQ(a).startsWith(q))).sort((a, b) => badRank(a.id) - badRank(b.id) || a.name.localeCompare(b.name, 'ru'));
    body = `<div class="list">${list.map((f) => `<button class="li" data-a="editFood" data-id="${f.id}"><div class="li__main"><div class="li__t">${esc(f.name)} ${f.base ? '' : '<span class="pill">своё</span>'} ${badge(f.id)}</div><div class="li__s">${f.kcal} ккал · Б ${f.p} · Ж ${f.f} · У ${f.c} · порция ${esc(f.unit)} ${f.unitG} г</div></div><div class="li__r small muted">${priceOf(f, c) != null ? money(priceOf(f, c)) + '/кг' : '—'}</div></button>`).join('')}</div>`;
  }
  return `<div class="page">
    <div class="row wrap" style="gap:8px;margin-bottom:10px">
      <div class="seg">${[['all', 'Все'], ['cheap', 'Дешёвый белок']].map(([k, l]) => `<button class="${foodsMode === k ? 'on' : ''}" data-a="foodsMode" data-m="${k}">${l}</button>`).join('')}</div>
      <span class="grow"></span>
      <button class="btn sm" data-a="offSearch">${ic('search')}Онлайн</button>
      <button class="btn sm food" data-a="editFood">${ic('plus')}Свой</button>
    </div>
    ${foodsMode === 'all' ? `<input class="input" id="foodsQ" placeholder="Поиск продукта" value="${esc(foodsQ)}" style="margin-bottom:10px" autocomplete="off">` : ''}
    <div id="foodsBody">${body}</div>
  </div>`;
}
on('foodsMode', (el) => { foodsMode = el.dataset.m; render(); });
export function onFoodsQ(inp) { foodsQ = inp.value; const pos = inp.selectionStart; render(); const n = $('#foodsQ'); n.focus(); n.setSelectionRange(pos, pos); }

const FOOD_FIELDS = [['name', 'Название', 'text'], ['kcal', 'Ккал на 100 г'], ['p', 'Белок на 100 г'], ['f', 'Жиры на 100 г'], ['c', 'Углеводы на 100 г'], ['unit', 'Порция (шт, ломтик…)', 'text'], ['unitG', 'Граммов в порции'], ['KZT', 'Цена ₸ за кг'], ['EUR', 'Цена € за кг']];
on('editFood', (el, ev, preset) => {
  const f = preset || (el?.dataset.id ? food(el.dataset.id) : null);
  const v = (k) => k === 'KZT' || k === 'EUR' ? (f?.price?.[k] ?? '') : (f?.[k] ?? '');
  openSheet(`${sheetHead(f?.name ? f.name : 'Новый продукт')}
    <div class="grid2">${FOOD_FIELDS.map(([k, l, t]) => `<label class="field" ${k === 'name' ? 'style="grid-column:1/-1"' : ''}><span>${l}</span><input class="input" ${t === 'text' ? '' : 'inputmode="decimal"'} data-ff="${k}" value="${esc(v(k))}"></label>`).join('')}</div>
    <label class="field" style="margin-top:10px"><span>Слова для распознавания в чате (через запятую)</span><input class="input" data-ff="aliases" value="${esc((f?.aliases || []).join(', '))}"></label>
    <div class="foot">${f?.id && !preset ? `<button class="btn danger" data-a="delFood" data-id="${f.id}">${ic('trash')}</button>` : ''}<button class="btn food" data-a="saveFood" data-id="${f?.id && !preset ? f.id : ''}">${ic('check')}Сохранить</button></div>`);
});
on('saveFood', (el) => {
  const g = (k) => $(`[data-ff="${k}"]`).value.trim();
  const n = (k) => { const x = parseFloat(g(k).replace(',', '.')); return isNaN(x) ? null : x; };
  if (!g('name') || n('kcal') == null) { toast('Нужны название и калории'); return; }
  const id = el.dataset.id || 'u_' + uid();
  const base = food(id);
  put('foods', { ...(base || {}), id, name: g('name'), kcal: n('kcal'), p: n('p') || 0, f: n('f') || 0, c: n('c') || 0, unit: g('unit') || 'порция', unitG: n('unitG') || 100,
    price: { KZT: n('KZT'), EUR: n('EUR') }, aliases: g('aliases').split(',').map((x) => x.trim()).filter(Boolean), tags: base?.tags || [], base: !!base?.base }, 'foods');
  closeSheet(); render(); toast('Сохранено');
});
on('delFood', (el) => { del('foods', el.dataset.id); closeSheet(); render(); });
// Open Food Facts — бесплатная открытая база (нужен интернет)
on('offSearch', () => {
  openSheet(`${sheetHead('Open Food Facts')}<div class="row" style="gap:8px"><input class="input" id="offQ" placeholder="Например, творог Простоквашино"><button class="btn food" data-a="offGo">${ic('search')}</button></div><div id="offRes" class="results"></div>`);
});
on('offGo', async () => {
  const q = $('#offQ').value.trim(); if (!q) return;
  if (!navigator.onLine) { toast('Нужен интернет'); return; }
  $('#offRes').innerHTML = '<div class="empty small">Ищу…</div>';
  try {
    const r = await fetch(`https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&json=1&page_size=20&fields=code,product_name,product_name_ru,brands,nutriments`);
    const j = await r.json();
    offList = (j.products || []).filter((p) => p.nutriments?.['energy-kcal_100g'] != null);
    $('#offRes').innerHTML = offList.length ? `<div class="list" style="margin-top:8px">${offList.map((p, i) => `<button class="li" data-a="offPick" data-i="${i}"><div class="li__main"><div class="li__t">${esc(p.product_name_ru || p.product_name || 'Без названия')}</div><div class="li__s">${esc(p.brands || '')} · ${r0(p.nutriments['energy-kcal_100g'])} ккал · Б ${fmt(p.nutriments.proteins_100g)}</div></div>${ic('plus')}</button>`).join('')}</div>` : '<div class="empty small">Ничего не нашлось</div>';
  } catch { $('#offRes').innerHTML = '<div class="empty small">Сервис не ответил</div>'; }
});
let offList = [];
on('offPick', (el) => {
  const p = offList[+el.dataset.i]; const n = p.nutriments;
  actionsEditFoodPreset({ name: (p.product_name_ru || p.product_name || '') + (p.brands ? ` (${p.brands.split(',')[0]})` : ''), kcal: r0(n['energy-kcal_100g']), p: fmt(n.proteins_100g ?? 0), f: fmt(n.fat_100g ?? 0), c: fmt(n.carbohydrates_100g ?? 0), unit: 'порция', unitG: 100, aliases: [] });
});
function actionsEditFoodPreset(preset) { actions.editFood(null, null, preset); }

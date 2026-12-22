// Раздел «Треша»: сегодня, тренировка (запись подходов), итоги и советы, программа, бег, история, рекорды, домашние программы.
import { state, live, get, put, del, uid, local } from './db.js';
import { PROGRAMS, RUN_PLANS, HOME_DAILY, programSets } from './program.js';
import { EXERCISES, MUSCLES_RU, exInfo, ytLink } from './exercises.js';
import { muscleMap } from './muscles.js';
import { vstate, videosOf, totalMB, refreshCached, syncVideos, onVideoState } from './vcache.js';
import { VIDEOS } from './videos.js';
import {
  programById, allPrograms, alternateIndex, lastSets, compareSet, exStatus, STATUS, sessionAdvice,
  records, seriesFor, sessionVolume, setScore, exMetric,
} from './training.js';
import { today, addDays, dayTotals, targets, weightTrend } from './nutrition.js';
import { ui, render, go, openRoute, back } from './nav.js';
import { esc, ic, on, openSheet, closeSheet, sheetHead, toast, lineChart, fmt, dateLong, dateShort, dow, RU_DOW, RU_DOW_S, $, $$ } from './ui.js';

export const FIT_SUBS = [
  ['today', 'Сегодня', 'bolt'], ['program', 'Программа', 'book'],
  ['history', 'История', 'history'], ['records', 'Рекорды', 'trophy'],
];

const kg = (x) => x == null ? '' : fmt(x, 2);
const setText = (s) => s.fail ? `${s.reps}×не смог` : `${s.reps}${s.bad ? ' тухл.' : ''}${s.kg != null ? '×' + kg(s.kg) : ''}`;
const statusPill = (st) => st && STATUS[st.code] ? `<span class="pill ${STATUS[st.code].cls}">${ic(STATUS[st.code].icon)}${STATUS[st.code].label}${st.delta != null && Math.abs(st.delta) >= 0.005 && ['progress', 'regress', 'dip'].includes(st.code) ? ' ' + (st.delta > 0 ? '+' : '') + Math.round(st.delta * 100) + '%' : ''}</span>` : '';
const indIcon = { up: 'up', down: 'down', same: 'flat' };
// Оформление тренировок: 3D-иконка и цветовая тема карточки
const VIS = { 1: { ic: 'biceps', c: 'lime' }, 2: { ic: 'leg', c: 'violet' }, 3: { ic: 'lifter', c: 'cyan' } };
const visOf = (p) => (p?.kind === 'home' ? { ic: 'house', c: 'orange' } : VIS[p?.num] || VIS[1]);
const exCount = (p) => p.blocks.reduce((t, b) => t + b.items.length, 0);

export function renderFit() {
  if (ui.route?.name === 'session') return sessionView(ui.route.id);
  if (ui.route?.name === 'result') return resultView(ui.route.id);
  const sub = ui.sub.fit;
  if (sub === 'program') return programView();
  if (sub === 'run') return runView();
  if (sub === 'history') return historyView();
  if (sub === 'records') return recordsView();
  return todayView();
}
// Вкладка «Дома»: ежедневные упражнения, календарь и разделы с видео
export function renderHome() {
  if (ui.route?.name === 'session') return sessionView(ui.route.id);
  if (ui.route?.name === 'result') return resultView(ui.route.id);
  if (ui.route?.name === 'homesec') return homeSecView(ui.route.sec);
  return homeView();
}

// ================= СЕГОДНЯ =================
function scheduled(dateIso) {
  const d = dow(dateIso);
  return PROGRAMS.find((p) => p.day === d) || null;
}
function nextScheduled() {
  for (let i = 0; i < 7; i++) {
    const d = addDays(today(), i), p = scheduled(d);
    if (p) return { p, d, i };
  }
  return null;
}

let pickProg = null;
function todayView() {
  const open = live('sessions').filter((s) => !s.done).sort((a, b) => b.createdAt - a.createdAt)[0];
  const nx = nextScheduled();
  if (!pickProg) pickProg = nx?.p.id || 'w1';
  const p = programById(pickProg) || PROGRAMS[0];
  const done = live('sessions').filter((s) => s.done);
  const last = done.sort((a, b) => b.date.localeCompare(a.date))[0];
  const homes = live('homePrograms');

  const v = visOf(p);
  return `<div class="page">
    ${open ? `<button class="card row resume" data-a="openSession" data-id="${open.id}">
        <span class="ind up">${ic('play')}</span><div class="grow"><b>Продолжить: ${esc(programById(open.programId)?.title || 'Тренировка')}</b><div class="muted small">${dateLong(open.date)} · не завершена</div></div>${ic('right')}</button>` : ''}
    <section class="hero2 t-${v.c}">
      <div class="hero2__txt">
        <div class="kicker">${nx ? (nx.i === 0 ? 'Сегодня по плану' : `Следующая — ${RU_DOW[dow(nx.d)]}`) : 'Тренировка'}</div>
        <h1>${esc(p.title)}</h1>
        <div class="focus">${esc(p.focus || '')}</div>
        <div class="hero2__meta"><span>${exCount(p)} упражнений</span>${p.kind === 'home' ? '' : '<span>1,5–2 часа</span>'}</div>
        <div class="row hero2__go">
          <input class="input" type="date" id="startDate" value="${today()}">
          <button class="btn pri grow" data-a="startSession">${ic('play')}Начать</button>
        </div>
      </div>
      <img class="hero2__ic" src="img/ui/${v.ic}.webp" alt="">
    </section>
    <div class="ptiles">${[...PROGRAMS, ...homes].map((x) => { const xv = visOf(x); return `<button class="ptile t-${xv.c} ${x.id === p.id ? 'on' : ''}" data-a="pickProg" data-id="${x.id}">
      <img src="img/ui/${xv.ic}.webp" alt=""><b>${x.kind === 'home' ? esc(x.title) : '#' + x.num}</b><span>${x.kind === 'home' ? 'дома' : RU_DOW_S[x.day] + ' · ' + esc(x.focus)}</span></button>`; }).join('')}</div>
    ${last ? `<div class="sec"><h2>Последняя</h2></div>${sessionRow(last)}` : ''}
  </div>`;
}

function sessionRow(s) {
  const p = programById(s.programId);
  const adv = s.done ? summaryCounts(s) : null;
  return `<button class="li card" style="padding:14px" data-a="openResult" data-id="${s.id}">
    <div class="li__main"><div class="li__t">${esc(p?.title || 'Тренировка')}${s.deload ? ' · <span class="pill info">разгрузка</span>' : ''}</div>
    <div class="li__s">${dateLong(s.date)}, ${RU_DOW[dow(s.date)]} · ${esc(p?.focus || '')}</div></div>
    <div class="row" style="gap:4px">${adv ? adv : ''}</div>${ic('right')}
  </button>`;
}
function summaryCounts(s) {
  const c = { up: 0, down: 0 };
  for (const e of s.entries) {
    const st = exStatus(e.ex, e.sets, s);
    if (!st) continue;
    if (st.code === 'progress') c.up++;
    if (st.code === 'regress') c.down++;
  }
  return `${c.up ? `<span class="pill up">${ic('up')}${c.up}</span>` : ''}${c.down ? `<span class="pill down">${ic('down')}${c.down}</span>` : ''}`;
}

on('pickProg', (el) => { pickProg = el.dataset.id; render(); });
on('startSession', () => {
  const date = $('#startDate')?.value || today();
  const s = createSession(pickProg, date);
  openRoute({ name: 'session', id: s.id });
});
on('openSession', (el) => openRoute({ name: 'session', id: el.dataset.id }));
on('openResult', (el) => {
  const s = get('sessions', el.dataset.id);
  openRoute({ name: s?.done ? 'result' : 'session', id: el.dataset.id });
});

function createSession(programId, date) {
  const p = programById(programId);
  const alt = {};
  const entries = [];
  p.blocks.forEach((b, bi) => {
    if (b.type === 'alternate') alt[bi] = alternateIndex(date) % b.items.length;
    b.items.forEach((it, ii) => {
      const prev = lastSets(it.ex, null, programId);
      const n = programSets(it).length || it.lines.length || prev?.sets.length || 3;
      entries.push({ ex: it.ex, name: it.name, bi, ii, sets: Array.from({ length: n }, () => ({ reps: null, kg: null, bad: false, fail: false })) });
    });
  });
  return put('sessions', { id: uid(), programId, kind: p.kind || 'gym', date, createdAt: Date.now(), entries, alt, deload: false, intensity: 'normal', done: false }, 'sessions');
}

// ================= ТРЕНИРОВКА =================
function sessionView(id) {
  const s = get('sessions', id);
  if (!s) { ui.route = null; return todayView(); }
  const p = programById(s.programId);
  return `<div class="page">
    <div class="row between" style="margin-bottom:12px">
      <button class="btn sm ghost" data-a="back">${ic('left')}Назад</button>
      <div class="row" style="gap:6px">
        <button class="btn sm ghost" data-a="delSession" data-id="${s.id}" aria-label="Удалить">${ic('trash')}</button>
      </div>
    </div>
    <section class="hero" style="padding:16px 18px">
      <div class="kicker">${RU_DOW[dow(s.date)]}</div>
      <h1 style="font-size:32px;margin-top:6px">${esc(p?.title || '')}</h1><div class="focus">${esc(p?.focus || '')}</div>
      <div class="row wrap" style="margin-top:12px">
        <input class="input" type="date" value="${s.date}" data-a="sessDate" style="max-width:160px">
        <div class="seg" role="group">
          ${[['normal', 'Обычная'], ['light', 'Лёгкая']].map(([k, l]) => `<button class="${(s.intensity || 'normal') === k && !s.deload ? 'on' : ''}" data-a="sessInt" data-v="${k}">${l}</button>`).join('')}
          <button class="${s.deload ? 'on' : ''}" data-a="sessDeload">Разгрузка</button>
        </div>
      </div>
    </section>
    ${p.blocks.map((b, bi) => blockView(s, p, b, bi)).join('')}
    <div class="sticky-actions"><button class="btn pri" data-a="finish" data-id="${s.id}">${ic('check')}Завершить тренировку</button></div>
  </div>`;
}

function blockView(s, p, b, bi) {
  const label = b.type === 'superset' ? (b.label || 'SUPERSET') : b.type === 'alternate' ? (b.label || 'Чередовать неделями') : '';
  const items = b.items.map((it, ii) => ({ it, ii })).filter(({ ii }) => b.type !== 'alternate' || (s.alt?.[bi] ?? 0) === ii);
  return `<div class="block ${b.type === 'superset' ? 'block--superset' : ''}" style="--bc:${b.color || 'var(--acc)'}">
    <div class="block__head"><span class="block__dot" style="background:${b.color || 'var(--t3)'}"></span>${esc(b.n || '')} ${esc(label)}</div>
    ${b.type === 'alternate' ? `<div class="alt">${b.items.map((it, ii) => `<button class="chip ${(s.alt?.[bi] ?? 0) === ii ? 'on' : ''}" data-a="setAlt" data-bi="${bi}" data-ii="${ii}">${esc(it.name)}</button>`).join('')}</div>` : ''}
    ${items.map(({ it, ii }) => exCard(s, it, bi, ii)).join('')}
  </div>`;
}

function entryIndex(s, bi, ii) { return s.entries.findIndex((e) => e.bi === bi && e.ii === ii); }

function exCard(s, it, bi, ii) {
  const ei = entryIndex(s, bi, ii);
  const e = s.entries[ei];
  const info = exInfo(it.ex);
  const prev = lastSets(it.ex, s.id, s.programId);
  const kindU = info.kind === 'assist' ? 'пом.' : 'кг';
  const st = exStatus(it.ex, e.sets, s);
  return `<div class="exc" data-ei="${ei}">
    <div class="exc__head">
      <div class="grow"><div class="exc__name">${esc(it.name)}</div><div class="exc__sub">${esc(info.title)}${info.kind === 'assist' ? ' · вес помощи' : ''}${it.perSide ? ' · на каждую сторону' : ''}</div>
        ${it.range || it.note ? `<div class="exc__sub" style="color:var(--acc)">${it.range ? (it.range[0] === it.range[1] ? it.range[0] : it.range[0] + '–' + it.range[1]) + ' повт.' : ''}${it.range && it.note ? ' · ' : ''}${esc(it.note || '')}</div>` : ''}</div>
      <span data-st>${statusPill(st)}</span>
      <button class="iconbtn" data-a="tech" data-ex="${it.ex}" data-name="${esc(it.name)}" aria-label="Техника">${ic('info')}</button>
    </div>
    ${prev ? `<div class="exc__prev"><span class="dim" style="background:none;padding:0">${prev.fromProgram ? 'План:' : 'Прошлый раз ' + dateShort(prev.date) + ':'}</span>${prev.sets.map((x) => `<span>${esc(setText(x))}</span>`).join('')}</div>` : ''}
    <div class="sets">
      <div class="sets__head"><span>#</span><span>${info.kind === 'assist' ? 'Помощь' : 'Вес'}</span><span>Повторы</span><span></span><span></span></div>
      ${e.sets.map((set, si) => setRow(s, ei, si, set, prev?.sets[si], info.kind, kindU, si === 0 && it.warm)).join('')}
    </div>
    <div class="row wrap" style="margin-top:8px;gap:6px">
      <button class="btn sm ghost" data-a="addSet" data-ei="${ei}">${ic('plus')}Подход</button>
      ${e.sets.length > 1 ? `<button class="btn sm ghost" data-a="rmSet" data-ei="${ei}">${ic('minus')}</button>` : ''}
      <span class="grow"></span>
      ${prev ? `<button class="btn sm ghost" data-a="copyPrev" data-ei="${ei}">${ic('repeat')}Как прошлый раз</button>` : ''}
    </div>
  </div>`;
}

function setRow(s, ei, si, set, prev, kind, u, warm = false) {
  const cmp = compareSet(set, prev, kind);
  return `<div class="set" data-si="${si}">
    <span class="set__n" ${warm ? 'title="Подводящий подход" style="color:var(--acc)"' : ''}>${warm ? 'П' : si + 1}</span>
    <span class="unit" data-u="${u}"><input class="input" inputmode="decimal" data-f="kg" value="${set.kg ?? ''}" placeholder="${prev?.kg != null ? kg(prev.kg) : (kind === 'bw' ? '—' : '')}"></span>
    <span class="unit" data-u="раз"><input class="input" inputmode="numeric" data-f="reps" value="${set.reps ?? ''}" placeholder="${prev?.reps ?? ''}"></span>
    <button class="set__flag ${set.fail ? 'fail' : set.bad ? 'bad' : ''}" data-a="flag" title="Отметка: тухлый / не смог">${set.fail ? '✕' : set.bad ? 'Т' : '·'}</button>
    <span class="ind ${cmp || ''}" data-ind>${cmp ? ic(indIcon[cmp]) : ''}</span>
  </div>`;
}

function curSession() { return ui.route?.name === 'session' ? get('sessions', ui.route.id) : null; }
function saveSession(s) { put('sessions', s, 'sessions'); }

// Ввод чисел в подходах — без полной перерисовки, обновляем только индикаторы
export function onSetInput(target) {
  const s = curSession(); if (!s) return;
  const card = target.closest('.exc'), row = target.closest('.set');
  const ei = +card.dataset.ei, si = +row.dataset.si;
  const set = s.entries[ei].sets[si];
  const v = target.value.replace(',', '.').trim();
  const f = target.dataset.f;
  set[f] = v === '' ? null : (f === 'reps' ? parseInt(v, 10) : parseFloat(v));
  if (isNaN(set[f])) set[f] = null;
  saveSession(s);
  refreshCard(s, ei, card);
}
function refreshCard(s, ei, card) {
  const e = s.entries[ei], info = exInfo(e.ex), prev = lastSets(e.ex, s.id, s.programId);
  $$('.set', card).forEach((row, si) => {
    const cmp = compareSet(e.sets[si], prev?.sets[si], info.kind);
    const ind = row.querySelector('[data-ind]');
    ind.className = 'ind ' + (cmp || '');
    ind.innerHTML = cmp ? ic(indIcon[cmp]) : '';
  });
  card.querySelector('[data-st]').innerHTML = statusPill(exStatus(e.ex, e.sets, s));
}

on('back', () => back());
on('sessDate', () => {});
on('sessInt', (el) => { const s = curSession(); s.intensity = el.dataset.v; s.deload = false; saveSession(s); render(); });
on('sessDeload', () => { const s = curSession(); s.deload = !s.deload; saveSession(s); render(); });
on('setAlt', (el) => { const s = curSession(); s.alt = { ...(s.alt || {}), [el.dataset.bi]: +el.dataset.ii }; saveSession(s); render(); });
on('addSet', (el) => { const s = curSession(); s.entries[+el.dataset.ei].sets.push({ reps: null, kg: null, bad: false, fail: false }); saveSession(s); render(); });
on('rmSet', (el) => { const s = curSession(); s.entries[+el.dataset.ei].sets.pop(); saveSession(s); render(); });
on('copyPrev', (el) => {
  const s = curSession(); const e = s.entries[+el.dataset.ei];
  const prev = lastSets(e.ex, s.id, s.programId); if (!prev) return;
  prev.sets.forEach((p, i) => {
    if (!e.sets[i]) e.sets.push({ reps: null, kg: null, bad: false, fail: false });
    const t = e.sets[i];
    if (t.reps == null && t.kg == null) { t.reps = p.reps; t.kg = p.kg; }
  });
  saveSession(s); render();
});
on('flag', (el) => {
  const s = curSession(); const card = el.closest('.exc'), row = el.closest('.set');
  const set = s.entries[+card.dataset.ei].sets[+row.dataset.si];
  if (!set.bad && !set.fail) set.bad = true; else if (set.bad) { set.bad = false; set.fail = true; } else set.fail = false;
  el.className = 'set__flag ' + (set.fail ? 'fail' : set.bad ? 'bad' : '');
  el.textContent = set.fail ? '✕' : set.bad ? 'Т' : '·';
  saveSession(s); refreshCard(s, +card.dataset.ei, card);
});
on('delSession', (el) => {
  const s = get('sessions', el.dataset.id);
  del('sessions', el.dataset.id);
  back();
  toast('Тренировка удалена', () => { put('sessions', { ...s }); render(); });
});
export function onSessDateChange(input) {
  const s = curSession(); if (!s) return;
  s.date = input.value || s.date; saveSession(s); render();
}

// ---------- завершение: вопросы ----------
const Q = [
  ['sleep', 'Как спал?', ['ужасно', 'плохо', 'норм', 'хорошо', 'отлично']],
  ['energy', 'Энергия на тренировке', ['ноль', 'мало', 'средне', 'бодро', 'огонь']],
  ['soreness', 'Крепатура с прошлой тренировки', ['нет', 'слабая', 'средняя', 'сильная', 'всё болит']],
];
on('finish', (el) => {
  const s = get('sessions', el.dataset.id);
  const filled = s.entries.filter((e) => e.sets.some((x) => x.reps));
  if (!filled.length) { toast('Запиши хотя бы один подход'); return; }
  const sv = s.survey || { sleep: 3, energy: 3, soreness: 2, rpe: 8, pain: false, painEx: [] };
  openSheet(`${sheetHead('Как прошло?')}
    ${Q.map(([k, t, labels]) => `<div class="q"><div>${t}</div><div class="scale-face" data-q="${k}">${labels.map((l, i) => `<button class="${sv[k] === i + 1 ? 'on' : ''}" data-v="${i + 1}" title="${l}">${i + 1}</button>`).join('')}</div>
      <div class="row between dim small" style="margin-top:4px"><span>${labels[0]}</span><span>${labels[4]}</span></div></div>`).join('')}
    <div class="q"><div>Насколько тяжело в целом (RPE)</div><div class="scale-face" data-q="rpe">${[6, 7, 8, 9, 10].map((v) => `<button class="${sv.rpe === v ? 'on' : ''}" data-v="${v}">${v}</button>`).join('')}</div>
      <div class="row between dim small" style="margin-top:4px"><span>легко, много в запасе</span><span>до отказа</span></div></div>
    <div class="q"><div>Была боль или дискомфорт в суставах?</div>
      <div class="seg" data-pain><button class="${!sv.pain ? 'on' : ''}" data-v="0">Нет</button><button class="${sv.pain ? 'on' : ''}" data-v="1">Да</button></div>
      <div class="row wrap" id="painEx" style="margin-top:8px" ${sv.pain ? '' : 'hidden'}>${filled.map((e) => `<button class="chip ${sv.painEx?.includes(e.ex) ? 'on' : ''}" data-pe="${e.ex}">${esc(e.name)}</button>`).join('')}</div></div>
    <label class="field q"><span>Заметка</span><input class="input" id="sessNote" value="${esc(s.note || '')}"></label>
    <div class="foot"><button class="btn pri" data-a="finishSave" data-id="${s.id}">${ic('spark')}Получить разбор</button></div>`, {
    mount(sheet) {
      sheet.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-q] button');
        if (b) { const g = b.parentElement; sv[g.dataset.q] = +b.dataset.v; $$('button', g).forEach((x) => x.classList.toggle('on', x === b)); }
        const pb = ev.target.closest('[data-pain] button');
        if (pb) { sv.pain = pb.dataset.v === '1'; $$('[data-pain] button', sheet).forEach((x) => x.classList.toggle('on', x === pb)); $('#painEx').hidden = !sv.pain; }
        const pe = ev.target.closest('[data-pe]');
        if (pe) { sv.painEx = sv.painEx || []; const id = pe.dataset.pe; sv.painEx = sv.painEx.includes(id) ? sv.painEx.filter((x) => x !== id) : [...sv.painEx, id]; pe.classList.toggle('on'); }
      });
      s._sv = sv;
    },
  });
  pendingSurvey = sv;
});
let pendingSurvey = null;
on('finishSave', (el) => {
  const s = get('sessions', el.dataset.id);
  s.survey = pendingSurvey; s.note = $('#sessNote')?.value || ''; s.done = true; s.finishedAt = Date.now();
  delete s._sv;
  saveSession(s);
  closeSheet();
  openRoute({ name: 'result', id: s.id });
});

// ---------- итоги ----------
function resultView(id) {
  const s = get('sessions', id);
  if (!s) { ui.route = null; return historyView(); }
  const p = programById(s.programId);
  const t = targets();
  const days = [1, 2, 3].map((i) => dayTotals(addDays(s.date, -i + 1))).filter((d) => d.kcal > 500);
  const proteinAvg = days.length ? days.reduce((a, d) => a + d.p, 0) / days.length : null;
  const { per, general } = sessionAdvice(s, { proteinAvg, proteinTarget: t.p, weightRate: weightTrend().rate });
  const vol = sessionVolume(s);
  const sets = s.entries.reduce((a, e) => a + e.sets.filter((x) => x.reps).length, 0);
  const actIcon = { increase: ['up', 'up', 'Повысить'], keep: ['flat', 'same', 'Оставить'], reduce: ['down', 'down', 'Снизить'] };
  return `<div class="page">
    <div class="row between" style="margin-bottom:12px">
      <button class="btn sm ghost" data-a="back">${ic('left')}Назад</button>
      <button class="btn sm ghost" data-a="openSession" data-id="${s.id}">${ic('edit')}Изменить</button>
    </div>
    <section class="hero">
      <div class="kicker">Разбор тренировки · ${dateLong(s.date)}</div>
      <h1 style="margin-top:6px">${esc(p?.title || '')}</h1>
      <div class="focus">${esc(p?.focus || '')}${s.deload ? ' · разгрузка' : ''}</div>
      <div class="grid2" style="margin-top:14px;grid-template-columns:repeat(3,1fr)">
        <div class="stat"><b>${sets}</b><span>подходов</span></div>
        <div class="stat"><b>${fmt(vol / 1000, 1)}</b><span>тонн объёма</span></div>
        <div class="stat"><b>${s.survey?.rpe ?? '—'}</b><span>RPE</span></div>
      </div>
    </section>
    <div class="sec"><h2>Вывод</h2></div>
    ${general.map((g) => `<div class="adv"><span class="ind ${g.tone === 'up' ? 'up' : g.tone === 'down' ? 'down' : 'same'}">${ic(g.tone === 'up' ? 'up' : g.tone === 'down' ? 'down' : 'info')}</span><div>${esc(g.text)}</div></div>`).join('')}
    <div class="sec"><h2>По упражнениям</h2><span class="muted">что делать в следующий раз</span></div>
    ${per.map((x) => { const a = actIcon[x.act]; return `<div class="adv">
      <span class="ind ${a[1]}">${ic(a[0])}</span>
      <div class="grow"><div class="row between"><span class="adv__t">${esc(x.name)}</span>${statusPill(x.status)}</div>
      <div class="muted small" style="margin-top:2px">${s.entries.find((e) => e.ex === x.ex).sets.filter((y) => y.reps).map(setText).join(' · ')}</div>
      <div style="margin-top:6px"><b>${a[2]}.</b> ${esc(x.text)}</div></div></div>`; }).join('')}
    ${s.note ? `<div class="card" style="margin-top:12px"><span class="muted small">Заметка</span><div>${esc(s.note)}</div></div>` : ''}
  </div>`;
}

// ================= ТЕХНИКА =================
on('tech', (el) => techSheet(el.dataset.ex, el.dataset.name));
export function techSheet(exId, name) {
  const info = EXERCISES[exId];
  if (!info) {
    openSheet(`${sheetHead(name)}<a class="btn block" href="${ytLink(name + ' техника')}" target="_blank" rel="noopener">${ic('yt')}Видео на YouTube</a>`);
    return;
  }
  openSheet(`${sheetHead(name || info.title)}
    <div class="muted" style="margin:-8px 0 12px">${esc(info.title)}</div>
    <div class="tech__imgs"><img src="img/ex/${exId}-0.webp" alt="Начальное положение" loading="lazy"><img src="img/ex/${exId}-1.webp" alt="Конечное положение" loading="lazy"></div>
    <div class="row" style="margin-top:12px;gap:8px">${ic('dumbbell')}<span class="muted">${esc(info.equip)}</span></div>
    <div class="card" style="margin-top:12px;padding:12px">
      ${muscleMap(info.primary, info.secondary)}
      <div class="legend" style="margin-top:6px"><span><i style="background:var(--acc)"></i>Основные: ${info.primary.map((m) => MUSCLES_RU[m]).join(', ')}</span>
      ${info.secondary.length ? `<span><i style="background:rgba(215,255,58,.38)"></i>Помогают: ${info.secondary.map((m) => MUSCLES_RU[m]).join(', ')}</span>` : ''}</div>
    </div>
    <div class="sec" style="margin-top:16px"><h2 style="font-size:17px">Техника</h2></div>
    <ol class="cues">${info.cues.map((c) => `<li>${esc(c)}</li>`).join('')}</ol>
    <a class="btn block" style="margin-top:14px;background:#2a1215;color:#ff5a5a" href="${ytLink(info.yt)}" target="_blank" rel="noopener">${ic('yt')}Смотреть на YouTube</a>`);
}

// ================= ПРОГРАММА =================
const rangeTxt = (r) => !r ? '' : r[0] === r[1] ? `${r[0]} повт.` : `${r[0]}–${r[1]} повт.`;
function programView() {
  return `<div class="page">
    <div class="row between" style="margin-bottom:14px"><span class="muted">Вторник · четверг · суббота</span>
      <a class="btn sm" href="img/program.jpg" download="SILA4-программа.jpg">${ic('download')}JPG</a></div>
    ${PROGRAMS.map((p) => { const v = visOf(p); return `<section class="pcard t-${v.c}">
      <header class="pcard__h"><div class="grow"><div class="kicker">${RU_DOW[p.day]}</div><h3>${esc(p.title)}</h3><div class="focus">${esc(p.focus)}</div></div><img src="img/ui/${v.ic}.webp" alt=""></header>
      <div class="pcard__b">${p.blocks.map((b) => `<div class="pblock ${b.type !== 'single' ? 'ss' : ''}">
        ${b.type !== 'single' ? `<div class="pblock__h">${esc(b.n)} ${esc(b.label || 'суперсет')}</div>` : ''}
        ${b.items.map((it) => `<button class="pex" data-a="tech" data-ex="${it.ex}" data-name="${esc(it.name)}">
          <img class="pex__img" src="img/ex/${it.ex}-1.webp" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
          <div class="pex__m"><div class="pex__t">${b.type === 'single' ? `<span class="pex__n">${esc(b.n.replace(')', ''))}</span>` : ''}${esc(it.name)}</div>
            <div class="pex__s">${esc(rangeTxt(it.range))}${it.perSide ? ' · на сторону' : ''}${it.note ? ' · ' + esc(it.note) : ''}</div>
            <div class="pex__lines">${it.lines.map((l, i) => `<span class="${i === 0 && it.warm ? 'warm' : ''}">${esc(l)}${i === 0 && it.warm ? ' · подвод' : ''}</span>`).join('')}</div></div>
        </button>`).join('')}</div>`).join('')}</div>
    </section>`; }).join('')}
  </div>`;
}

// ================= БЕГ =================
const timer = { running: false, startAt: 0, acc: 0, plan: RUN_PLANS[0], lastSeg: -1, raf: 0, wake: null };
const elapsed = () => timer.acc + (timer.running ? (Date.now() - timer.startAt) / 1000 : 0);
const mmss = (sec) => { sec = Math.max(0, Math.round(sec)); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; };

function runView() {
  const plan = timer.plan;
  const runs = live('runs').sort((a, b) => b.date.localeCompare(a.date));
  const pts = runs.slice(0, 20).reverse().filter((r) => r.km && r.min).map((r) => ({ x: dateShort(r.date), y: r.km / (r.min / 60), tip: `${dateShort(r.date)}: <b>${fmt(r.km / (r.min / 60), 1)} км/ч</b>, ${fmt(r.km, 2)} км` }));
  return `<div class="page">
    <div class="timer" id="timer">${timerInner()}</div>
    <div class="row" style="margin-top:12px">
      <button class="btn pri grow" data-a="timerToggle" id="timerBtn">${timer.running ? ic('pause') + 'Пауза' : ic('play') + (elapsed() > 0 ? 'Продолжить' : 'Старт')}</button>
      <button class="btn" data-a="timerReset">${ic('repeat')}</button>
    </div>
    <div class="sec"><h2>${esc(plan.title)}</h2><span class="muted">${plan.min} мин</span></div>
    <div class="card" style="padding:6px 8px"><table class="rtable" id="rtable">
      <tr><th>Время</th><th>Действие</th><th>км/ч</th><th>Наклон</th></tr>
      ${plan.rows.map((r, i) => `<tr data-row="${i}"><td>${r.from}:00–${r.to}:00</td><td>${esc(r.act)}</td><td>${esc(r.speed)}</td><td>${esc(r.incline)}</td></tr>`).join('')}
    </table></div>
    <div class="sec"><h2>Записать пробежку</h2></div>
    <div class="card"><div class="grid2">
      <label class="field"><span>Дата</span><input class="input" type="date" id="runDate" value="${today()}"></label>
      <label class="field"><span>Минут</span><input class="input" inputmode="decimal" id="runMin" value="${elapsed() > 60 ? Math.round(elapsed() / 60) : plan.min}"></label>
      <label class="field"><span>Дистанция, км</span><input class="input" inputmode="decimal" id="runKm" placeholder="1,5"></label>
      <label class="field"><span>Тяжесть (1–10)</span><input class="input" inputmode="numeric" id="runRpe" placeholder="7"></label>
    </div>
    <label class="field" style="margin-top:10px"><span>Заметка</span><input class="input" id="runNote"></label>
    <button class="btn pri block" style="margin-top:12px" data-a="saveRun">${ic('check')}Сохранить</button></div>
    ${pts.length >= 2 ? `<div class="sec"><h2>Средняя скорость</h2><span class="muted">км/ч</span></div><div class="card">${lineChart(pts)}</div>` : ''}
    ${runs.length ? `<div class="sec"><h2>История</h2></div><div class="list">${runs.slice(0, 30).map((r) => `<div class="li"><div class="li__main"><div class="li__t">${dateLong(r.date)}</div><div class="li__s">${fmt(r.min, 0)} мин${r.km ? ' · ' + fmt(r.km, 2) + ' км · ' + fmt(r.km / (r.min / 60), 1) + ' км/ч' : ''}${r.rpe ? ' · RPE ' + r.rpe : ''}${r.note ? ' · ' + esc(r.note) : ''}</div></div><button class="iconbtn" data-a="delRun" data-id="${r.id}">${ic('trash')}</button></div>`).join('')}</div>` : ''}
  </div>`;
}

function segAt(t) { return timer.plan.rows.findIndex((r) => t >= r.from * 60 && t < r.to * 60); }
function timerInner() {
  const t = elapsed(), total = timer.plan.min * 60;
  const i = segAt(t);
  const r = timer.plan.rows[i];
  const left = r ? r.to * 60 - t : 0;
  return `<div class="dim small">${t >= total ? 'Готово' : r ? `Отрезок ${i + 1} из ${timer.plan.rows.length}` : ''}</div>
    <div class="timer__big">${r ? mmss(left) : mmss(t)}</div>
    <div class="timer__act">${r ? esc(r.act) : t >= total ? 'Тренировка завершена' : 'Интервальный бег'}</div>
    <div class="timer__meta">${r ? `${esc(r.speed)} км/ч · наклон ${esc(r.incline)}` : `${timer.plan.min} минут`} · всего ${mmss(t)}</div>
    <div class="timer__bar">${timer.plan.rows.map((x, k) => `<i class="${k < i || t >= total ? 'done' : x.run ? 'run' : 'walk'}" style="flex:${x.to - x.from}"></i>`).join('')}</div>`;
}
function beep(times = 2) {
  try {
    const ctx = beep.ctx || (beep.ctx = new (window.AudioContext || window.webkitAudioContext)());
    for (let k = 0; k < times; k++) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
      const t0 = ctx.currentTime + k * 0.25;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.3, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
      o.start(t0); o.stop(t0 + 0.2);
    }
  } catch { /* звук недоступен */ }
  navigator.vibrate?.([120, 80, 120]);
}
function tick() {
  if (!timer.running) return;
  const t = elapsed();
  const i = segAt(t);
  if (i !== timer.lastSeg) { if (timer.lastSeg !== -1) beep(i === -1 ? 3 : 2); timer.lastSeg = i; }
  if (t >= timer.plan.min * 60) { timer.acc = timer.plan.min * 60; timer.running = false; releaseWake(); render(); return; }
  const el = $('#timer');
  if (el) {
    el.innerHTML = timerInner();
    el.classList.toggle('running', true);
    el.classList.toggle('run-seg', !!timer.plan.rows[i]?.run);
    $$('#rtable tr[data-row]').forEach((tr) => tr.classList.toggle('cur', +tr.dataset.row === i));
  }
  timer.raf = setTimeout(tick, 250);
}
async function holdWake() { try { timer.wake = await navigator.wakeLock?.request('screen'); } catch { /* нет поддержки */ } }
function releaseWake() { try { timer.wake?.release(); } catch { /* */ } timer.wake = null; }
on('timerToggle', () => {
  if (timer.running) { timer.acc = elapsed(); timer.running = false; clearTimeout(timer.raf); releaseWake(); }
  else { if (elapsed() >= timer.plan.min * 60) timer.acc = 0; timer.startAt = Date.now(); timer.running = true; timer.lastSeg = segAt(elapsed()); beep(1); holdWake(); tick(); }
  render();
});
on('timerReset', () => { timer.running = false; timer.acc = 0; timer.lastSeg = -1; clearTimeout(timer.raf); releaseWake(); render(); });
on('saveRun', () => {
  const num = (id) => parseFloat(($('#' + id).value || '').replace(',', '.'));
  const min = num('runMin');
  if (!min) { toast('Укажи время'); return; }
  put('runs', { id: uid(), date: $('#runDate').value || today(), min, km: num('runKm') || null, rpe: num('runRpe') || null, note: $('#runNote').value.trim(), planId: timer.plan.id }, 'runs');
  timer.acc = 0; timer.running = false; releaseWake();
  toast('Пробежка сохранена'); render();
});
on('delRun', (el) => { const r = get('runs', el.dataset.id); del('runs', el.dataset.id); render(); toast('Удалено', () => { put('runs', { ...r }); render(); }); });
export const timerRunning = () => timer.running;
export function resumeTimerTick() { if (timer.running) { clearTimeout(timer.raf); tick(); } }

// ================= ИСТОРИЯ =================
let histEx = null;
function historyView() {
  const sessions = live('sessions').filter((s) => s.done).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const exIds = [...new Set(sessions.flatMap((s) => s.entries.filter((e) => e.sets.some((x) => x.reps)).map((e) => e.ex)))];
  if (!histEx || !exIds.includes(histEx)) histEx = exIds[0] || null;
  const names = Object.fromEntries(sessions.flatMap((s) => s.entries.map((e) => [e.ex, e.name])));
  let chart = '';
  if (histEx) {
    const kind = exInfo(histEx).kind;
    const ser = seriesFor(histEx);
    const pts = ser.map((x) => ({ x: dateShort(x.date), y: kind === 'bw' && x.best < 100 ? x.reps : x.best, cls: x.deload ? 'deload' : '',
      tip: `${dateShort(x.date)}: <b>${kind === 'bw' && x.best < 100 ? x.reps + ' повт.' : fmt(x.best, 1) + ' кг'}</b>${x.deload ? ' · разгрузка' : ''}` }));
    chart = `<div class="card">
      <select class="input" data-a="histEx" id="histEx">${exIds.map((id) => `<option value="${id}" ${id === histEx ? 'selected' : ''}>${esc(names[id] || exInfo(id).title)}</option>`).join('')}</select>
      <div class="muted small" style="margin:10px 2px 4px">${kind === 'bw' ? 'Сумма повторов за тренировку' : kind === 'assist' ? 'Сила с учётом помощи гравитрона, кг (оценка 1ПМ)' : 'Сила, кг — расчётный максимум на 1 повтор по лучшему подходу'}</div>
      ${pts.length ? lineChart(pts) : ''}</div>`;
  }
  const volPts = sessions.slice(0, 24).reverse().map((s) => ({ x: dateShort(s.date), y: sessionVolume(s) / 1000, tip: `${dateShort(s.date)} · ${esc(programById(s.programId)?.title || '')}: <b>${fmt(sessionVolume(s) / 1000, 1)} т</b>` }));
  return `<div class="page">
    ${sessions.length ? `
      <div class="sec" style="margin-top:4px"><h2>Прогресс упражнения</h2></div>${chart}
      ${volPts.length >= 2 ? `<div class="sec"><h2>Объём тренировок</h2><span class="muted">тонн</span></div><div class="card">${lineChart(volPts)}</div>` : ''}
      <div class="sec"><h2>Все тренировки</h2><span class="muted">${sessions.length}</span></div>
      <div class="grid">${sessions.map(sessionRow).join('')}</div>`
    : `<div class="empty">${ic('history')}<div>Здесь появятся завершённые тренировки</div></div>`}
  </div>`;
}
export function onHistEx(sel) { histEx = sel.value; render(); }

// ================= РЕКОРДЫ =================
function recordsView() {
  const recs = records().sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  if (!recs.length) return `<div class="page"><div class="empty">${ic('trophy')}<div>Рекорды появятся после первых тренировок</div></div></div>`;
  return `<div class="page"><div class="grid grid-auto">${recs.map((r) => {
    const info = exInfo(r.ex);
    const main = info.kind === 'assist'
      ? `${kg(r.maxKg)} кг помощи × ${r.maxKgReps}`
      : info.kind === 'bw' && !r.maxKg ? `${r.maxReps} повторов`
      : `${kg(r.maxKg)} кг × ${r.maxKgReps}`;
    return `<button class="card" style="text-align:left" data-a="tech" data-ex="${r.ex}" data-name="${esc(r.name)}">
      <div class="row between"><span class="muted small">${esc(r.name)}</span>${ic('trophy')}</div>
      <div style="font:800 24px/1.2 var(--fontD);margin-top:6px">${main}</div>
      <div class="muted small" style="margin-top:4px">${r.maxKgDate ? dateLong(r.maxKgDate) : dateLong(r.date)}${info.kind === 'kg' && r.bestSet?.kg ? ` · расчётный 1ПМ ${fmt(r.bestScore, 1)} кг` : ''}</div>
    </button>`;
  }).join('')}</div></div>`;
}

// ================= ДОМА =================
function dailyRec(date) { return get('daily', 'd_' + date) || { id: 'd_' + date, date }; }
// Был ли день домашней тренировки: отжимания, пресс или любое видео (шаги не считаются)
export function homeDone(iso) {
  const r = get('daily', 'd_' + iso); if (!r) return false;
  return r.pushups > 0 || Object.keys(r).some((k) => (k === 'abs' || k.startsWith('v_')) && r[k]);
}
export const firstHomeDate = () => live('daily').filter((r) => homeDone(r.date)).map((r) => r.date).sort()[0] || null;
// «Пресс» в ежедневной карточке и видео раздела «Пресс» — одна и та же отметка
const isPress = (k) => k.startsWith('v_press/');
const absDone = (r) => !!r.abs || Object.keys(r).some((k) => isPress(k) && r[k]);
function toggleAbs() {
  const r = dailyRec(today()), v = !absDone(r), next = { ...r, abs: v };
  for (const k of [...Object.keys(r).filter(isPress), ...videosOf('press').map((x) => 'v_' + x.id)]) next[k] = v;
  put('daily', next, 'daily'); render();
}
// Цвет дня: норма (25–35 отжиманий или «Сделал») — зелёный, больше 35 — синий, меньше 25 — оранжевый,
// без отжиманий, но с прессом/видео — бледно-зелёный (во вт и сб, когда отжимания не нужны, — зелёный),
// пропущенный день — приглушённый красный, будущие и дни до начала — нейтральные.
function dayState(iso) {
  const t = today();
  if (iso > t) return 'future';
  const r = get('daily', 'd_' + iso);
  if (r?.pushups > 0) return r.pushups < 25 ? 'low' : r.pushups > 35 ? 'high' : 'ok';
  if (homeDone(iso)) return HOME_DAILY.find((h) => h.id === 'pushups').skipDays.includes(dow(iso)) ? 'ok' : 'part';
  if (iso === t) return 'today';
  const first = firstHomeDate();
  return !first || iso < first ? 'none' : 'miss';
}
const DAY_LABEL = { ok: 'норма', high: 'больше нормы', low: 'меньше нормы', part: 'частично', miss: 'пропуск', today: 'сегодня', none: '', future: '' };
let homeWeek = 0; // 0 — текущая неделя, -1 — прошлая…
const monday = (iso) => addDays(iso, -((dow(iso) + 6) % 7));
function homeCalendar() {
  const start = addDays(monday(today()), homeWeek * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const canBack = homeWeek > -52;
  return `<div class="hcal">
    <div class="hcal__h"><button class="iconbtn" data-a="homeWeek" data-d="-1" ${canBack ? '' : 'disabled'} aria-label="Прошлая неделя">${ic('left')}</button>
      <span>${homeWeek === 0 ? 'Эта неделя' : homeWeek === -1 ? 'Прошлая неделя' : `${dateShort(days[0])} — ${dateShort(days[6])}`}</span>
      <button class="iconbtn" data-a="homeWeek" data-d="1" ${homeWeek < 0 ? '' : 'disabled'} aria-label="Следующая неделя">${ic('right')}</button></div>
    <div class="hcal__d">${days.map((iso) => { const st = dayState(iso); return `<button class="hday ${st}${iso === today() ? ' is-today' : ''}" data-a="homeDay" data-d="${iso}" ${st === 'future' ? 'disabled' : ''} aria-label="${dateLong(iso)} ${DAY_LABEL[st]}">
      <span class="hday__w">${RU_DOW_S[dow(iso)]}</span><b>${+iso.slice(8)}</b><i></i></button>`; }).join('')}</div>
  </div>`;
}
on('homeWeek', (el) => { homeWeek = Math.min(0, homeWeek + +el.dataset.d); const c = $('.hcal'); if (c) c.outerHTML = homeCalendar(); });
// Что сделано в выбранный день — только текст, без видео
on('homeDay', (el) => {
  const iso = el.dataset.d, r = get('daily', 'd_' + iso) || {};
  const rows = [];
  if (r.pushups > 0) rows.push(['Отжимания', `${r.pushups} раз`]);
  if (absDone(r)) rows.push(['Пресс', 'сделано']);
  const vids = Object.keys(r).filter((k) => k.startsWith('v_') && r[k] && !isPress(k)).map((k) => k.slice(2));
  for (const id of vids) {
    const v = VIDEOS.find((x) => x.id === id), sec = HOME_SECS.find((x) => x.id === (v?.sec || id.split('/')[0]));
    rows.push([sec?.name || 'Видео', v?.title || id.split('/').pop().replace(/\.[^.]+$/, '')]);
  }
  const gym = live('sessions').filter((s) => s.done && s.date === iso);
  for (const s of gym) rows.push(['Зал', programById(s.programId)?.title || 'Тренировка']);
  if (r.steps > 0) rows.push(['Шаги', r.steps.toLocaleString('ru-RU')]);
  const st = dayState(iso);
  openSheet(`${sheetHead(`${RU_DOW[dow(iso)]}, ${dateShort(iso)}`)}
    ${DAY_LABEL[st] && st !== 'today' ? `<div class="hdsum ${st}"><i></i>${DAY_LABEL[st]}</div>` : ''}
    ${rows.length ? `<div class="hdlist">${rows.map(([a, b]) => `<div class="hdrow"><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('')}</div>`
      : `<div class="empty small" style="padding:18px 0">Ничего не отмечено</div>`}`);
});
function dailyCard() {
  const t = today(), d = dow(t), rec = dailyRec(t);
  const best = Math.max(0, ...live('daily').map((r) => r.pushups || 0));
  return `<section class="hero dayhero">
    <img class="dayhero__ic" src="img/ui/calendar.webp" alt="">
    <div class="kicker">Каждый день</div><h1>Дома</h1>
    ${homeCalendar()}
    ${HOME_DAILY.map((h) => {
      const skip = h.skipDays.includes(d);
      const val = h.id === 'pushups' ? rec.pushups : absDone(rec);
      return `<div class="card" style="margin-top:10px;padding:12px">
        <div class="row between"><div class="grow"><b>${esc(h.name)}</b> <span class="muted small">${h.target} ${esc(h.unit)}</span></div>
          <button class="iconbtn" data-a="tech" data-ex="${h.ex}" data-name="${esc(h.name)}">${ic('info')}</button></div>
        <div class="muted small" style="margin-top:2px">${esc(h.note)}</div>
        <div class="row" style="margin-top:10px;gap:8px">
          ${skip && !val ? `<span class="pill info">${ic('leaf')}Сегодня пропускаем — грудь в зале</span>` :
          h.id === 'pushups'
            ? `<input class="input num" inputmode="numeric" id="puIn" value="${val ?? ''}" placeholder="${h.target}" style="width:90px;text-align:center"><button class="btn ${val ? '' : 'pri'}" data-a="dailyPush">${ic('check')}${val ? 'Обновить' : 'Сделал'}</button>${best ? `<span class="muted small">рекорд ${best}</span>` : ''}`
            : `<button class="btn ${val ? 'pri' : ''}" data-a="dailyToggle" data-k="${h.id}">${ic('check')}${val ? 'Сделано' : 'Отметить'}</button>`}
        </div></div>`; }).join('')}
  </section>`;
}
on('dailyPush', () => {
  const v = parseInt(($('#puIn').value || '35').trim(), 10);
  if (!v) return;
  put('daily', { ...dailyRec(today()), pushups: v }, 'daily'); render(); toast('Отжимания записаны');
});
on('dailyToggle', toggleAbs);

// Разделы домашних тренировок: файлы лежат в media/<id>/ и работают без интернета
const HOME_SECS = [
  { id: 'Fullbody', name: 'Общее состояние', ic: 'img/ui/cartwheel.webp', c: 'lime' },
  { id: 'Fat burn', name: 'Жиросжигание', ic: 'img/ui/fire.webp', c: 'red' },
  { id: 'press', name: 'Пресс', ic: 'img/dish/chocolate_bar.webp', c: 'orange' },
  { id: 'back', name: 'Спина', ic: 'img/ui/bone.webp', c: 'cyan' },
  { id: 'neck', name: 'Шея', ic: 'img/ui/giraffe.webp', c: 'teal' },
  { id: 'pfm', name: 'PFM', sub: 'мышцы тазового дна', ic: 'img/ui/lotus.webp', c: 'violet' },
  { id: 'breath', name: 'Дыхание', ic: 'img/ui/lungs.webp', c: 'blue' },
];
const vidN = (list) => list.filter((v) => v.kind !== 'image').length, imgN = (list) => list.filter((v) => v.kind === 'image').length;
const secCount = (list) => [vidN(list) && `${vidN(list)} видео`, imgN(list) && `${imgN(list)} ${imgN(list) === 1 ? 'схема' : imgN(list) < 5 ? 'схемы' : 'схем'}`].filter(Boolean).join(' · ') || 'пока пусто';
function offlineLine() {
  const all = HOME_SECS.reduce((t, x) => t + videosOf(x.id).length, 0);
  if (!all) return '';
  if (vstate.busy) return `<div class="vsync"><span class="vsync__bar"><i style="width:${Math.round(vstate.done / Math.max(1, vstate.total) * 100)}%"></i></span>Скачиваю видео для офлайна: ${vstate.done} из ${vstate.total}</div>`;
  const ok = vstate.cached.size;
  return `<div class="vsync ${ok >= all ? 'ok' : ''}">${ic(ok >= all ? 'check' : 'cloud')}${ok >= all ? `Всё доступно без интернета · ${fmt(totalMB(), 0)} МБ` : `Без интернета доступно ${ok} из ${all} видео`}${vstate.error && !vstate.busy ? ' · ' + esc(vstate.error) : ''}</div>`;
}
function homeView() {
  const list = live('homePrograms');
  return `<div class="page">
    ${dailyCard()}
    <div class="sec"><h2>Тренировки дома</h2></div>
    <div class="hsecs">${HOME_SECS.map((x) => { const n = videosOf(x.id); return `<button class="hsec t-${x.c}" data-a="homeSec" data-sec="${x.id}">
      <img src="${x.ic}" alt=""><b>${esc(x.name)}</b><span>${x.sub ? esc(x.sub) + ' · ' : ''}${secCount(n)}</span></button>`; }).join('')}</div>
    ${offlineLine()}
    ${list.length ? `<div class="sec"><h2>Свои программы</h2></div><div class="grid">${list.map((h) => `<div class="card">
        <div class="row between"><div><b style="font-size:17px">${esc(h.title)}</b><div class="muted small">${h.blocks.reduce((a, b) => a + b.items.length, 0)} упражнений</div></div>
        <div class="row" style="gap:4px"><button class="iconbtn" data-a="editHome" data-id="${h.id}">${ic('edit')}</button><button class="btn sm pri" data-a="startHome" data-id="${h.id}">${ic('play')}Начать</button></div></div>
        <ul class="prog__lines" style="margin-top:8px">${h.blocks.flatMap((b) => b.items).map((it) => `<li>${esc(it.name)}${it.lines.length ? ': ' + esc(it.lines.join(', ')) : ''}</li>`).join('')}</ul>
      </div>`).join('')}</div>` : ''}
  </div>`;
}
function homeSecView(id) {
  const x = HOME_SECS.find((s) => s.id === id) || HOME_SECS[0];
  const vids = videosOf(x.id);
  const rec = dailyRec(today());
  return `<div class="page">
    <div class="row between" style="margin-bottom:12px"><button class="btn sm ghost" data-a="back">${ic('left')}Назад</button></div>
    <section class="hero2 t-${x.c}" style="min-height:0">
      <div class="hero2__txt"><div class="kicker">Дома</div><h1>${esc(x.name)}</h1>${x.sub ? `<div class="focus">${esc(x.sub)}</div>` : ''}
        <div class="hero2__meta"><span>${secCount(vids)}</span>${totalMB(vids) >= 1 ? `<span>${fmt(totalMB(vids), 0)} МБ</span>` : ''}</div></div>
      <img class="hero2__ic" src="${x.ic}" alt="" style="width:120px;top:14px;bottom:auto;right:6px">
    </section>
    ${vids.length ? `<div class="vlist">${vids.map((v) => { const done = x.id === 'press' ? absDone(rec) : rec['v_' + v.id]; return `<article class="vcard">
      ${v.kind === 'image' ? `<a href="${esc(v.src)}" target="_blank" rel="noopener"><img class="vimg" src="${esc(v.src)}" alt="${esc(v.title)}" loading="lazy"></a>` : `<video controls playsinline preload="metadata" src="${esc(v.src)}#t=0.1" data-vid="${esc(v.id)}"></video>`}
      <div class="vcard__b"><div class="grow"><b>${esc(v.title)}</b><div class="muted small"><span data-dur="${esc(v.id)}"></span>${vstate.cached.has(v.id) ? ' · без интернета' : ''}</div></div>
        <button class="btn sm ${done ? 'pri' : ''}" data-a="vidDone" data-id="${esc(v.id)}">${ic('check')}${done ? 'Сделано' : 'Сделал'}</button></div>
    </article>`; }).join('')}</div>`
    : `<div class="empty">${ic('play')}<div>Видео появятся здесь, когда ты добавишь их в папку media/${x.id}</div></div>`}
  </div>`;
}
on('homeSec', (el) => openRoute({ name: 'homesec', sec: el.dataset.sec }));
on('vidDone', (el) => { const r = dailyRec(today()); const k = 'v_' + el.dataset.id; if (isPress(k)) return toggleAbs(); put('daily', { ...r, [k]: !r[k] }, 'daily'); render(); });
// длительность видео — из самого файла
document.addEventListener('loadedmetadata', (ev) => {
  const v = ev.target; if (!v.dataset?.vid) return;
  const out = document.querySelector(`[data-dur="${CSS.escape(v.dataset.vid)}"]`);
  if (out && isFinite(v.duration)) out.textContent = `${Math.floor(v.duration / 60)}:${String(Math.round(v.duration % 60)).padStart(2, '0')}`;
}, true);
// офлайн-видео: проверяем кэш и докачиваем в фоне; прогресс показываем во вкладке «Дома»
// перерисовываем только список разделов — открытый раздел не трогаем, чтобы не прервать видео
onVideoState(() => { if (ui.tab === 'home' && !ui.route) render(); });
refreshCached().then(() => setTimeout(syncVideos, 2500));
addEventListener('online', () => syncVideos());

on('startHome', (el) => { const s = createSession(el.dataset.id, today()); openRoute({ name: 'session', id: s.id }); });
on('editHome', (el) => {
  const h = el.dataset.id ? get('homePrograms', el.dataset.id) : null;
  const text = h ? h.blocks.flatMap((b) => b.items).map((it) => `${it.name}: ${it.lines.join(', ')}`).join('\n') : '';
  openSheet(`${sheetHead(h ? 'Домашняя программа' : 'Новая домашняя программа')}
    <label class="field"><span>Название</span><input class="input" id="hpTitle" value="${esc(h?.title || '')}" placeholder="Дом #1"></label>
    <label class="field" style="margin-top:10px"><span>Упражнения — по одному в строке</span><textarea class="input" id="hpText" rows="8" placeholder="Отжимания: 15, 15, 12\nПриседания с гантелями: 12 x 10 кг, 12 x 10 кг">${esc(text)}</textarea></label>
    <div class="foot">${h ? `<button class="btn danger" data-a="delHome" data-id="${h.id}">${ic('trash')}</button>` : ''}<button class="btn pri" data-a="saveHome" data-id="${h?.id || ''}">${ic('check')}Сохранить</button></div>`);
});
on('saveHome', (el) => {
  const title = $('#hpTitle').value.trim() || 'Дома';
  const items = $('#hpText').value.split('\n').map((l) => l.trim()).filter(Boolean).map((l, i) => {
    const [name, rest = ''] = l.split(/:(.*)/s);
    const known = Object.entries(EXERCISES).find(([, v]) => v.title.toLowerCase() === name.trim().toLowerCase());
    return { ex: known ? known[0] : 'h_' + name.trim().toLowerCase().replace(/[^a-zа-я0-9]+/gi, '_'), name: name.trim(), lines: rest.split(',').map((x) => x.trim()).filter(Boolean) };
  });
  if (!items.length) { toast('Добавь хотя бы одно упражнение'); return; }
  const id = el.dataset.id || uid();
  put('homePrograms', { id, kind: 'home', title, focus: 'Дома', blocks: items.map((it, i) => ({ n: (i + 1) + ')', type: 'single', color: null, items: [it] })) }, 'homePrograms');
  closeSheet(); render();
});
on('delHome', (el) => { del('homePrograms', el.dataset.id); closeSheet(); render(); });

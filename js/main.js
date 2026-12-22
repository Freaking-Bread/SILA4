// Главный экран: персонаж, вес и ИМТ, цели, шаги, стрики и достижения.
import { state, live, get, put, setObj, uid, local } from './db.js';
import { targets, today, addDays, dayTotals, weightTrend, weightSeries, r0, stepsKcal, stepsOn, avgSteps, STEP_GOAL } from './nutrition.js';
import { homeDone, firstHomeDate } from './fit.js';
import { programById } from './training.js';
import { render, go } from './nav.js';
import { esc, ic, on, openSheet, closeSheet, sheetHead, toast, lineChart, fmt, dateShort, dow, RU_DOW_S, $ } from './ui.js';

const plural = (n, a, b, c) => { n = Math.abs(Math.round(n)); const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? b : c; };
const nf = (x) => Math.round(x).toLocaleString('ru-RU');

// ---------------- данные ----------------
const curWeight = () => { const s = weightSeries(); return s.length ? s[s.length - 1].kg : state.profile.weight || null; };
export function bmiOf(w = curWeight(), h = state.profile.height) { return w && h ? w / (h / 100) ** 2 : null; }
// Категории ВОЗ
export const bmiCat = (b) => b == null ? null : b < 18.5 ? { t: 'Недостаток', c: 'warn' } : b < 25 ? { t: 'Норма', c: 'ok' } : b < 30 ? { t: 'Избыток', c: 'warn' } : { t: 'Ожирение', c: 'bad' };

const gymSessions = () => live('sessions').filter((s) => s.done && programById(s.programId)?.kind !== 'home');

// Питание «в норме»: от −20 % до +10 % от нормы калорий.
// Почему так: ошибка самоучёта еды ≈ 10 %, поэтому ±10 % — «точно в цель»; перебор сверх +10 % съедает
// большую часть дефицита (~385 ккал), а недобор до −20 % ещё безопасен для мышц при достаточном белке.
// Ниже −20 % — уже слишком жёсткий дефицит (или день просто не записан) — стрик прерывается.
export const FOOD_LO = 0.8, FOOD_HI = 1.1;
function foodState(iso, kcalT) {
  const k = dayTotals(iso).kcal;
  if (!k) return 'empty';
  return k < kcalT * FOOD_LO ? 'low' : k > kcalT * FOOD_HI ? 'high' : 'ok';
}
const firstDiaryDate = () => live('diary').map((e) => e.date).sort()[0] || null;

// стрик по дням: сегодня засчитывается, если уже выполнено, но и не обрывает серию, пока день не закончился
function dayStreak(isOk, first) {
  if (!first) return { cur: 0, best: 0, todayOk: false };
  const t = today(), todayOk = isOk(t);
  let cur = 0;
  for (let d = addDays(t, -1); d >= first && isOk(d); d = addDays(d, -1)) cur++;
  if (todayOk) cur++;
  let best = 0, run = 0;
  for (let d = first; d <= t; d = addDays(d, 1)) { if (isOk(d)) { run++; best = Math.max(best, run); } else if (d !== t) run = 0; }
  return { cur, best, todayOk };
}
const monday = (iso) => addDays(iso, -((dow(iso) + 6) % 7));
// зал — по неделям: неделя засчитана, если было 2+ тренировки (по плану 3, одна может выпасть)
function gymStreak() {
  const by = {};
  for (const s of gymSessions()) { const m = monday(s.date); by[m] = (by[m] || 0) + 1; }
  const weeks = Object.keys(by).sort();
  if (!weeks.length) return { cur: 0, best: 0, todayOk: false, thisWeek: 0 };
  const ok = (m) => (by[m] || 0) >= 2, thisW = monday(today());
  let cur = 0;
  for (let m = addDays(thisW, -7); m >= weeks[0] && ok(m); m = addDays(m, -7)) cur++;
  if (ok(thisW)) cur++;
  let best = 0, run = 0;
  for (let m = weeks[0]; m <= thisW; m = addDays(m, 7)) { if (ok(m)) { run++; best = Math.max(best, run); } else if (m !== thisW) run = 0; }
  return { cur, best, todayOk: ok(thisW), thisWeek: by[thisW] || 0 };
}
export function streaks() {
  const kT = targets().kcal;
  return {
    home: dayStreak(homeDone, firstHomeDate()),
    gym: gymStreak(),
    food: dayStreak((d) => foodState(d, kT) === 'ok', firstDiaryDate()),
  };
}
// Уровни персонажа (картинки img/avatar/lvlN.webp — из его макета, tools/cut-levels.py).
// Опыт: 1 тренировка в зале = 1 опыт, 4 домашние тренировки = 1 опыт.
export const XP_GYM = 1, XP_HOME = 0.25;
export const LEVELS = [
  { xp: 0, name: 'Новичок', look: 'Новогодние пижамные штаны' },
  { xp: 8, name: 'В деле', look: 'Серые спортивные штаны' },
  { xp: 20, name: 'Стабильный', look: 'Штаны в синюю клетку' },
  { xp: 36, name: 'Крепкий', look: 'Штаны в красную клетку' },
  { xp: 56, name: 'Атлет', look: 'Пижамные штаны с котиками' },
  { xp: 80, name: 'Мощь', look: 'Бежевые джоггеры' },
  { xp: 110, name: 'Машина', look: 'Шорты MUSCLEGUYS' },
  { xp: 150, name: 'Король', look: 'Корона и золотые боксеры' },
];
const lvlImg = (n) => `img/avatar/lvl${n}.webp`;
export function xp() {
  const homeDays = live('daily').filter((r) => homeDone(r.date)).length, gym = gymSessions().length;
  const total = homeDays * XP_HOME + gym * XP_GYM;
  let level = 1;
  LEVELS.forEach((l, i) => { if (total >= l.xp) level = i + 1; });
  const cur = LEVELS[level - 1], next = LEVELS[level] || null;
  const need = next ? next.xp - total : 0;
  return { total, homeDays, gym, level, next, need, pct: next ? (total - cur.xp) / (next.xp - cur.xp) : 1 };
}
const xpFmt = (v) => fmt(Math.round(v * 100) / 100, 2);
const howMany = (need) => { const g = Math.ceil(need / XP_GYM - 1e-9), h = Math.ceil(need / XP_HOME - 1e-9); return `${xpFmt(need)} ${plural(Math.ceil(need), 'опыт', 'опыта', 'опыта')} — это ${g} ${plural(g, 'тренировка', 'тренировки', 'тренировок')} в зале или ${h} ${plural(h, 'тренировка', 'тренировки', 'тренировок')} дома`; };

// Просмотр уровней: большая картинка + лента всех уровней, можно полистать будущие
let lvlPick = null;
function levelsSheet(pick) {
  const x = xp();
  lvlPick = pick || x.level;
  openSheet(`${sheetHead('Уровни')}<div class="lvls" id="lvls">${levelsInner(x)}</div>`, {
    mount(sheet) {
      sheet.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-lv]'); if (!b) return;
        lvlPick = Math.max(1, Math.min(LEVELS.length, b.dataset.lv === 'prev' ? lvlPick - 1 : b.dataset.lv === 'next' ? lvlPick + 1 : +b.dataset.lv));
        $('#lvls', sheet).innerHTML = levelsInner(xp());
        $('.lvstrip .on', sheet)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
      });
      // свайп по большой картинке
      let x0 = null;
      sheet.addEventListener('touchstart', (e) => { if (e.target.closest('.lvbig')) x0 = e.touches[0].clientX; }, { passive: true });
      sheet.addEventListener('touchend', (e) => {
        if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null;
        if (Math.abs(dx) < 40) return;
        lvlPick = Math.max(1, Math.min(LEVELS.length, lvlPick + (dx < 0 ? 1 : -1)));
        $('#lvls', sheet).innerHTML = levelsInner(xp());
      });
      setTimeout(() => $('.lvstrip .on', sheet)?.scrollIntoView({ inline: 'center', block: 'nearest' }), 50);
    },
  });
}
function levelsInner(x) {
  const n = lvlPick, L = LEVELS[n - 1], got = n <= x.level, cur = n === x.level;
  const need = Math.max(0, L.xp - x.total);
  return `<div class="lvbig ${got ? '' : 'locked'}">
      <button class="iconbtn lvnav" data-lv="prev" ${n > 1 ? '' : 'disabled'} aria-label="Предыдущий">${ic('left')}</button>
      <img src="${lvlImg(n)}" alt="Уровень ${n}" draggable="false">
      <button class="iconbtn lvnav" data-lv="next" ${n < LEVELS.length ? '' : 'disabled'} aria-label="Следующий">${ic('right')}</button>
      ${got ? '' : `<span class="lvlock">${ic('star')}${L.xp} опыта</span>`}
    </div>
    <div class="lvinfo"><div class="kicker">Уровень ${n}${cur ? ' · сейчас' : got ? ' · пройден' : ''}</div><h3>${esc(L.name)}</h3><div class="muted">${esc(L.look)}</div>
      ${cur && x.next ? `<div class="lvneed">До уровня ${n + 1}: ${howMany(x.need)}</div>` : !got ? `<div class="lvneed">Осталось ${howMany(need)}</div>` : cur ? '<div class="lvneed">Максимальный уровень</div>' : ''}</div>
    <div class="lvstrip">${LEVELS.map((l, i) => `<button class="lvt ${i + 1 === n ? 'on' : ''} ${i + 1 <= x.level ? 'got' : ''}" data-lv="${i + 1}"><img src="${lvlImg(i + 1)}" alt="" loading="lazy"><span>${i + 1}</span></button>`).join('')}</div>
    <div class="lvxp"><span>${ic('dumbbell')}1 в зале <b>= 1</b></span><span>${ic('home')}4 дома <b>= 1</b></span><span>Опыт <b>${xpFmt(x.total)}</b></span></div>`;
}
on('levels', () => levelsSheet());
on('lvNext', () => { const x = xp(); levelsSheet(Math.min(LEVELS.length, x.level + 1)); });
// новый уровень — поздравляем один раз на устройстве (первый запуск просто запоминает текущий)
function checkLevelUp() {
  const x = xp(), seen = local.get('lvlSeen', null);
  if (seen == null || x.level < seen) { local.set('lvlSeen', x.level); return; }
  if (x.level === seen) return;
  local.set('lvlSeen', x.level);
  const L = LEVELS[x.level - 1];
  document.querySelector('.achpop')?.remove();
  const el = document.createElement('div');
  el.className = 'achpop lvup';
  el.innerHTML = `<img src="${lvlImg(x.level)}" alt=""><div><div class="achpop__k">Новый уровень ${x.level}</div><b>${esc(L.name)}</b><span>${esc(L.look)}</span></div>`;
  document.body.append(el);
  requestAnimationFrame(() => el.classList.add('in'));
  const hide = () => { el.classList.remove('in'); el.classList.add('out'); setTimeout(() => el.remove(), 400); };
  el.addEventListener('click', () => { hide(); levelsSheet(); });
  setTimeout(hide, 5000);
}

// ---------------- достижения ----------------
const ACH = [
  { id: 'weigh1', t: 'Первое взвешивание', d: 'Записал вес', ic: 'img/ui/man.webp', test: (c) => c.weights.length >= 1 },
  { id: 'home1', t: 'Начало положено', d: 'Первая домашняя тренировка', ic: 'img/ui/house.webp', test: (c) => c.homeDays >= 1 },
  { id: 'home7', t: 'Неделя дома', d: '7 дней подряд дома', ic: 'img/ui/fire.webp', test: (c) => c.st.home.best >= 7 },
  { id: 'home30', t: 'Месяц дома', d: '30 дней подряд дома', ic: 'img/ui/calendar.webp', test: (c) => c.st.home.best >= 30 },
  { id: 'push40', t: 'Сверх нормы', d: 'Больше 40 отжиманий за раз', ic: 'img/ui/biceps.webp', test: (c) => c.maxPush > 40 },
  { id: 'gym1', t: 'Первая в зале', d: 'Первая тренировка в зале', ic: 'img/ui/lifter.webp', test: (c) => c.gym >= 1 },
  { id: 'gym10', t: 'Десятка', d: '10 тренировок в зале', ic: 'img/ui/trophy.webp', test: (c) => c.gym >= 10 },
  { id: 'food7', t: 'Неделя в норме', d: '7 дней подряд в норме калорий', ic: 'img/dish/green_salad.webp', test: (c) => c.st.food.best >= 7 },
  { id: 'protein', t: 'Белковый день', d: 'Белок по норме за день', ic: 'img/dish/egg.webp', test: (c) => c.proteinDay },
  { id: 'steps10k', t: '10 000 шагов', d: 'За один день', ic: 'img/ui/cartwheel.webp', test: (c) => c.maxSteps >= 10000 },
  { id: 'minus1', t: 'Минус килограмм', d: 'Вес ниже стартового на 1 кг', ic: 'img/ui/wind.webp', test: (c) => c.weights.length >= 2 && c.weights[0].kg - c.weights[c.weights.length - 1].kg >= 1 },
  { id: 'goalW', t: 'Цель по весу', d: 'Достиг целевого веса', ic: 'img/ui/trophy.webp', test: (c) => c.weights.length >= 2 && c.weights[c.weights.length - 1].kg <= state.profile.goalMax },
];
function achCtx() {
  const t = targets();
  const days = [...new Set(live('diary').map((e) => e.date))];
  return {
    weights: weightSeries(), st: streaks(), gym: gymSessions().length,
    homeDays: live('daily').filter((r) => homeDone(r.date)).length,
    maxPush: Math.max(0, ...live('daily').map((r) => r.pushups || 0)),
    maxSteps: Math.max(0, ...live('daily').map((r) => r.steps || 0)),
    proteinDay: days.some((d) => dayTotals(d).p >= t.p),
  };
}
// Проверяем после каждой перерисовки главного экрана; новые — сохраняем в профиль и показываем
let checking = false;
export function checkAchievements() {
  checkLevelUp();
  if (checking) return; checking = true;
  setTimeout(() => {
    checking = false;
    const have = state.profile.ach || {}, c = achCtx();
    const fresh = ACH.filter((a) => !have[a.id] && a.test(c));
    if (fresh.length) {
      setObj('profile', { ach: { ...have, ...Object.fromEntries(fresh.map((a) => [a.id, today()])) } });
      const shelf = $('#achShelf'); if (shelf) shelf.outerHTML = achShelf();
    }
    // показываем только то, что ещё не видели на этом устройстве
    const seen = new Set(local.get('achSeen', []));
    const show = ACH.filter((a) => (state.profile.ach || {})[a.id] && !seen.has(a.id));
    if (!show.length) return;
    local.set('achSeen', [...seen, ...show.map((a) => a.id)]);
    achPopup(show);
  }, 400);
}
function achPopup(list) {
  document.querySelector('.achpop')?.remove();
  const one = list.length === 1 ? list[0] : null;
  const el = document.createElement('div');
  el.className = 'achpop';
  el.innerHTML = one
    ? `<img src="${one.ic}" alt=""><div><div class="achpop__k">Достижение</div><b>${esc(one.t)}</b><span>${esc(one.d)}</span></div>`
    : `<div class="achpop__stack">${list.slice(0, 4).map((a) => `<img src="${a.ic}" alt="">`).join('')}</div><div><div class="achpop__k">Новые достижения</div><b>${list.length} ${plural(list.length, 'достижение', 'достижения', 'достижений')}</b><span>${list.slice(0, 3).map((a) => esc(a.t)).join(' · ')}${list.length > 3 ? '…' : ''}</span></div>`;
  document.body.append(el);
  requestAnimationFrame(() => el.classList.add('in'));
  const hide = () => { el.classList.remove('in'); el.classList.add('out'); setTimeout(() => el.remove(), 400); };
  el.addEventListener('click', hide);
  setTimeout(hide, one ? 3600 : 5000);
}
function achShelf() {
  const have = state.profile.ach || {};
  const got = ACH.filter((a) => have[a.id]).sort((a, b) => have[b.id].localeCompare(have[a.id]));
  const rest = ACH.filter((a) => !have[a.id]);
  return `<div id="achShelf"><div class="sec"><h2>Достижения</h2><span class="muted num">${got.length} / ${ACH.length}</span></div>
    <div class="achs">${got.map((a) => `<button class="ach got" data-a="achInfo" data-id="${a.id}"><img src="${a.ic}" alt=""><span>${esc(a.t)}</span></button>`).join('')}
    ${rest.map((a) => `<button class="ach" data-a="achInfo" data-id="${a.id}"><img src="${a.ic}" alt=""><span>${esc(a.t)}</span></button>`).join('')}</div></div>`;
}
on('achInfo', (el) => {
  const a = ACH.find((x) => x.id === el.dataset.id); if (!a) return;
  const d = (state.profile.ach || {})[a.id];
  openSheet(`${sheetHead(a.t)}<div class="achsheet ${d ? 'got' : ''}"><img src="${a.ic}" alt=""><div><b>${esc(a.d)}</b><div class="muted small">${d ? 'Получено ' + dateShort(d) : 'Ещё не получено'}</div></div></div>`);
});

// ---------------- графики ----------------
function barChart(pts, goal) { // p.day — по тапу на столбик выбирается этот день
  const W = 320, H = 120, pb = 18, max = Math.max(goal || 0, ...pts.map((p) => p.y)) * 1.1 || 1;
  const bw = (W - 8) / pts.length;
  const Y = (v) => (H - pb) * (1 - v / max);
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" class="bars">
    ${goal ? `<line class="goal" x1="0" x2="${W}" y1="${Y(goal)}" y2="${Y(goal)}"/>` : ''}
    ${pts.map((p, i) => { const h = Math.max(p.y ? 3 : 0, (H - pb) - Y(p.y)); return `<rect class="bar ${p.cls || ''}" x="${4 + i * bw + bw * 0.18}" y="${(H - pb) - h}" width="${bw * 0.64}" height="${h}" rx="3" style="--i:${i}"/>
      <text class="axis-t" x="${4 + i * bw + bw / 2}" y="${H - 4}" text-anchor="middle">${esc(p.x)}</text>${p.day ? `<rect class="hit" data-a="stepsDay" data-day="${p.day}" x="${4 + i * bw}" y="0" width="${bw}" height="${H}"/>` : ''}`; }).join('')}
  </svg></div>`;
}
const ring = (pct, cls = '') => { const r = 26, c = 2 * Math.PI * r; return `<svg class="mring ${cls}" viewBox="0 0 64 64"><circle cx="32" cy="32" r="${r}" class="mring__bg"/><circle cx="32" cy="32" r="${r}" class="mring__fg" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - Math.min(1, pct))}"/></svg>`; };

// Шаги можно вписать задним числом (последние 14 дней). Выбор дня сам возвращается к «сегодня» через 10 минут.
let stepsPick = null;
function stepsDay() {
  const t = today();
  if (!stepsPick || Date.now() - stepsPick.at > 10 * 60e3 || stepsPick.d >= t || stepsPick.d < addDays(t, -13)) { stepsPick = null; return t; }
  return stepsPick.d;
}
const dayName = (d) => (d === today() ? 'сегодня' : d === addDays(today(), -1) ? 'вчера' : dateShort(d));

// ---------------- экран ----------------
export function renderMain() {
  const pr = state.profile, t = targets();
  const w = curWeight(), b = bmiOf(w), cat = bmiCat(b);
  const ws = weightSeries(), wt = weightTrend();
  const st = streaks(), x = xp();
  const stepsT = stepsOn(today());
  const start = ws[0]?.kg ?? w, goal = pr.goalMax;
  const wProg = start && goal && start > goal ? Math.max(0, Math.min(1, (start - w) / (start - goal))) : w <= goal ? 1 : 0;
  const delta = ws.length >= 2 ? ws[ws.length - 1].kg - ws[ws.length - 2].kg : null;
  const total = ws.length >= 2 ? ws[ws.length - 1].kg - ws[0].kg : null;
  const sk = (v, unit) => `<b class="num">${v}${unit ? `<small>${unit}</small>` : ''}</b>`;

  // 7 дней: калории, белок, шаги, тренировки
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(today(), -i - 1));
  const fed = last7.map((d) => dayTotals(d)).filter((d) => d.kcal > 0);
  const kAvg = fed.length ? fed.reduce((s, d) => s + d.kcal, 0) / fed.length : 0;
  const pAvg = fed.length ? fed.reduce((s, d) => s + d.p, 0) / fed.length : 0;
  const sAvg = avgSteps(7).avg;
  const homeN = Array.from({ length: 7 }, (_, i) => addDays(today(), -i)).filter(homeDone).length;
  const prog = [
    { l: 'Вес к цели', v: wProg, txt: `${Math.round(wProg * 100)} %`, c: 'lime' },
    { l: 'Калории, ср. 7 дн.', v: t.kcal ? kAvg / t.kcal : 0, txt: kAvg ? `${nf(kAvg)} / ${nf(t.kcal)}` : '—', c: 'orange', over: kAvg > t.kcal * FOOD_HI },
    { l: 'Белок, ср. 7 дн.', v: t.p ? pAvg / t.p : 0, txt: pAvg ? `${r0(pAvg)} / ${t.p} г` : '—', c: 'cyan' },
    { l: 'Шаги, ср. 7 дн.', v: sAvg / STEP_GOAL, txt: sAvg ? nf(sAvg) : '—', c: 'violet' },
    { l: 'Дома за неделю', v: homeN / 7, txt: `${homeN} из 7`, c: 'teal' },
  ];
  const goals = pr.goals?.length ? pr.goals : defaultGoals(t);

  // 14 дней шагов
  const sDays = Array.from({ length: 14 }, (_, i) => addDays(today(), i - 13));
  const sd = stepsDay(), stepsS = stepsOn(sd);
  const sPts = sDays.map((d) => ({ day: d, x: d === today() ? 'сег' : RU_DOW_S[dow(d)].toLowerCase(), y: stepsOn(d), cls: (stepsOn(d) >= STEP_GOAL ? 'ok' : '') + (d === today() ? ' now' : '') + (d === sd ? ' sel' : '') }));

  return `<div class="page main">
    <section class="mhero">
      <button class="mhero__lvl" data-a="levels"><span class="kicker">Ур. ${x.level}</span><div class="xpbar"><i style="width:${Math.round(x.pct * 100)}%"></i></div><span class="muted small num">${x.next ? `${xpFmt(x.total)} из ${x.next.xp}` : 'макс.'}</span></button>
      <div class="mhero__stage">
        <div class="hud hud--l">
          <button class="hudc" data-a="mWeightFocus">${sk(w ? fmt(w, 1) : '—', 'кг')}<em>вес</em></button>
          <div class="hudc ${cat?.c || ''}">${sk(b ? fmt(b, 1) : '—', '')}<em>ИМТ · ${cat ? cat.t.toLowerCase() : ''}</em></div>
        </div>
        <button class="avatar" data-a="levels" aria-label="Уровень ${x.level}: ${esc(LEVELS[x.level - 1].name)}">
          <img class="avatar__a" src="${lvlImg(x.level)}" alt="" draggable="false">
          <span class="avatar__floor"></span>
        </button>
        <div class="hud hud--r">
          <div class="hudc">${sk(pr.goalMax ? fmt(pr.goalMax, 1) : '—', 'кг')}<em>цель${pr.goalMin && pr.goalMin !== pr.goalMax ? ` от ${fmt(pr.goalMin, 1)}` : ''}</em></div>
          <button class="hudc" data-a="mStepsFocus">${sk(stepsT ? nf(stepsT) : '0', '')}<em>шаги</em></button>
        </div>
      </div>
      <div class="mhero__name"><b>${esc(LEVELS[x.level - 1].name)}</b>${x.next ? `<button class="btn sm" data-a="lvNext">${ic('star')}Что на ${x.level + 1} уровне</button>` : ''}</div>
    </section>

    <div class="streaks">
      ${[['home', 'Дома', 'дн.', 'img/ui/house.webp', 'home'], ['gym', 'Зал', 'нед.', 'img/ui/lifter.webp', 'fit'], ['food', 'Питание', 'дн.', 'img/dish/green_salad.webp', 'food']].map(([k, l, u, icn, tab]) => { const s = st[k]; return `<button class="strk ${s.cur ? 'live' : ''} ${s.todayOk ? 'done' : ''}" data-a="tab" data-tab="${tab}">
        <img src="${icn}" alt=""><b class="num">${s.cur}</b><span>${l} · ${u}</span><i class="strk__f">${ic('flame')}</i></button>`; }).join('')}
    </div>

    <div class="sec"><h2>Вес</h2>${wt.rate != null ? `<span class="muted small num">${wt.rate > 0 ? '+' : ''}${fmt(wt.rate, 2)} кг/нед</span>` : ''}</div>
    <div class="card mweight">
      <div class="row between" style="align-items:flex-end">
        <div><div class="mbig num">${w ? fmt(w, 1) : '—'}<small>кг</small></div>
          <div class="muted small">${delta != null ? `<span class="${delta <= 0 ? 'up' : 'down'}">${delta > 0 ? '+' : ''}${fmt(delta, 1)}</span> с прошлого раза` : 'Первое взвешивание'}${total != null ? ` · <span class="${total <= 0 ? 'up' : 'down'}">${total > 0 ? '+' : ''}${fmt(total, 1)}</span> всего` : ''}</div></div>
        <div class="row mwin"><input class="input num" id="mwIn" inputmode="decimal" placeholder="${w ? fmt(w, 1) : 'кг'}" autocomplete="off"><button class="btn pri" data-a="mWeight" aria-label="Записать вес">${ic('check')}</button></div>
      </div>
      <div class="wgoal"><div class="wgoal__bar"><i style="width:${wProg * 100}%"></i></div>
        <div class="row between small muted num"><span>${start ? fmt(start, 1) : ''}</span><span>цель ${fmt(goal, 1)} кг</span></div></div>
      ${ws.length >= 2 ? lineChart(ws.slice(-30).map((p) => ({ x: dateShort(p.date), y: p.kg, tip: `${dateShort(p.date)}: <b>${fmt(p.kg, 1)} кг</b>` })), { goal, h: 120 }) : ''}
    </div>

    <div class="sec"><h2>ИМТ</h2><span class="pill ${cat?.c || ''}">${cat ? cat.t : '—'}</span></div>
    <div class="card">
      <div class="row between"><div class="mbig num">${b ? fmt(b, 1) : '—'}</div><div class="muted small" style="text-align:right">${pr.height ? fmt(pr.height, 1) + ' см' : ''}<br>${w ? fmt(w, 1) + ' кг' : ''}</div></div>
      <div class="bmi"><div class="bmi__bar"><i class="u"></i><i class="n"></i><i class="o"></i><i class="b"></i></div>
        ${b ? `<span class="bmi__m" style="left:${Math.max(0, Math.min(100, (b - 15) / 20 * 100))}%"></span>` : ''}
        <div class="bmi__l num"><span>18,5</span><span>25</span><span>30</span></div></div>
    </div>

    <div class="sec"><h2>Шаги</h2><div class="seg sday">${[[addDays(today(), -1), 'Вчера'], [today(), 'Сегодня']].map(([d, l]) => `<button class="${sd === d ? 'on' : ''}" data-a="stepsDay" data-day="${d}">${l}</button>`).join('')}</div></div>
    <div class="card msteps">
      <div class="row" style="gap:14px">
        <div class="mring__w">${ring(stepsS / STEP_GOAL, 'violet')}<span class="num">${Math.round(stepsS / STEP_GOAL * 100)}%</span></div>
        <div class="grow"><div class="mbig num">${nf(stepsS)}</div><div class="muted small" id="stepsK">≈ ${nf(stepsKcal(stepsS, w, pr.height))} ккал на ходьбу</div><div class="muted small">${sd === today() ? `цель ${nf(STEP_GOAL)}` : `за ${dayName(sd)}${sd === addDays(today(), -1) ? '' : ', ' + RU_DOW_S[dow(sd)].toLowerCase()}`}</div></div>
      </div>
      <div class="row" style="gap:8px;margin-top:12px"><input class="input num grow" id="stepsIn" inputmode="numeric" placeholder="Шагов за ${dayName(sd)}" value="${stepsS || ''}" autocomplete="off"><button class="btn violet" data-a="saveSteps">${ic('check')}Сохранить</button></div>
      ${sPts.some((p) => p.y) ? barChart(sPts, STEP_GOAL) : ''}
    </div>

    <div class="sec"><h2>Цели</h2><button class="btn sm ghost" data-a="mGoals">${ic('edit')}</button></div>
    <div class="card mgoals">${goals.map((g) => `<div class="mgoal">${ic('target')}<span>${esc(g)}</span></div>`).join('')}</div>

    <div class="sec"><h2>Прогресс</h2></div>
    <div class="card mprog">${prog.map((p) => `<div class="mpr t-${p.c}"><div class="row between small"><span>${p.l}</span><b class="num ${p.over ? 'down' : ''}">${p.txt}</b></div><div class="mpr__bar"><i style="width:${Math.min(100, p.v * 100)}%"></i></div></div>`).join('')}</div>

    ${achShelf()}
  </div>`;
}
function defaultGoals(t) {
  const pr = state.profile;
  return [`Вес ${fmt(pr.goalMin, 1)}–${fmt(pr.goalMax, 1)} кг`, t.mode === 'cut' ? 'Сбросить жир и сохранить мышцы' : 'Набрать мышечную массу'];
}

// ---------------- действия ----------------
on('mWeight', () => {
  const v = parseFloat(($('#mwIn').value || '').replace(',', '.'));
  if (!v || v < 30 || v > 250) { toast('Введи вес в кг'); return; }
  const date = today();
  const ex = live('weights').find((x) => x.date === date);
  put('weights', { id: ex?.id || uid(), date, kg: v }, 'weights');
  setObj('profile', { weight: v });
  render(); toast('Вес записан');
});
on('mWeightFocus', () => { const i = $('#mwIn'); i?.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => i?.focus(), 350); });
on('stepsDay', (el) => { const d = el.dataset.day; stepsPick = d === today() ? null : { d, at: Date.now() }; render(); });
on('mStepsFocus', () => { stepsPick = null; render(); const i = $('#stepsIn'); i?.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => i?.focus(), 350); });
// шаги хранятся в той же дневной записи, что и домашние упражнения (d_<дата>.steps)
on('saveSteps', () => {
  const v = parseInt(($('#stepsIn').value || '').replace(/\D/g, ''), 10) || 0;
  if (v > 100000) { toast('Слишком много шагов'); return; }
  const d = stepsDay(), id = 'd_' + d, when = d === today() ? '' : ' за ' + dayName(d);
  put('daily', { ...(get('daily', id) || { id, date: d }), steps: v }, 'daily');
  if (stepsPick) stepsPick.at = Date.now();
  render(); toast(v ? 'Шаги записаны' + when : 'Шаги очищены' + when);
});
export function onStepsInput(inp) {
  const v = parseInt((inp.value || '').replace(/\D/g, ''), 10) || 0;
  const k = $('#stepsK'); if (k) k.textContent = `≈ ${nf(stepsKcal(v, curWeight(), state.profile.height))} ккал на ходьбу`;
}
on('mGoals', () => {
  const goals = state.profile.goals?.length ? state.profile.goals : defaultGoals(targets());
  openSheet(`${sheetHead('Цели')}
    <label class="field"><span>По одной в строке</span><textarea class="input" id="goalsIn" rows="6">${esc(goals.join('\n'))}</textarea></label>
    <div class="foot"><button class="btn pri" data-a="saveGoals">${ic('check')}Сохранить</button></div>`);
});
on('saveGoals', () => {
  const goals = $('#goalsIn').value.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 8);
  setObj('profile', { goals });
  closeSheet(); render();
});

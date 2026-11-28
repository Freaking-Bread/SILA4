// Тренировки: история, сравнение подходов, анализ прогресса (с учётом колебаний, разгрузок и смены интенсивности),
// офлайн-рекомендации по нагрузке, личные рекорды.
import { state, live } from './db.js';
import { PROGRAMS, ARCHIVE_PROGRAMS, programSets } from './program.js';
import { exInfo } from './exercises.js';

export const programById = (id) => PROGRAMS.find((p) => p.id === id) || ARCHIVE_PROGRAMS.find((p) => p.id === id) || live('homePrograms').find((p) => p.id === id);
export const allPrograms = () => [...PROGRAMS, ...live('homePrograms')];

export function programItems(p) {
  return p.blocks.flatMap((b) => b.items.map((it) => ({ ...it, block: b })));
}

// Для «чередовать неделями» — какое упражнение сегодня (по номеру недели), можно переключить вручную.
export function alternateIndex(date) {
  const d = new Date(date + 'T12:00:00');
  const onejan = new Date(d.getFullYear(), 0, 1);
  const week = Math.ceil(((d - onejan) / 864e5 + onejan.getDay() + 1) / 7);
  return week % 2;
}

const bw = () => state.profile.weight || 77.5;

// Сила подхода (оценка 1ПМ по Эпли) — сопоставимая величина для разных повторов.
export function setScore(set, kind) {
  if (!set || set.fail || !set.reps) return 0;
  const r = set.reps;
  if (kind === 'bw') return set.kg ? (bw() + set.kg) * (1 + r / 30) : r;
  if (kind === 'assist') return Math.max(5, bw() - (set.kg || 0)) * (1 + r / 30);
  if (!set.kg) return r * 0.5; // упражнение без веса — сравниваем повторы
  return set.kg * (1 + r / 30);
}

export function compareSet(cur, prev, kind) {
  if (!prev || !cur || cur.reps == null) return null;
  if (cur.fail) return 'down';
  const a = setScore(cur, kind), b = setScore(prev, kind);
  if (!b) return a ? 'up' : null;
  if (a > b * 1.005) return 'up';
  if (a < b * 0.995) return 'down';
  if (cur.bad && !prev.bad) return 'down';
  if (!cur.bad && prev.bad) return 'up';
  return 'same';
}

export function exMetric(sets, kind) {
  const valid = sets.filter((s) => s.reps);
  if (!valid.length) return null;
  const noLoad = kind === 'bw' && valid.every((s) => !s.kg);
  // для упражнений с собственным весом без отягощения сравниваем сумму повторов
  const best = noLoad ? valid.reduce((t, s) => t + (s.fail ? 0 : s.reps), 0) : Math.max(...valid.map((s) => setScore(s, kind)));
  const volume = valid.reduce((t, s) => t + s.reps * (kind === 'assist' ? Math.max(5, bw() - (s.kg || 0)) : (s.kg || (kind === 'bw' ? bw() : 0))), 0);
  const reps = valid.reduce((t, s) => t + s.reps, 0);
  const avgReps = reps / valid.length;
  return { best, volume, reps, avgReps, sets: valid.length };
}

// История упражнения: из сохранённых тренировок + исходная запись из программы (точка отсчёта).
export function exHistory(exId, { beforeId = null, includeProgram = true, programId = null } = {}) {
  const out = [];
  if (includeProgram) {
    // точка отсчёта — план из программы (той же тренировки, если она известна)
    const progs = programId && PROGRAMS.some((p) => p.id === programId) ? PROGRAMS.filter((p) => p.id === programId) : PROGRAMS;
    let added = false;
    for (const p of progs) for (const b of p.blocks) for (const it of b.items) {
      if (it.ex === exId && !added && programSets(it).length && (added = true)) out.push({ id: 'prog:' + p.id, date: '0000-00-00', sets: programSets(it), fromProgram: true, deload: false, intensity: 'normal' });
    }
  }
  const sessions = live('sessions').filter((s) => s.done || s.id === beforeId).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
  for (const s of sessions) {
    if (s.id === beforeId) break;
    const e = s.entries.find((x) => x.ex === exId);
    if (e && e.sets.some((x) => x.reps)) out.push({ id: s.id, date: s.date, sets: e.sets.filter((x) => x.reps), deload: s.deload, intensity: s.intensity || 'normal', survey: s.survey });
  }
  return out;
}

export function lastSets(exId, beforeId, programId = null) {
  const h = exHistory(exId, { beforeId, programId });
  return h.length ? h[h.length - 1] : null;
}

const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// Статус упражнения в текущей тренировке относительно своей истории.
// progress / stable / dip (обычное колебание) / regress (подтверждённый спад) / plateau / deload / light / intensity / new
export function exStatus(exId, curSets, session) {
  const kind = exInfo(exId).kind;
  const cur = exMetric(curSets, kind);
  if (!cur) return null;
  const hist = exHistory(exId, { beforeId: session.id, programId: session.programId }).filter((h) => !h.deload && h.intensity === 'normal');
  if (session.deload) return { code: 'deload', delta: null };
  if (!hist.length) return { code: 'new', delta: null };
  const metrics = hist.map((h) => exMetric(h.sets, kind)).filter(Boolean);
  const recent = metrics.slice(-3);
  const base = median(recent.map((m) => m.best));
  const delta = cur.best / base - 1;
  // шум: разброс между соседними тренировками, не меньше 2.5%
  const diffs = [];
  for (let i = 1; i < metrics.length; i++) diffs.push(Math.abs(metrics[i].best / metrics[i - 1].best - 1));
  const noise = Math.max(0.025, diffs.length >= 2 ? median(diffs) : 0.025);
  const baseReps = median(recent.map((m) => m.avgReps));
  const intensityShift = Math.abs(cur.avgReps - baseReps) / baseReps > 0.3;
  if (session.intensity === 'light') return { code: 'light', delta };
  if (delta > noise) return { code: 'progress', delta };
  if (delta < -noise) {
    if (intensityShift) return { code: 'intensity', delta };
    const prev = metrics[metrics.length - 1];
    const prevBelow = metrics.length >= 2 && prev.best < median(metrics.slice(-4, -1).map((m) => m.best)) * (1 - noise);
    const poorDay = session.survey && (session.survey.sleep <= 2 || session.survey.energy <= 2);
    if (prevBelow && !poorDay) return { code: 'regress', delta };
    return { code: 'dip', delta, poorDay };
  }
  if (metrics.length >= 3) {
    const bestEver = Math.max(...metrics.map((m) => m.best));
    const lastThree = [...metrics.slice(-2).map((m) => m.best), cur.best];
    if (Math.max(...lastThree) <= bestEver * 1.005 && metrics.length >= 4) return { code: 'plateau', delta };
  }
  return { code: 'stable', delta };
}

export const STATUS = {
  progress: { label: 'Прогресс', cls: 'up', icon: 'up' },
  stable: { label: 'Стабильно', cls: 'same', icon: 'flat' },
  dip: { label: 'Колебание', cls: 'warn', icon: 'wave' },
  regress: { label: 'Регресс', cls: 'down', icon: 'down' },
  plateau: { label: 'Плато', cls: 'warn', icon: 'flat' },
  deload: { label: 'Разгрузка', cls: 'info', icon: 'leaf' },
  light: { label: 'Лёгкая', cls: 'info', icon: 'leaf' },
  intensity: { label: 'Другая интенсивность', cls: 'info', icon: 'wave' },
  new: { label: 'Первая запись', cls: 'info', icon: 'star' },
};

// ---------- рекомендации после тренировки ----------
export function planItem(exId, programId) {
  const p = PROGRAMS.find((x) => x.id === programId);
  for (const pr of p ? [p] : PROGRAMS) for (const b of pr.blocks) for (const it of b.items) if (it.ex === exId) return it;
  return null;
}
function repRange(exId, programId) {
  const it = planItem(exId, programId);
  if (it?.range) return it.range;
  const top = it ? Math.max(0, ...programSets(it).map((s) => s.reps)) : 0;
  return [Math.max(1, (top || 12) - 2), top || 12];
}

export function adviseExercise(exId, sets, session) {
  const info = exInfo(exId);
  const kind = info.kind;
  const valid = sets.filter((s) => s.reps);
  if (!valid.length) return null;
  const sv = session.survey || {};
  const st = exStatus(exId, sets, session);
  const [lo, top] = repRange(exId, session.programId);
  const maxKg = Math.max(...valid.map((s) => s.kg || 0));
  const working = kind === 'kg' && maxKg > 0 ? valid.filter((s) => (s.kg || 0) >= maxKg * 0.85) : valid;
  const allTop = working.every((s) => s.reps >= top && !s.bad && !s.fail);
  const short = working.filter((s) => s.reps < lo || s.fail).length;
  const bad = working.some((s) => s.bad);
  const painHere = sv.pain && (sv.painEx || []).includes(exId);
  const step = info.step;
  const nextKg = (kg) => kind === 'assist' ? Math.max(0, kg - step) : kg + step;
  const workKg = kind === 'assist' ? Math.min(...working.map((s) => s.kg || 0)) : Math.max(...working.map((s) => s.kg || 0));

  if (painHere) return { act: 'reduce', text: 'Был дискомфорт — снизь вес на 10–20% и проверь технику. Если боль повторится, замени упражнение.' };
  if (session.deload) return { act: 'keep', text: 'Разгрузочная тренировка — в следующий раз возвращайся к рабочим весам.' };
  if (st?.code === 'regress' && (sv.sleep <= 2 || sv.energy <= 2 || sv.soreness >= 4))
    return { act: 'reduce', text: 'Спад второй раз подряд на фоне плохого восстановления. Следующую тренировку сделай на 10% легче, подтяни сон и еду.' };
  if (st?.code === 'regress') return { act: 'keep', text: 'Результат ниже обычного уже второй раз. Оставь вес, сфокусируйся на чистых повторах; если спад продолжится — нужна разгрузочная неделя.' };
  if (kind === 'bw' && !maxKg) {
    if (allTop && (sv.rpe || 8) <= 8) return { act: 'increase', text: `Все подходы на ${top}+ — добавляй по 1–2 повтора${top >= 15 ? ' или небольшой вес' : ''}.` };
    return { act: 'keep', text: 'Держи объём, добивай повторы до целевых.' };
  }
  if (allTop && (sv.rpe || 8) <= 8) {
    return { act: 'increase', text: kind === 'assist'
      ? `Все рабочие подходы по ${top} — уменьши помощь до ${fmt(nextKg(workKg))} кг.`
      : `Все рабочие подходы по ${top} — в следующий раз ${fmt(nextKg(workKg))} кг.` };
  }
  if (allTop) return { act: 'keep', text: 'Повторы выполнены, но было тяжело. Закрепи этот вес ещё на одну тренировку.' };
  if (bad) return { act: 'keep', text: 'Были «тухлые» повторы — оставь вес и сделай все повторы чисто.' };
  if (short >= Math.ceil(working.length / 2)) return { act: 'keep', text: `Не добрал повторы в ${short} подход(ах) — оставь вес, цель: ${top} повторов во всех подходах.` };
  return { act: 'keep', text: `Почти готово к прибавке — добери повторы до ${top} во всех рабочих подходах.` };
}
const fmt = (x) => (Math.round(x * 10) / 10).toString().replace('.', ',');

export function sessionAdvice(session, { proteinAvg = null, proteinTarget = null, weightRate = null } = {}) {
  const per = [];
  for (const e of session.entries) {
    const a = adviseExercise(e.ex, e.sets, session);
    if (a) per.push({ ex: e.ex, name: e.name, status: exStatus(e.ex, e.sets, session), ...a });
  }
  const sv = session.survey || {};
  const general = [];
  const counts = per.reduce((m, x) => { const c = x.status?.code; m[c] = (m[c] || 0) + 1; return m; }, {});
  const total = per.length || 1;
  if ((counts.progress || 0) / total >= 0.5) general.push({ tone: 'up', text: 'Сильная тренировка: больше половины упражнений с прогрессом. Курс верный.' });
  if ((counts.regress || 0) >= 2) general.push({ tone: 'down', text: 'Несколько упражнений просели повторно — признак накопленной усталости. Запланируй разгрузочную неделю (−40% объёма, те же упражнения).' });
  if ((counts.plateau || 0) >= 3) general.push({ tone: 'warn', text: 'Плато в нескольких упражнениях. Помогает смена диапазона повторов (например, 6–8 тяжёлых вместо 12) на 3–4 недели.' });
  if (sv.sleep && sv.sleep <= 2) general.push({ tone: 'warn', text: 'Плохой сон напрямую режет силу и восстановление. Цель — 7–9 часов.' });
  if (sv.energy && sv.energy <= 2 && proteinAvg != null && proteinTarget && proteinAvg < proteinTarget * 0.85)
    general.push({ tone: 'warn', text: `Мало энергии и белка: в среднем ${Math.round(proteinAvg)} г за 3 дня при цели ${proteinTarget} г.` });
  else if (proteinAvg != null && proteinTarget && proteinAvg < proteinTarget * 0.85)
    general.push({ tone: 'warn', text: `Белка в среднем ${Math.round(proteinAvg)} г/день при цели ${proteinTarget} г — для роста мышц на дефиците этого мало.` });
  if (weightRate != null && weightRate < -0.8) general.push({ tone: 'warn', text: `Вес уходит быстро (${weightRate.toFixed(2).replace('.', ',')} кг/нед). На таком темпе теряются мышцы — добавь 150–200 ккал.` });
  if (sv.soreness >= 4) general.push({ tone: 'info', text: 'Сильная крепатура — лёгкая кардио-прогулка и растяжка завтра ускорят восстановление.' });
  const lastDeload = live('sessions').filter((s) => s.deload && s.done).map((s) => s.date).sort().pop();
  const weeksSince = lastDeload ? (Date.now() - new Date(lastDeload)) / 6048e5 : null;
  const doneCount = live('sessions').filter((s) => s.done && s.kind !== 'home').length;
  if ((weeksSince == null && doneCount >= 18) || (weeksSince != null && weeksSince > 7))
    general.push({ tone: 'info', text: 'Больше 6–8 недель без разгрузки. Если чувствуешь усталость — пора сделать лёгкую неделю.' });
  if (!general.length) general.push({ tone: 'same', text: 'Ровная тренировка. Продолжай по плану и следи за повторами.' });
  return { per, general };
}

// ---------- рекорды ----------
export function records() {
  const map = new Map();
  for (const s of live('sessions').filter((x) => x.done)) {
    for (const e of s.entries) {
      const kind = exInfo(e.ex).kind;
      for (const set of e.sets) {
        if (!set.reps || set.fail) continue;
        const r = map.get(e.ex) || { ex: e.ex, name: e.name, bestScore: 0, maxKg: null, maxReps: 0 };
        const sc = setScore(set, kind);
        if (sc > r.bestScore) { r.bestScore = sc; r.bestSet = set; r.date = s.date; }
        if (set.kg != null) {
          const better = kind === 'assist' ? (r.maxKg == null || set.kg < r.maxKg) : (r.maxKg == null || set.kg > r.maxKg);
          if (better) { r.maxKg = set.kg; r.maxKgReps = set.reps; r.maxKgDate = s.date; }
        }
        if (set.reps > r.maxReps) r.maxReps = set.reps;
        map.set(e.ex, r);
      }
    }
  }
  return [...map.values()];
}

export function seriesFor(exId) {
  const kind = exInfo(exId).kind;
  return exHistory(exId, { includeProgram: false }).map((h) => ({ date: h.date, deload: h.deload, ...exMetric(h.sets, kind) })).filter((x) => x.best);
}

export function sessionVolume(s) {
  return s.entries.reduce((t, e) => t + (exMetric(e.sets, exInfo(e.ex).kind)?.volume || 0), 0);
}

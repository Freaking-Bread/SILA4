// Программы тренировок. parseLine() достаёт из строк повторы и вес.

export const DAYS_RU = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

// Программа v2 (с 2026-11-28). Строки — стартовые цели в формате «повторы x вес»,
// посчитаны от последних результатов из заметок. warm: 1 — первая строка это подводящий подход.
// range — рабочий диапазон повторов: когда во всех рабочих подходах верх диапазона — прибавляй вес.
export const PROGRAMS = [
  {
    id: 'p1', kind: 'gym', num: 1, title: 'Тренировка #1', focus: 'Грудь + Спина + Бицепс', day: 2,
    blocks: [
      { n: '1)', type: 'single', color: '#C8642A', items: [
        { ex: 'bench', name: 'Жим штанги', warm: 1, range: [8, 12], lines: ['10 x 50 кг', '10 x 62.5 кг', '10 x 62.5 кг', '8 x 62.5 кг'] }] },
      { n: '2)', type: 'single', color: '#8E5BD6', items: [
        { ex: 'pulldown_close', name: 'Тяга верхнего блока узким хватом', warm: 1, range: [8, 12], lines: ['10 x 40 кг', '10 x 45 кг', '10 x 45 кг', '10 x 45 кг'] }] },
      { n: '3)', type: 'single', color: '#2FA35A', items: [
        { ex: 'bb_curl', name: 'Гриф на бицепс', range: [10, 12], lines: ['10 x 22.5 кг', '10 x 22.5 кг', '10 x 22.5 кг'] }] },
      { n: '4)', type: 'single', color: '#2FC4DA', items: [
        { ex: 'incline_db', name: 'Жим гантелей на наклонной скамье', range: [8, 12], lines: ['10 x 20 кг', '10 x 20 кг', '8 x 20 кг'] }] },
      { n: '5)', type: 'single', color: null, items: [
        { ex: 'cable_row', name: 'Тяга нижнего блока', range: [10, 12], lines: ['12 x 40 кг', '12 x 40 кг', '10 x 40 кг'] }] },
      { n: '6)', type: 'superset', label: 'SUPERSET', color: '#B3B320', items: [
        { ex: 'leg_ext', name: 'Тренажер разгиб ног', range: [12, 15], lines: ['12 x 45 кг', '12 x 45 кг', '11 x 45 кг'] },
        { ex: 'leg_curl', name: 'Тренажер сгиб ног сидя', range: [10, 12], lines: ['10 x 50 кг', '10 x 50 кг', '10 x 50 кг'] }] },
      { n: '7)', type: 'superset', label: 'SUPERSET', color: '#E62E9A', items: [
        { ex: 'lateral', name: 'Развод тренажер', range: [10, 15], lines: ['12 x 7.5 кг', '12 x 7.5 кг', '10 x 7.5 кг', '10 x 7.5 кг'] },
        { ex: 'db_overhead', name: 'Гиря за спину', range: [10, 12], lines: ['12 x 14 кг', '12 x 14 кг', '10 x 14 кг'] }] },
    ],
  },
  {
    id: 'p2', kind: 'gym', num: 2, title: 'Тренировка #2', focus: 'Ноги + Плечи', day: 4,
    blocks: [
      { n: '1)', type: 'alternate', label: 'ЧЕРЕДОВАТЬ НЕДЕЛЯМИ', color: '#8E5BD6', items: [
        { ex: 'hack', name: 'Гакк-приседания', warm: 1, range: [8, 12], lines: ['10', '12', '12', '12'] },
        { ex: 'leg_press', name: 'LEG-Press', warm: 1, range: [8, 12], lines: ['10 x 90 кг', '10 x 109 кг', '10 x 109 кг', '8 x 109 кг'] }] },
      { n: '2)', type: 'single', color: '#C8642A', items: [
        { ex: 'lunges', name: 'Шаги с гантелями', range: [16, 16], lines: ['16 x 4 кг', '16 x 6 кг', '16 x 6 кг'] }] },
      { n: '3)', type: 'superset', label: 'SUPERSET', color: '#B3B320', items: [
        { ex: 'leg_ext', name: 'Тренажер разгиб ног', range: [12, 15], lines: ['12 x 45 кг', '12 x 45 кг', '11 x 45 кг'] },
        { ex: 'leg_curl', name: 'Тренажер сгиб ног сидя', range: [10, 12], lines: ['10 x 50 кг', '10 x 50 кг', '10 x 50 кг'] }] },
      { n: '4)', type: 'superset', label: 'SUPERSET', color: '#E8262B', items: [
        { ex: 'adductor', name: 'Тренажер для аддукции', range: [12, 15], lines: ['12 x 30 кг', '12 x 30 кг', '12 x 30 кг'] },
        { ex: 'abductor', name: 'Тренажер для абдукции', range: [12, 15], lines: ['12 x 25 кг', '12 x 25 кг', '12 x 25 кг'] }] },
      { n: '5)', type: 'single', color: null, items: [
        { ex: 'calves', perSide: true, name: 'Икры', range: [12, 15], lines: ['12 x 50 кг', '12 x 50 кг', '12 x 50 кг'] }] },
      { n: '6)', type: 'single', color: '#2FA35A', items: [
        { ex: 'db_press', name: 'Армейский жим', warm: 1, range: [8, 12], lines: ['10 x 12 кг', '10 x 16 кг', '10 x 16 кг', '8 x 16 кг'] }] },
      { n: '7)', type: 'superset', label: 'SUPERSET', color: '#E62E9A', items: [
        { ex: 'lateral', name: 'Развод тренажер', range: [10, 15], lines: ['12 x 7.5 кг', '12 x 7.5 кг', '10 x 7.5 кг'] },
        { ex: 'hammer_curl', perSide: true, name: 'Молоточки', range: [10, 12], lines: ['12 x 8 кг', '12 x 8 кг', '12 x 8 кг'] }] },
    ],
  },
  {
    id: 'p3', kind: 'gym', num: 3, title: 'Тренировка #3', focus: 'Спина + Грудь + Руки', day: 6,
    blocks: [
      { n: '1)', type: 'single', color: '#C8642A', items: [
        { ex: 'dips', name: 'Брусья', range: [20, 20], note: 'каждый подход на максимум, до 20', lines: ['15', '15', '15', '15'] }] },
      { n: '2)', type: 'single', color: '#8E5BD6', items: [
        { ex: 'pullup_free', name: 'Подтягивания без помощи', range: [1, 8], note: 'один подход на максимум', lines: ['максимум'] },
        { ex: 'pullup', name: 'Подтягивания в гравитроне', range: [8, 12], lines: ['12 x 25 кг помощь', '12 x 25 кг помощь', '10 x 25 кг помощь'] }] },
      { n: '3)', type: 'single', color: '#2FA35A', items: [
        { ex: 'chest_press', name: 'Жим от груди в тренажере сидя', range: [8, 12], lines: ['10 x +30 кг', '10 x +30 кг', '10 x +30 кг'] }] },
      { n: '4)', type: 'single', color: null, items: [
        { ex: 'hammer_row', perSide: true, name: 'Хаммер', range: [10, 12], lines: ['12 x 20 кг', '12 x 20 кг', '10 x 20 кг'] }] },
      { n: '5)', type: 'alternate', label: 'ЧЕРЕДОВАТЬ НЕДЕЛЯМИ', color: '#2FC4DA', items: [
        { ex: 'hyper', name: 'Гипер-экстензия', range: [12, 12], lines: ['12 x 2.5 кг', '12 x 5 кг', '12 x 5 кг'] },
        { ex: 'leg_curl', name: 'Тренажер сгиб ног сидя', range: [10, 12], lines: ['10 x 50 кг', '10 x 50 кг', '10 x 50 кг'] }] },
      { n: '6)', type: 'superset', label: 'SUPERSET', color: '#B3B320', items: [
        { ex: 'pec_deck', name: 'Бабочка', range: [10, 12], lines: ['12 x 45 кг', '12 x 45 кг', '10 x 45 кг'] },
        { ex: 'rev_fly', name: 'Бабочка reversed', range: [12, 15], lines: ['12 x 18 кг', '12 x 18 кг', '12 x 18 кг', '10 x 18 кг'] }] },
      { n: '7)', type: 'superset', label: 'SUPERSET', color: '#E8262B', items: [
        { ex: 'incline_curl', name: 'Подъём гантелей на бицепс на наклонной скамье', range: [10, 12], lines: ['10 x 8 кг', '10 x 8 кг', '10 x 8 кг'] },
        { ex: 'french', name: 'Французский жим', range: [10, 12], lines: ['12 x 5 кг', '10 x 6 кг', '10 x 6 кг'] }] },
      { n: '8)', type: 'superset', label: 'SUPERSET', color: '#E62E9A', items: [
        { ex: 'lateral', name: 'Развод тренажер', range: [10, 15], lines: ['12 x 7.5 кг', '12 x 7.5 кг', '10 x 7.5 кг', '10 x 7.5 кг'] },
        { ex: 'pushdown', name: 'Кроссовер на трицепс', range: [10, 12], lines: ['12 x 18 кг', '12 x 18 кг', '10 x 18 кг'] }] },
    ],
  },
];

// Домашние упражнения — каждый день; отжимания во вторник и субботу пропускаются.
export const HOME_DAILY = [
  { id: 'pushups', ex: 'pushup', name: 'Отжимания', target: 35, unit: 'раз', skipDays: [2, 6],
    note: 'Одним подходом утром. Локти под 45–60° к корпусу, можно чередовать с широкой постановкой. Во вторник и субботу пропускать — в эти дни грудь работает в зале.' },
  { id: 'abs', ex: 'crunch', name: 'Пресс', target: 5, unit: 'мин', skipDays: [],
    note: '5 минут каждый день.' },
];

// Старая программа (v1) — дословно из заметок «Gym». Нужна, чтобы открывались прошлые тренировки.
export const ARCHIVE_PROGRAMS = [
  {
    id: 'w1', kind: 'gym', num: 1, title: 'Тренировка #1', focus: 'Грудь + Спина', day: 2,
    blocks: [
      { n: '1)', type: 'single', color: '#C8642A', items: [
        { ex: 'bench', name: 'Жим штанги', lines: ['12 x Пустой гриф (20кг)', '12 x 40 кг', '12 x 50 кг', '12 x 60 кг', '13 x 60 кг'] }] },
      { n: '2)', type: 'single', color: '#8E5BD6', items: [
        { ex: 'pullup', name: 'Подтягивания', lines: ['12 x 25 кг помощь', '12 x 25 кг помощь', '12 x 25 кг помощь', '10 x 25 кг помощь'] }] },
      { n: '3)', type: 'single', color: '#2FA35A', items: [
        { ex: 'chest_press', name: 'Жим от груди в тренажере сидя', lines: ['12 x +15 кг', '12 x +25 кг', '12 x +25 кг', '12 x +30 кг'] }] },
      { n: '4)', type: 'single', color: null, items: [
        { ex: 'pulldown_close', name: 'Тяга верхнего блока узким хватом', lines: ['12 x 40 кг', '12 x 45 кг', '10 x 45 кг', '10 x 45 кг'] }] },
      { n: '5)', type: 'single', color: '#D0303A', items: [
        { ex: 'crossover', name: 'Тренажер кроссовер на грудь', lines: ['12 x 15 кг', '12 x 15 кг', '10 x 15 кг', '8 x 15 кг'] }] },
      { n: '6)', type: 'single', color: '#C9D12A', items: [
        { ex: 'crunch', name: 'Пресс', lines: ['12 x 0 кг', '12 x 0 кг', '10 x 0 кг', '8 x 0 кг'] }] },
    ],
  },
  {
    id: 'w2', kind: 'gym', num: 2, title: 'Тренировка #2', focus: 'Ноги + Фулбади', day: 4,
    blocks: [
      { n: '1)', type: 'single', color: '#C8642A', items: [
        { ex: 'lunges', name: 'Шаги с гантелями', lines: ['16 x 0 кг', '16 x 4 кг', '16 x 6 кг', '16 x не смог'] }] },
      { n: '2)', type: 'alternate', label: 'ЧЕРЕДОВАТЬ НЕДЕЛЯМИ', color: '#8E5BD6', items: [
        { ex: 'hack', name: 'Гакк-приседания', lines: ['15', '15', '15'] },
        { ex: 'leg_press', name: 'LEG-Press', lines: ['12 x 101 кг', '10 x 109 кг', '8 x 109 кг'] }] },
      { n: '3)', type: 'superset', label: 'SUPERSET', color: '#B3B320', items: [
        { ex: 'leg_ext', name: 'Тренажер разгиб ног', lines: ['12 x 40 кг', '12 x 40 кг', '12 x 45 кг', '11 x 45 кг'] },
        { ex: 'leg_curl', name: 'Тренажер сгиб ног', lines: ['12 x 45 кг', '12 x 45 кг', '12 x 45 кг', '12 x 45 кг'] }] },
      { n: '4)', type: 'superset', label: 'SUPERSET', color: '#E8262B', items: [
        { ex: 'adductor', name: 'Тренажер для аддукции', lines: ['12 x 25 кг', '12 x 25 кг', '12 x 30 кг'] },
        { ex: 'abductor', name: 'Параллельно Тренажер для абдукции', lines: ['12 x 20 кг', '12 x 20 кг', '12 x 25 кг'] }] },
      { n: '5)', type: 'single', color: null, items: [
        { ex: 'calves', perSide: true, name: 'Икры', lines: ['12 x 50 кг', '12 x 50 кг, 12 x 50 кг'] }] },
      { n: '6)', type: 'superset', label: 'SUPERSET', color: '#1F8A2E', items: [
        { ex: 'db_overhead', name: 'Гиря за спину', lines: ['12 x 10 кг', '12 x 12 кг', '12 x 14 кг'] },
        { ex: 'bb_curl', name: 'Гриф на бицепс', lines: ['12 x 17.5 кг', '12 x 20 кг', '12 x 20 кг'] }] },
      { n: '7)', type: 'superset', label: 'SUPERSET', color: null, items: [
        { ex: 'db_press', name: 'Армейский жим', lines: ['12 x 14 кг', '12 x 14 кг', '12 x 14 кг'] },
        { ex: 'hammer_curl', perSide: true, name: 'Молоточки', lines: ['12 x 7 кг', '12 x 8 кг, 12 x 8 кг'] }] },
      { n: '8)', type: 'superset', label: 'SUPERSET', color: '#E62E9A', items: [
        { ex: 'lateral', name: 'Развод тренажер', lines: ['12 x 5 кг', '12 x 7.5 кг', '9 x 7.5 кг'] },
        { ex: 'pushdown', name: 'Кроссовер на трицепс', lines: ['12 x 18 кг', '12 x 23 кг', '5 x 20 кг'] }] },
    ],
  },
  {
    id: 'w3', kind: 'gym', num: 3, title: 'Тренировка #3', focus: 'Грудь + Спина', day: 6,
    blocks: [
      { n: '1)', type: 'single', color: '#C8642A', items: [
        { ex: 'dips', name: 'Брусья', lines: ['12', '12', '15', '20'] }] },
      { n: '2)', type: 'single', color: '#8E5BD6', items: [
        { ex: 'pulldown_wide', name: 'Тяга верхнего блока', lines: ['12 x 35 кг', '12 x 35 кг', '12 x 35 кг', '12 x 40 кг'] }] },
      { n: '3)', type: 'single', color: '#2FA35A', items: [
        { ex: 'french', name: 'Французский жим', lines: ['12 x 5 кг', '12 тухлых x 6 кг', '12 тухлых x 6 кг', '8 x 6 кг'] }] },
      { n: '4)', type: 'alternate', label: 'Чередовать неделями:', color: '#2FC4DA', items: [
        { ex: 'hammer_row', perSide: true, name: 'Хаммер', lines: ['12 x 15 кг, 12 x 15 кг', '12 x 20, 12 x 20 кг', '12 x 20 кг, 12 x 20 кг', '12 тухлых x 20 кг, 12 тухлых x 20 кг'] },
        { ex: 'hyper', name: 'Гипер-экстензия', lines: ['12 x 0 кг', '12 x 2.5 кг', '12 x 2.5 кг', '12 x 5 кг'] }] },
      { n: '5)', type: 'single', color: null, items: [
        { ex: 'cable_row', name: 'Тяга нижнего блока', lines: ['12 x 35 кг', '12 x 35 кг', '12 x 40 кг', '12 x 35 кг'] }] },
      { n: '6)', type: 'superset', label: 'SUPERSET', color: '#B3B320', items: [
        { ex: 'pec_deck', name: 'Бабочка', lines: ['12 x 39 кг', '12 x 39 кг', '12 x 45 кг', '12 x 45 кг'] },
        { ex: 'rev_fly', name: 'Бабочка reversed', lines: ['12 x 11 кг', '12 x 18 кг', '12 x 18 кг'] }] },
    ],
    after: 'БЕГ',
  },
];

// Беговая схема — из таблицы в конце тренировки #3.
export const RUN_PLANS = [
  {
    id: 'r1', title: 'Интервальный бег', min: 10,
    rows: [
      { from: 0, to: 1, act: 'Ходьба (разгон)', speed: '5.0–5.5', incline: '1%', run: false },
      { from: 1, to: 3, act: 'Лёгкий бег', speed: '8.5–9.5', incline: '1%', run: true },
      { from: 3, to: 4, act: 'Восстановление (ходьба)', speed: '5.5', incline: '4%', run: false },
      { from: 4, to: 6, act: 'Бег чуть интенсивнее', speed: '10.0–10.5', incline: '1%', run: true },
      { from: 6, to: 7, act: 'Медленная ходьба', speed: '5.5', incline: '5%', run: false },
      { from: 7, to: 9, act: 'Финальный отрезок — умеренный бег', speed: '9.0–10.0', incline: '2%', run: true },
      { from: 9, to: 10, act: 'Заминка', speed: '5.0', incline: '0%', run: false },
    ],
  },
];

// Разбор строки подхода: «12 x 40 кг», «12 тухлых x 6 кг», «12 x 25 кг помощь», «15», «16 x не смог»,
// «12 x 20, 12 x 20 кг» (два подхода в строке).
export function parseLine(line) {
  return line.split(/,\s*/).map(parseSet).filter(Boolean);
}

export function parseSet(s) {
  const m = s.trim().match(/^(\d+)\s*(тухл\S*)?\s*(?:[xх×]\s*(.*))?$/i);
  if (!m) return null;
  const set = { reps: +m[1], kg: null, bad: !!m[2], fail: false };
  const rest = (m[3] || '').trim();
  if (/не смог/i.test(rest)) { set.fail = true; return set; }
  const kg = rest.match(/(\d+(?:[.,]\d+)?)\s*кг/i) || rest.match(/^\+?(\d+(?:[.,]\d+)?)$/);
  if (kg) set.kg = parseFloat(kg[1].replace(',', '.'));
  return set;
}

// «12 x 20, 12 x 20 кг» у упражнений perSide — один подход на каждую руку/ногу
export function programSets(item) {
  return item.perSide ? item.lines.map((l) => parseLine(l)[0]).filter(Boolean) : item.lines.flatMap(parseLine);
}

export function allProgramExercises() {
  const out = [];
  for (const p of PROGRAMS) for (const b of p.blocks) for (const it of b.items) out.push({ ...it, program: p.id });
  return out;
}

// Схема мышц (вид спереди и сзади). Основные мышцы подсвечиваются ярко, вспомогательные — приглушённо.

const FRONT_SIDE = [ // левая половина фигуры (зеркалится)
  ['traps', 'M41 25 L49 23 L49 30 L37 31 Z'],
  ['delt_f', 'M37 31 C31 30 27 33 27 39 C28 43 31 44 34 43 C35 39 36 35 37 31 Z'],
  ['delt_s', 'M27 33 C23 35 22 40 23 45 L27 44 C26 40 26 36 27 33 Z'],
  ['chest', 'M37.5 32 L49 31 L49 49 C44 51 39 50 35.5 46 C34.5 41 35.5 36 37.5 32 Z'],
  ['biceps', 'M25 46 C22 50 22 57 24 62 C27 63 30 61 30 57 C31 52 30 48 28 45 Z'],
  ['forearm', 'M23 64 C20 70 18 78 18 86 L22 87 C25 80 28 72 29 64 Z'],
  ['obliques', 'M37 51 C36 58 37 68 39 78 L43 79 L43 53 Z'],
  ['abductors', 'M36 82 C33 87 32 94 33 100 L37 98 C37 92 38 87 40 83 Z'],
  ['quads', 'M38 86 C34 96 34 112 36 126 C39 132 44 132 46 126 C47 114 47 100 46 90 C44 87 41 85 38 86 Z'],
  ['adductors', 'M46 88 L49 86 L49 108 C48 112 47 113 46 112 Z'],
  ['calves', 'M37 140 C35 150 36 162 39 172 L42 172 C43 162 43 150 41 140 Z'],
];
const FRONT_CENTER = [
  ['abs', 'M44 52 L56 52 L56.5 80 C54 83 46 83 43.5 80 Z'],
];
const FRONT_NEUTRAL = 'M50 3 C44 3 41 8 41 14 C41 20 44 24 50 24 C56 24 59 20 59 14 C59 8 56 3 50 3 Z ' +
  'M18 88 L22 88 L21 95 L17 95 Z M78 88 L82 88 L83 95 L79 95 Z ' +
  'M38 174 L43 174 L44 182 L35 182 Z M57 174 L62 174 L65 182 L56 182 Z ' +
  'M42 128 L46 128 L45 138 L41 138 Z M54 128 L58 128 L59 138 L55 138 Z';

const BACK_SIDE = [
  ['traps', 'M50 22 L50 46 L44 38 L37 31 L44 27 Z'],
  ['delt_r', 'M37 31 C31 30 27 33 27 39 C28 43 31 44 34 43 C35 39 36 35 37 31 Z'],
  ['delt_s', 'M27 33 C23 35 22 40 23 45 L27 44 C26 40 26 36 27 33 Z'],
  ['triceps', 'M25 46 C22 50 22 57 24 62 C27 63 30 61 30 57 C31 52 30 48 28 45 Z'],
  ['forearm', 'M23 64 C20 70 18 78 18 86 L22 87 C25 80 28 72 29 64 Z'],
  ['lats', 'M36 40 C35 50 36 60 40 70 L46 66 C46 58 45 50 43 43 Z'],
  ['midback', 'M43 37 L49 45 L49 58 L45 56 C45 50 44 43 43 37 Z'],
  ['abductors', 'M37 76 C35 79 34 83 35 86 L41 80 Z'],
  ['glutes', 'M38 80 C34 86 35 96 40 100 C45 102 49 100 49 96 L49 80 C45 77 41 77 38 80 Z'],
  ['hams', 'M38 103 C35 112 36 122 38 130 L46 130 C47 120 47 110 47 103 C44 101 41 101 38 103 Z'],
  ['adductors', 'M47 104 L49 102 L49 118 L47 120 Z'],
  ['calves', 'M37 138 C34 146 35 156 38 164 C41 166 44 164 45 158 C46 150 45 143 43 138 Z'],
];
const BACK_CENTER = [
  ['lowback', 'M45 60 L55 60 L56 76 L44 76 Z'],
];
const BACK_NEUTRAL = 'M50 3 C44 3 41 8 41 14 C41 20 44 24 50 24 C56 24 59 20 59 14 C59 8 56 3 50 3 Z ' +
  'M18 88 L22 88 L21 95 L17 95 Z M78 88 L82 88 L83 95 L79 95 Z ' +
  'M38 166 L44 166 L44 182 L36 182 Z M56 166 L62 166 L64 182 L56 182 Z';

function fill(id, pri, sec) {
  if (pri.includes(id)) return 'class="m m--p"';
  if (sec.includes(id)) return 'class="m m--s"';
  return 'class="m"';
}

function figure(side, center, neutral, pri, sec, dx, label) {
  const half = side.map(([id, d]) => `<path ${fill(id, pri, sec)} d="${d}"/>`).join('');
  return `<g transform="translate(${dx} 0)">
    <path class="m-n" d="${neutral}"/>
    <g>${half}</g>
    <g transform="translate(100 0) scale(-1 1)">${half}</g>
    ${center.map(([id, d]) => `<path ${fill(id, pri, sec)} d="${d}"/>`).join('')}
    <text x="50" y="196" class="m-l">${label}</text>
  </g>`;
}

export function muscleMap(pri = [], sec = []) {
  return `<svg class="muscles" viewBox="0 0 210 202" role="img" aria-label="Работающие мышцы">
    ${figure(FRONT_SIDE, FRONT_CENTER, FRONT_NEUTRAL, pri, sec, 0, 'спереди')}
    ${figure(BACK_SIDE, BACK_CENTER, BACK_NEUTRAL, pri, sec, 110, 'сзади')}
  </svg>`;
}

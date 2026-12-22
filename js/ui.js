// Общие помощники интерфейса: экранирование, иконки, шторка, тосты, графики, сжатие фото.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const ic = (name, cls = '') => `<svg class="${cls}"><use href="#i-${name}"/></svg>`;
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const fmt = (x, d = 1) => x == null || isNaN(x) ? '—' : (Math.round(x * 10 ** d) / 10 ** d).toString().replace('.', ',');
export const md = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

// ---- действия (делегирование кликов) ----
export const actions = {};
export function on(name, fn) { actions[name] = fn; }

// ---- шторка ----
let sheetClose = null;
export function openSheet(html, { onClose, mount } = {}) {
  const wrap = $('#sheetWrap');
  // новый элемент — чтобы обработчики от прошлой шторки не накапливались
  const old = $('#sheet'), sheet = old.cloneNode(false);
  old.replaceWith(sheet);
  sheet.innerHTML = `<div class="grab"></div>${html}`;
  wrap.hidden = false; wrap.classList.remove('closing');
  sheet.scrollTop = 0;
  sheetClose = onClose || null;
  document.body.style.overflow = 'hidden';
  mount && mount(sheet);
  return sheet;
}
export function closeSheet() {
  const wrap = $('#sheetWrap');
  if (wrap.hidden) return;
  wrap.classList.add('closing');
  setTimeout(() => { wrap.hidden = true; wrap.classList.remove('closing'); $('#sheet').innerHTML = ''; }, 200);
  document.body.style.overflow = '';
  const f = sheetClose; sheetClose = null; f && f();
}
export const sheetOpen = () => !$('#sheetWrap').hidden;
export const sheetHead = (title, extra = '') => `<div class="sheet__h"><h2>${esc(title)}</h2>${extra}<button class="iconbtn" data-a="closeSheet" aria-label="Закрыть">${ic('x')}</button></div>`;

// ---- тост ----
let toastTimer;
export function toast(text, undo) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(text)}</span>${undo ? '<button data-undo>Отменить</button>' : ''}`;
  el.hidden = false;
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  clearTimeout(toastTimer);
  if (undo) el.querySelector('[data-undo]').onclick = () => { undo(); el.hidden = true; };
  toastTimer = setTimeout(() => (el.hidden = true), undo ? 4500 : 2200);
}

// ---- линейный график с подсказкой при наведении ----
// points: [{x: подпись, y: число, tip: html, cls}] ; opts: {goal, color: 'food'|'', ghost: [y...]}
let chartSeq = 0;
export function lineChart(points, opts = {}) {
  if (!points.length) return '<div class="empty small">Нет данных</div>';
  const id = 'ch' + (++chartSeq);
  const W = 320, H = opts.h || 140, padL = 32, padR = 10, padT = 10, padB = 20;
  const ys = points.map((p) => p.y).concat(opts.goal != null ? [opts.goal] : []).concat(opts.ghost || []).filter((v) => v != null);
  let min = Math.min(...ys), max = Math.max(...ys);
  if (max - min < 1e-6) { min -= 1; max += 1; }
  const pad = (max - min) * 0.12; min -= pad; max += pad;
  const X = (i) => padL + (points.length === 1 ? (W - padL - padR) / 2 : i * (W - padL - padR) / (points.length - 1));
  const Y = (v) => padT + (1 - (v - min) / (max - min)) * (H - padT - padB);
  const ticks = [min + pad, (min + max) / 2, max - pad];
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(p.y).toFixed(1)}`).join(' ');
  const area = `${path} L${X(points.length - 1).toFixed(1)} ${H - padB} L${X(0).toFixed(1)} ${H - padB} Z`;
  const ghost = opts.ghost ? opts.ghost.map((v, i) => v == null ? '' : `${i && opts.ghost[i - 1] != null ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ') : '';
  const step = Math.max(1, Math.ceil(points.length / 5));
  const c = opts.color || '';
  const col = c === 'food' ? '#FF9F43' : '#D7FF3A';
  const svg = `<svg viewBox="0 0 ${W} ${H}" data-chart="${id}">
    <defs><linearGradient id="chartFill${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".22"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
    ${ticks.map((t) => `<line class="grid-l" x1="${padL}" x2="${W - padR}" y1="${Y(t)}" y2="${Y(t)}"/><text class="axis-t" x="${padL - 6}" y="${Y(t) + 3}" text-anchor="end">${fmt(t, Math.abs(max - min) < 10 ? 1 : 0)}</text>`).join('')}
    ${opts.goal != null ? `<line class="goal" x1="${padL}" x2="${W - padR}" y1="${Y(opts.goal)}" y2="${Y(opts.goal)}"/>` : ''}
    <path d="${area}" fill="url(#chartFill${id})"/>
    ${ghost ? `<path class="ln ghost" d="${ghost}"/>` : ''}
    <path class="ln ${c}" d="${path}"/>
    ${points.length <= 40 ? points.map((p, i) => `<circle class="dot ${c} ${p.cls || ''}" cx="${X(i)}" cy="${Y(p.y)}" r="4"/>`).join('') : ''}
    ${points.map((p, i) => i % step === 0 || i === points.length - 1 ? `<text class="axis-t" x="${X(i)}" y="${H - 4}" text-anchor="middle">${esc(p.x)}</text>` : '').join('')}
    <line class="cross" x1="0" x2="0" y1="${padT}" y2="${H - padB}" opacity="0"/>
  </svg>`;
  chartData.set(id, { points, X, Y, W });
  return `<div class="chart">${svg}</div>`;
}
const chartData = new Map();
function chartHover(e) {
  const svg = e.target.closest?.('svg[data-chart]');
  const tip = $('#tip');
  if (!svg) { tip.hidden = true; return; }
  const d = chartData.get(svg.dataset.chart); if (!d) return;
  const r = svg.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width * d.W;
  let best = 0, bd = 1e9;
  d.points.forEach((p, i) => { const dd = Math.abs(d.X(i) - x); if (dd < bd) { bd = dd; best = i; } });
  const p = d.points[best];
  const cross = svg.querySelector('.cross');
  cross.setAttribute('x1', d.X(best)); cross.setAttribute('x2', d.X(best)); cross.setAttribute('opacity', '1');
  tip.innerHTML = p.tip || `${esc(p.x)}: <b>${fmt(p.y)}</b>`;
  tip.style.left = (r.left + d.X(best) / d.W * r.width) + 'px';
  tip.style.top = (r.top + d.Y(p.y) / (svg.viewBox.baseVal.height) * r.height) + 'px';
  tip.hidden = false;
}
addEventListener('pointermove', chartHover, { passive: true });
addEventListener('pointerdown', chartHover, { passive: true });
addEventListener('scroll', () => ($('#tip').hidden = true), { passive: true });

// ---- фото: сжатие до JPEG ----
export async function compressImage(file, max = 1000, q = 0.82) {
  const bmp = await createImageBitmap(file).catch(() => null);
  let w, h, src;
  if (bmp) { w = bmp.width; h = bmp.height; src = bmp; }
  else {
    src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); });
    w = src.naturalWidth; h = src.naturalHeight;
  }
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob(res, 'image/jpeg', q));
}

// Поле выбора файла держим в документе, пока не придёт ответ: на iPhone Safari
// иначе может «потерять» фото из галереи (событие change не приходит).
let picker = null;
export function pickFile(accept = 'image/*', capture = false) {
  picker?.finish(null); // прошлый выбор, который так и не ответил, закрываем
  return new Promise((res) => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = accept;
    if (capture) inp.setAttribute('capture', 'environment');
    inp.style.cssText = 'position:fixed;left:-200px;top:0;width:1px;height:1px;opacity:0';
    let done = false;
    const finish = (f) => {
      if (done) return; done = true; res(f);
      removeEventListener('focus', onBack); document.removeEventListener('visibilitychange', onBack);
      if (picker?.inp === inp) picker = null;
      setTimeout(() => inp.remove(), 1000);
    };
    // запасной путь: вернулись на страницу, файл в поле уже есть, а события не было
    const check = () => { if (inp.files?.length) finish(inp.files[0]); };
    const onBack = () => { if (!document.hidden) [300, 1200, 3000].forEach((t) => setTimeout(check, t)); };
    inp.addEventListener('change', check);
    inp.addEventListener('input', check);
    inp.addEventListener('cancel', () => finish(null)); // закрыли выбор без фото
    addEventListener('focus', onBack); document.addEventListener('visibilitychange', onBack);
    document.body.appendChild(inp);
    picker = { inp, finish };
    inp.click();
  });
}

export function download(name, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export const RU_MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export const RU_DOW = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
export const RU_DOW_S = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
export function dateLong(iso) { const d = new Date(iso + 'T12:00:00'); return `${d.getDate()} ${RU_MONTHS[d.getMonth()]}`; }
export function dateShort(iso) { const d = new Date(iso + 'T12:00:00'); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`; }
export function dow(iso) { return new Date(iso + 'T12:00:00').getDay(); }

// Цветная заглушка для блюда без фото
export function monoCover(name) {
  let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const h2 = (h + 40) % 360;
  return `background:linear-gradient(135deg,hsl(${h} 55% 32%),hsl(${h2} 60% 18%))`;
}

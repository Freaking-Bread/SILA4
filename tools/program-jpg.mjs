// Генерирует img/program.jpg из js/program.js (те же данные, что и в приложении).
// Запуск: node tools/program-jpg.mjs  → затем скриншот headless Chrome (см. README).
import { writeFileSync } from 'node:fs';
import { PROGRAMS, HOME_DAILY, DAYS_RU } from '../js/program.js';

const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const DAY_FULL = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];

const rng = (r) => !r ? '' : r[0] === r[1] ? `${r[0]} повт.` : `${r[0]}–${r[1]} повт.`;
const card = (p) => `<section class="w">
  <div class="day">${DAY_FULL[p.day]}</div>
  <h2>${esc(p.title)} <span>(${esc(p.focus)})</span></h2>
  ${p.blocks.map((b) => `<div class="b">
    ${b.type !== 'single' ? `<div class="bh" style="color:${b.color || '#F3F5F7'}">${esc(b.n)} ${esc(b.label || '')}</div>` : ''}
    ${b.items.map((it, k) => `<div class="ex">${b.type === 'single' && k === 0 ? `<span style="color:${b.color || '#F3F5F7'}">${esc(b.n)} ${esc(it.name)}:</span>` : esc(it.name) + ':'}
      <i>${esc(rng(it.range))}${it.perSide ? ' · на каждую сторону' : ''}${it.note ? ' · ' + esc(it.note) : ''}</i></div>
      <div class="lines">${it.lines.map((l, i) => `<div>${esc(l)}${i === 0 && it.warm ? ' <b class="warm">подвод</b>' : ''}</div>`).join('')}</div>`).join('')}
  </div>`).join('')}
</section>`;

const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>
*{box-sizing:border-box} body{margin:0;background:#0A0B0D;color:#F3F5F7;font-family:"Segoe UI",Inter,system-ui,sans-serif;width:1080px}
.wrap{padding:56px 56px 64px}
header{display:flex;align-items:center;gap:18px;margin-bottom:34px}
header svg{width:64px;height:64px}
header h1{font-size:46px;margin:0;font-weight:800;letter-spacing:.02em} header h1 b{color:#D7FF3A}
header p{margin:4px 0 0;color:#A3AAB4;font-size:22px}
.w{background:#121417;border:2px solid #262A31;border-radius:32px;padding:34px 38px;margin-top:26px}
.day{color:#D7FF3A;font-weight:800;font-size:20px;letter-spacing:.06em;text-transform:uppercase}
h2{font-size:38px;margin:6px 0 8px;font-weight:800} h2 span{color:#A3AAB4;font-weight:700}
.b{margin-top:20px} .bh{font-weight:800;font-size:24px} .bh.it{font-style:italic;font-size:30px}
.ex{font-weight:750;font-size:25px;margin-top:12px} .ex i{font-weight:600;font-size:18px;color:#D7FF3A;margin-left:8px;font-style:normal} .warm{font-style:normal;font-size:16px;color:#0B0D06;background:#D7FF3A;border-radius:8px;padding:1px 8px;margin-left:6px} .note{color:#A3AAB4;font-size:20px;margin-top:6px}
.lines{margin-top:2px}
.lines div{font-style:italic;color:#C9CED6;font-size:22px;padding:3px 0;border-bottom:1px dashed #2A2F37;break-inside:avoid;font-variant-numeric:tabular-nums}
table{width:100%;border-collapse:collapse;margin-top:14px;font-size:22px}
th{text-align:left;color:#6C737E;font-size:18px;padding:8px 10px;font-weight:700}
td{padding:14px 10px;border-top:1px solid #262A31;font-variant-numeric:tabular-nums}
td.r{color:#D7FF3A;font-weight:700}
</style></head><body><div class="wrap">
<header><svg viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#EEFF6A"/><stop offset="1" stop-color="#8CFF3A"/></linearGradient></defs><circle cx="32" cy="32" r="25" fill="none" stroke="url(#g)" stroke-width="6"/><path d="M35.5 13L21 35h10l-3 16 15.5-23H33z" fill="url(#g)"/></svg>
<div><h1>SILA<b>4</b> · Программа</h1><p>${PROGRAMS.map((p) => DAYS_RU[p.day]).join(' · ')}</p></div></header>
${PROGRAMS.map(card).join('')}
<section class="w"><div class="day">Каждый день</div><h2>Дома</h2>
${HOME_DAILY.map((h) => `<div class="b"><div class="ex">${esc(h.name)}: <i>${h.target} ${esc(h.unit)}</i></div><div class="note">${esc(h.note)}</div></div>`).join('')}
</section>
</div></body></html>`;

writeFileSync(new URL('./program.html', import.meta.url), html);
console.log('tools/program.html written');

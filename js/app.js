// SILA4 — точка входа: загрузка данных, навигация, делегирование событий, офлайн и синхронизация.
import { load, onChange, state, setObj } from './db.js';
import { SEED_MEALS } from './foods.js';
import { ensureSeeds, SHOW_MONEY } from './nutrition.js';
import { ui, setRender, go } from './nav.js';
import { actions, closeSheet, sheetOpen, ic, $ } from './ui.js';
import { renderFit, FIT_SUBS, onSetInput, onSessDateChange, onHistEx, resumeTimerTick } from './fit.js';
import { renderFood, FOOD_SUBS, hydratePhotos, onChatGrams, onPantryInput, onFoodsQ, onMealsQ } from './food.js';
import { settingsSheet } from './settings.js';
import { startAutoSync, onSync } from './sync.js';

const view = $('#view'), subnav = $('#subnav');

function render(opts = {}) {
  const fit = ui.tab === 'fit';
  document.body.classList.toggle('food-mode', !fit);
  document.body.classList.toggle('in-route', !!ui.route);
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === ui.tab));
  const subs = fit ? FIT_SUBS : FOOD_SUBS;
  const cur = ui.sub[ui.tab];
  subnav.hidden = !!ui.route;
  const cityTabs = fit ? '' : `<div class="seg citytabs">${[['rome', SHOW_MONEY ? 'Рим €' : 'Рим'], ['karaganda', SHOW_MONEY ? 'Караганда ₸' : 'Караганда']].map(([k, l]) => `<button class="${(state.profile.city === 'rome' ? 'rome' : 'karaganda') === k ? 'on' : ''}" data-a="city" data-city="${k}">${l}</button>`).join('')}</div>`;
  subnav.innerHTML = cityTabs + subs.map(([k, label, icon]) => `<button class="chip ${k === cur ? 'on' : ''}" data-a="sub" data-tab="${ui.tab}" data-sub="${k}">${ic(icon)}${label}</button>`).join('');
  const html = fit ? renderFit() : renderFood();
  view.innerHTML = html;
  if (!opts.scroll) view.firstElementChild?.style.setProperty('animation', 'none');
  else window.scrollTo({ top: 0 });
  hydratePhotos(view);
  if (fit && ui.sub.fit === 'run') resumeTimerTick();
  if (opts.scroll) subnav.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
}
setRender(render);

// ---- клики ----
actions.tab = (el) => go(el.dataset.tab);
actions.sub = (el) => go(el.dataset.tab || ui.tab, el.dataset.sub);
actions.closeSheet = () => closeSheet();
actions.city = (el) => { setObj('profile', { city: el.dataset.city }); render(); };
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-a]');
  if (!el) return;
  const fn = actions[el.dataset.a];
  if (!fn) return;
  if (el.tagName === 'INPUT' || el.tagName === 'SELECT') return; // для полей — события input/change
  ev.preventDefault();
  fn(el, ev);
});

// ---- ввод ----
document.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.matches('.set input')) return onSetInput(t);
  if (t.matches('[data-chatg]')) return onChatGrams(t);
  if (t.matches('[data-pantry]')) return onPantryInput(t);
  if (t.id === 'foodsQ') return onFoodsQ(t);
  if (t.id === 'mealsQ') return onMealsQ(t);
  if (t.id === 'chatIn') { t.style.height = 'auto'; t.style.height = Math.min(140, t.scrollHeight) + 'px'; }
});
document.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.dataset.a === 'sessDate') return onSessDateChange(t);
  if (t.id === 'histEx') return onHistEx(t);
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && sheetOpen()) closeSheet();
  if (ev.key === 'Enter' && !ev.shiftKey && ev.target.id === 'chatIn') { ev.preventDefault(); actions.chatSend(); }
  if (ev.key === 'Enter' && ev.target.id === 'offQ') actions.offGo();
  // Enter в подходе — к следующему полю
  if (ev.key === 'Enter' && ev.target.matches('.set input')) {
    ev.preventDefault();
    const all = [...document.querySelectorAll('.set input')];
    all[all.indexOf(ev.target) + 1]?.focus();
  }
});
document.addEventListener('focusin', (ev) => { if (ev.target.matches('.set input')) ev.target.select?.(); });

// ---- синхронизация: обновляем экран, если пришли данные с другого устройства ----
let mergeTimer;
onChange((reason) => {
  if (reason !== 'merge') return;
  clearTimeout(mergeTimer);
  mergeTimer = setTimeout(() => {
    const a = document.activeElement;
    if (sheetOpen() || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) return;
    render();
  }, 300);
});
onSync((st) => {
  const dot = $('#syncdot');
  dot.className = 'syncdot ' + st.state;
  dot.title = { ok: 'Синхронизировано', syncing: 'Синхронизация…', error: st.error, offline: 'Нет сети — сохранено на устройстве', off: '' }[st.state] || '';
});

// ---- старт ----
(async function start() {
  await load();
  ensureSeeds(SEED_MEALS);
  render({ scroll: true });
  if (!state.profile.age && !localStorageFlag('onboarded')) { localStorageFlag('onboarded', true); settingsSheet('profile'); }
  startAutoSync();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // новая версия приложения скачалась → один раз перезагружаемся, чтобы сразу показать её
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return;
      reloaded = true;
      if (!sheetOpen() && !(document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) location.reload();
    });
    navigator.serviceWorker.register('sw.js').then((r) => r.update()).catch(() => {});
  }
})();

function localStorageFlag(k, v) {
  if (v === undefined) return localStorage.getItem('sila4_' + k) === '1';
  localStorage.setItem('sila4_' + k, '1');
}
$('#brand').addEventListener('click', () => go(ui.tab, ui.tab === 'fit' ? 'today' : 'diary'));

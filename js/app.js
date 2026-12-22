// SILA4 — точка входа: загрузка данных, навигация, делегирование событий, офлайн и синхронизация.
import { load, onChange, state, setObj } from './db.js';
import { SEED_MEALS } from './foods.js';
import { ensureSeeds, SHOW_MONEY } from './nutrition.js';
import { ui, setRender, go, TABS } from './nav.js';
import { actions, closeSheet, sheetOpen, ic, $ } from './ui.js';
import { renderFit, renderHome, FIT_SUBS, onSetInput, onSessDateChange, onHistEx, resumeTimerTick } from './fit.js';
import { renderFood, FOOD_SUBS, hydratePhotos, onChatGrams, onPantryInput, onFoodsQ, onMealsQ } from './food.js';
import { settingsSheet } from './settings.js';
import { startAutoSync, onSync } from './sync.js';
import { renderMain, checkAchievements, onStepsInput } from './main.js';

const view = $('#view'), subnav = $('#subnav');

let lastTab = null;
function render(opts = {}) {
  const tab = ui.tab, fit = tab === 'fit', food = tab === 'food';
  document.body.classList.toggle('food-mode', food);
  for (const t of TABS) document.body.classList.toggle('mode-' + t, t === tab);
  document.body.classList.toggle('in-route', !!ui.route);
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === tab));
  $('#brand').classList.toggle('on', tab === 'main');
  moveTabInd();
  const subs = fit ? FIT_SUBS : food ? FOOD_SUBS : [];
  const cur = ui.sub[tab];
  subnav.hidden = !!ui.route || !subs.length;
  const cityTabs = !food ? '' : `<div class="seg citytabs">${[['rome', SHOW_MONEY ? 'Рим €' : 'Рим'], ['karaganda', SHOW_MONEY ? 'Караганда ₸' : 'Караганда']].map(([k, l]) => `<button class="${(state.profile.city === 'rome' ? 'rome' : 'karaganda') === k ? 'on' : ''}" data-a="city" data-city="${k}">${l}</button>`).join('')}</div>`;
  subnav.innerHTML = subs.map(([k, label, icon]) => `<button class="chip ${k === cur ? 'on' : ''}" data-a="sub" data-tab="${tab}" data-sub="${k}">${ic(icon)}${label}</button>`).join('') + cityTabs;
  const html = tab === 'main' ? renderMain() : tab === 'home' ? renderHome() : fit ? renderFit() : renderFood();
  view.innerHTML = html;
  const page = view.firstElementChild;
  // переход между вкладками: новая страница въезжает с той стороны, где стоит вкладка
  if (lastTab && lastTab !== tab && page) page.classList.add(TABS.indexOf(tab) > TABS.indexOf(lastTab) ? 'from-r' : 'from-l');
  else if (!opts.scroll) page?.style.setProperty('animation', 'none');
  lastTab = tab;
  if (opts.scroll) window.scrollTo({ top: 0 });
  if (tab === 'main') checkAchievements();
  hydratePhotos(view);
  if (fit && ui.sub.fit === 'run') resumeTimerTick();
  if (opts.scroll) subnav.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
}
setRender(render);

// плашка под активной вкладкой плавно переезжает
function moveTabInd() {
  const ind = $('#tabInd'), on = document.querySelector('.tab.on');
  if (!ind) return;
  if (!on || getComputedStyle(on).display === 'none') { ind.style.opacity = '0'; return; }
  const bar = $('#tabbar').getBoundingClientRect(), r = on.getBoundingClientRect();
  ind.style.opacity = '1';
  ind.style.width = r.width + 'px'; ind.style.height = r.height + 'px';
  ind.style.transform = `translate(${r.left - bar.left}px, ${r.top - bar.top}px)`;
}
addEventListener('resize', moveTabInd);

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
  if (t.id === 'stepsIn') return onStepsInput(t);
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

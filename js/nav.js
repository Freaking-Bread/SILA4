// Состояние навигации и перерисовка (без фреймворка).
import { local } from './db.js';

// Вкладки: main — главный экран с персонажем; food — питание; home — домашние тренировки; fit — зал.
export const TABS = ['main', 'food', 'home', 'fit'];
export const ui = {
  tab: local.get('tab', 'main'),
  sub: local.get('sub', { fit: 'today', food: 'diary' }),
  route: null, // {name, ...params} — экран поверх вкладки (тренировка, итоги, блюдо…)
  prevTab: null,
};
if (ui.sub.food === 'foods') ui.sub.food = 'diary'; // вкладка «Продукты» убрана
// «Дома» раньше была подвкладкой «Треши», теперь — отдельная вкладка
if (ui.sub.fit === 'home') { ui.sub.fit = 'today'; if (ui.tab === 'fit') ui.tab = 'home'; }
if (!TABS.includes(ui.tab)) ui.tab = 'main';

let renderFn = () => {};
export const setRender = (fn) => (renderFn = fn);
export const render = (opts) => renderFn(opts);

export function go(tab, sub = null, route = null) {
  ui.prevTab = ui.tab;
  ui.tab = tab;
  if (sub) ui.sub[tab] = sub;
  ui.route = route;
  local.set('tab', ui.tab); local.set('sub', ui.sub);
  render({ scroll: true });
}
export function openRoute(route) { ui.route = route; render({ scroll: true }); }
export function back() { ui.route = null; render({ scroll: true }); }

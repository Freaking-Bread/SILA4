// Состояние навигации и перерисовка (без фреймворка).
import { local } from './db.js';

export const ui = {
  tab: local.get('tab', 'fit'),
  sub: local.get('sub', { fit: 'today', food: 'diary' }),
  route: null, // {name, ...params} — экран поверх вкладки (тренировка, итоги, блюдо…)
};
if (ui.sub.food === 'foods') ui.sub.food = 'diary'; // вкладка «Продукты» убрана

let renderFn = () => {};
export const setRender = (fn) => (renderFn = fn);
export const render = (opts) => renderFn(opts);

export function go(tab, sub = null, route = null) {
  ui.tab = tab;
  if (sub) ui.sub[tab] = sub;
  ui.route = route;
  local.set('tab', ui.tab); local.set('sub', ui.sub);
  render({ scroll: true });
}
export function openRoute(route) { ui.route = route; render({ scroll: true }); }
export function back() { ui.route = null; render({ scroll: true }); }

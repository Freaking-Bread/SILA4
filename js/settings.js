// Настройки: профиль и цели, предпочтения в еде, ИИ, синхронизация, импорт/экспорт JSON.
import { state, setObj, local, snapshot, mergeInto, put, uid, live } from './db.js';
import { targets, allFoods, food, cur, SHOW_MONEY } from './nutrition.js';
import { aiKey, testKey } from './ai.js';
import { syncCfg, syncNow, checkRepo, syncStatus } from './sync.js';
import { render } from './nav.js';
import { esc, ic, on, openSheet, closeSheet, sheetHead, toast, fmt, $, $$, download, pickFile } from './ui.js';

const ACT = [[1.3, 'Сидячая работа, 3 тренировки'], [1.4, '3 тренировки + немного ходьбы'], [1.5, '3 тренировки + 8–10 тыс. шагов'], [1.6, 'Много движения каждый день']];

export function settingsSheet(section) {
  const p = state.profile, pr = state.prefs, t = targets(), sc = syncCfg(), st = syncStatus();
  openSheet(`${sheetHead('Настройки')}
    <div class="sec" style="margin-top:0" id="sec-profile"><h2 style="font-size:17px">Профиль</h2></div>
    <div class="grid2">
      <label class="field"><span>Пол</span><select class="input" data-p="sex"><option value="m" ${p.sex === 'm' ? 'selected' : ''}>Мужской</option><option value="f" ${p.sex === 'f' ? 'selected' : ''}>Женский</option></select></label>
      <label class="field"><span>Возраст</span><input class="input" inputmode="numeric" data-p="age" value="${p.age ?? ''}"></label>
      <label class="field"><span>Рост, см</span><input class="input" inputmode="numeric" data-p="height" value="${p.height ?? ''}"></label>
      <label class="field"><span>Вес, кг</span><input class="input" inputmode="decimal" data-p="weight" value="${fmt(p.weight)}"></label>
      <label class="field"><span>Цель от, кг</span><input class="input" inputmode="decimal" data-p="goalMin" value="${fmt(p.goalMin)}"></label>
      <label class="field"><span>Цель до, кг</span><input class="input" inputmode="decimal" data-p="goalMax" value="${fmt(p.goalMax)}"></label>
    </div>
    <label class="field" style="margin-top:10px"><span>Активность</span><select class="input" data-p="activity">${ACT.map(([v, l]) => `<option value="${v}" ${+p.activity === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <div class="grid2" style="margin-top:10px">
      <label class="field"><span>Темп снижения</span><select class="input" data-p="rate">${[[0.25, '0,25 кг/нед — мягко'], [0.35, '0,35 кг/нед — оптимально'], [0.5, '0,5 кг/нед — быстрее']].map(([v, l]) => `<option value="${v}" ${+p.rate === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    </div>
    <div class="card" style="margin-top:12px" id="tgtCard">${targetsCard(t)}</div>

    <div class="sec" id="sec-prefs"><h2 style="font-size:17px">Еда</h2></div>
    <label class="field"><span>Не ем (через запятую)</span><input class="input" data-pr="excluded" value="${esc((pr.excluded || []).join(', '))}" placeholder="рыба, грибы, лук"></label>
    <label class="field" style="margin-top:10px"><span>Аллергии</span><input class="input" data-pr="allergies" value="${esc((pr.allergies || []).join(', '))}"></label>
    <div class="grid2" style="margin-top:10px">
      ${SHOW_MONEY ? `<label class="field"><span>Бюджет в день, ₸</span><input class="input" inputmode="numeric" data-pb="KZT" value="${pr.budgetDay?.KZT ?? ''}"></label>
      <label class="field"><span>Бюджет в день, €</span><input class="input" inputmode="decimal" data-pb="EUR" value="${pr.budgetDay?.EUR ?? ''}"></label>
      <label class="field"><span>Предел в день, €</span><input class="input" inputmode="decimal" data-pbm="EUR" value="${pr.budgetMax?.EUR ?? ''}"></label>` : ''}
      <label class="field"><span>Готовить максимум, мин</span><input class="input" inputmode="numeric" data-pr="maxPrep" value="${pr.maxPrep ?? 30}"></label>
    </div>

    <div class="sec" id="sec-ai"><h2 style="font-size:17px">ИИ (необязательно)</h2></div>
    <label class="field"><span>Ключ Google Gemini (бесплатный, из AI Studio)</span><input class="input" id="aiKey" value="${esc(aiKey())}" placeholder="AIza…" autocomplete="off"></label>
    <div class="row" style="gap:8px;margin-top:8px">
      <button class="btn sm" data-a="aiSave">${ic('check')}Сохранить и проверить</button>
      <label class="row small muted" style="gap:6px"><input type="checkbox" id="aiOn" ${local.get('ai_on', true) ? 'checked' : ''}> Использовать ИИ</label>
    </div>

    <div class="sec" id="sec-sync"><h2 style="font-size:17px">Синхронизация</h2><span class="muted small">${st.state === 'ok' ? 'синхронизировано ' + new Date(st.at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : st.state === 'error' ? esc(st.error) : st.state === 'offline' ? 'нет сети' : ''}</span></div>
    <label class="field"><span>Репозиторий GitHub</span><input class="input" id="ghRepo" value="${esc(sc.repo)}"></label>
    <label class="field" style="margin-top:10px"><span>Токен (fine-grained, Contents: чтение и запись)</span><input class="input" id="ghToken" type="password" value="${esc(sc.token)}" placeholder="github_pat_…" autocomplete="off"></label>
    <div class="row" style="gap:8px;margin-top:8px"><button class="btn sm" data-a="syncSave">${ic('cloud')}Сохранить и синхронизировать</button></div>

    <div class="sec" id="sec-data"><h2 style="font-size:17px">Данные (JSON)</h2></div>
    <div class="grid2">
      <button class="btn" data-a="exp" data-k="all">${ic('download')}Всё</button>
      <button class="btn" data-a="exp" data-k="foods">${ic('download')}Продукты</button>
      <button class="btn" data-a="exp" data-k="meals">${ic('download')}Рецепты</button>
      <button class="btn" data-a="exp" data-k="prefs">${ic('download')}Предпочтения</button>
    </div>
    <button class="btn food block" style="margin-top:10px" data-a="imp">${ic('upload')}Импорт JSON</button>
    <div class="dim small" style="text-align:center;margin-top:18px">SILA4 · v1</div>`, {
    mount(sheet) {
      sheet.addEventListener('change', onField);
      if (section) setTimeout(() => $('#sec-' + section, sheet)?.scrollIntoView({ block: 'start' }), 60);
    },
    onClose: () => render(),
  });
}

function targetsCard(t) {
  return `<div class="row between"><b>Норма на день</b><span class="pill">${t.source === 'adaptive' ? 'по твоим данным' : t.source === 'steps' ? 'с учётом шагов' : 'по формуле'}</span></div>
    <div class="grid2" style="grid-template-columns:repeat(4,1fr);margin-top:10px;text-align:center">
      <div><b style="font:800 20px var(--fontD)">${t.kcal}</b><div class="dim small">ккал</div></div>
      <div><b style="font:800 20px var(--fontD);color:var(--p)">${t.p}</b><div class="dim small">белок</div></div>
      <div><b style="font:800 20px var(--fontD);color:var(--f)">${t.f}</b><div class="dim small">жиры</div></div>
      <div><b style="font:800 20px var(--fontD);color:var(--c)">${t.c}</b><div class="dim small">углев.</div></div></div>
    <div class="muted small" style="margin-top:10px">Расход ≈ ${t.tdee} ккал (обмен ${t.bmr}). ${t.mode === 'cut' ? `Дефицит под −${fmt(state.profile.rate, 2)} кг/нед.` : 'Цель достигнута — режим поддержания.'} Белок ${fmt(state.profile.proteinPerKg)} г/кг — для сохранения и роста мышц на дефиците.</div>`;
}

function num(v) { const x = parseFloat(String(v).replace(',', '.')); return isNaN(x) ? null : x; }
function onField(ev) {
  const el = ev.target;
  if (el.dataset.p) {
    const k = el.dataset.p;
    const v = ['sex', 'city'].includes(k) ? el.value : num(el.value);
    setObj('profile', { [k]: v });
    if (k === 'weight' && v) put('weights', { id: live('weights').find((w) => w.date === new Date().toISOString().slice(0, 10))?.id || uid(), date: new Date().toISOString().slice(0, 10), kg: v }, 'weights');
    $('#tgtCard').innerHTML = targetsCard(targets());
  }
  if (el.dataset.pr) {
    const k = el.dataset.pr;
    const v = k === 'maxPrep' ? num(el.value) : el.value.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    setObj('prefs', { [k]: v });
  }
  if (el.dataset.pb) setObj('prefs', { budgetDay: { ...state.prefs.budgetDay, [el.dataset.pb]: num(el.value) } });
  if (el.dataset.pbm) setObj('prefs', { budgetMax: { ...(state.prefs.budgetMax || {}), [el.dataset.pbm]: num(el.value) } });
  if (el.id === 'aiOn') local.set('ai_on', el.checked);
}

on('settings', (el) => settingsSheet(el?.dataset.sec));
on('aiSave', async () => {
  const k = $('#aiKey').value.trim();
  local.set('gemini_key', k); local.set('gemini_models', null);
  if (!k) { toast('Ключ удалён — работает локальный движок'); return; }
  toast('Проверяю…');
  toast(await testKey(k) ? 'Ключ работает' : 'Ключ не прошёл проверку');
});
on('syncSave', async () => {
  local.set('gh_repo', $('#ghRepo').value.trim());
  local.set('gh_token', $('#ghToken').value.trim());
  if (!$('#ghToken').value.trim()) { toast('Синхронизация выключена'); return; }
  const err = await checkRepo();
  if (err) { toast(err); return; }
  toast('Синхронизирую…');
  await syncNow();
  const st = syncStatus();
  toast(st.state === 'ok' ? 'Готово' : st.error || 'Ошибка');
  render();
});

on('exp', (el) => {
  const k = el.dataset.k;
  const d = new Date().toISOString().slice(0, 10);
  let data;
  if (k === 'all') data = snapshot();
  else if (k === 'foods') data = { app: 'SILA4', type: 'foods', foods: live('foods').length ? allFoods().filter((f) => !f.base || live('foods').some((x) => x.id === f.id)) : [] };
  else if (k === 'meals') data = { app: 'SILA4', type: 'meals', meals: live('meals') };
  else data = { app: 'SILA4', type: 'prefs', prefs: state.prefs, profile: state.profile };
  download(`sila4-${k}-${d}.json`, JSON.stringify(data, null, 2));
});

// Импорт: полный снимок, или частичные файлы foods/meals/prefs. Записи сливаются по id.
on('imp', async () => {
  const file = await pickFile('application/json,.json'); if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch { toast('Файл не похож на JSON'); return; }
  const n = importData(data);
  toast(n ? `Импортировано записей: ${n}` : 'Нечего импортировать');
  closeSheet(); render();
});

export function importData(data) {
  const t = Date.now();
  const stamp = (arr) => (arr || []).filter((x) => x && typeof x === 'object').map((x) => ({ ...x, id: x.id || 'u_' + uid(), updatedAt: x.updatedAt || t }));
  const patch = {};
  let n = 0;
  if (Array.isArray(data)) { // массив продуктов или блюд
    if (data[0]?.ingredients) patch.meals = stamp(data).map(normMeal); else patch.foods = stamp(data).map(normFood);
  } else {
    for (const k of ['weights', 'sessions', 'runs', 'diary', 'plan', 'pantry', 'shopping', 'feedback', 'homePrograms']) if (Array.isArray(data[k])) patch[k] = stamp(data[k]);
    if (Array.isArray(data.foods)) patch.foods = stamp(data.foods).map(normFood);
    if (Array.isArray(data.meals) || Array.isArray(data.recipes)) patch.meals = stamp(data.meals || data.recipes).map(normMeal);
    if (data.prefs) patch.prefs = { ...state.prefs, ...data.prefs, updatedAt: t };
    if (data.profile) patch.profile = { ...state.profile, ...data.profile, updatedAt: t };
  }
  for (const v of Object.values(patch)) n += Array.isArray(v) ? v.length : 1;
  mergeInto(patch);
  return n;
}
// Мягкая нормализация, чтобы принять датасет в свободном формате
function normFood(f) {
  const price = f.price || { KZT: f.priceKZT ?? f.kzt ?? null, EUR: f.priceEUR ?? f.eur ?? null };
  return { ...f, name: f.name || f.title, kcal: +(f.kcal ?? f.calories ?? 0), p: +(f.p ?? f.protein ?? 0), f: +(f.f ?? f.fat ?? 0), c: +(f.c ?? f.carbs ?? f.carbohydrates ?? 0),
    unit: f.unit || 'порция', unitG: +(f.unitG ?? f.portion ?? f.portionG ?? 100), price, aliases: f.aliases || [], tags: f.tags || [] };
}
function normMeal(m) {
  const { slots, ...rest } = m;
  return { ...rest, name: m.name || m.title, time: m.time ?? m.prepTime ?? null, yield: +(m.yield ?? m.servings ?? 1) || 1, steps: m.steps || m.recipe || '',
    ingredients: (m.ingredients || []).map((i) => Array.isArray(i) ? { foodId: i[0], g: +i[1] } : { ...i, foodId: i.foodId || i.id || i.food, g: +(i.g ?? i.grams ?? 0) }) };
}

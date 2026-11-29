// Ассистент по питанию: сначала локальный разбор и расчёт (работает офлайн),
// при наличии ключа Gemini — понимание свободного текста, фото и голоса. Цифры КБЖУ всегда считает приложение.
import { state, live, get } from './db.js';
import { parseFoods, intents, norm } from './parse.js';
import {
  food, nutr, sum, targets, remaining, today, recommend, combos, cheapProtein, allFoods, r0, money, cur,
  dayEntries, mealNutr, planDay, planFor, addDays, unitLabel, recentEntries, city,
  foodPref, isExcluded, budget, prefScores, priceOf, countedIngs, SHOW_MONEY,
} from './nutrition.js';
import { generate, aiEnabled } from './ai.js';

function itemFromFood(foodId, g, est = false) {
  const f = food(foodId);
  return { foodId, name: f.name, g, label: unitLabel(f, g), ...nutr(foodId, g), est };
}

// Блюдо целиком (его рецепт или позиция из кафе): количество — в порциях
function itemFromMeal(mealId, servings = 1, est = false) {
  const m = get('meals', mealId);
  const n = mealNutr(m, servings);
  return { mealId, name: m.name, g: servings, unit: 'порц.', label: `${servings} порц.`, kcal: n.kcal, p: n.p, f: n.f, c: n.c, cost: n.costKnown ? n.cost : null, est };
}
const cityMeals = () => live('meals').filter((m) => !m.cities || m.cities.includes(city()));

// Можно ли этот продукт ему вообще предлагать (память: не ест / не пробовал / жёсткие исключения / не в этом городе)
function foodAllowed(id) {
  const f = food(id); if (!f) return false;
  const fp = foodPref(id);
  if (fp.s === 'avoid' || fp.s === 'unknown') return false;
  if (fp.cities && !fp.cities.includes(city())) return false;
  return !isExcluded({ kind: 'food', id, name: f.name, ingredients: [{ foodId: id, g: 1 }] });
}
const foodTag = (id) => { const fp = foodPref(id); return [fp.rare && 'редко', fp.dish && 'только в составе блюд'].filter(Boolean).join(', '); };

function ctxSummary() {
  const t = targets(), rem = remaining(), bd = budget();
  const fb = [...prefScores().entries()].sort((a, b) => b[1] - a[1]);
  const keyName = (k) => { const [type, id] = k.split(':'); return type === 'meal' ? get('meals', id)?.name : food(id)?.name; };
  const tomorrow = addDays(today(), 1);
  const eq = state.prefs.regions?.[city()]?.equipment;
  return {
    сегодня: today(),
    цели_на_день: { ккал: t.kcal, белок: t.p, жиры: t.f, углеводы: t.c, режим: t.mode === 'cut' ? 'снижение веса с сохранением мышц' : 'поддержание' },
    вес: { текущий: r0(t.weight * 10) / 10, цель: `${state.profile.goalMin}–${state.profile.goalMax} кг`, рост: state.profile.height, возраст: state.profile.age },
    тренировки: 'силовые 3 раза в неделю (вт, чт, сб) по 1,5–2 ч + 35 отжиманий и пресс каждое утро',
    режим_питания: `обычно ${state.prefs.mealsPerDay || 2} больших приёма в день, большие порции — не проблема`,
    съедено_сегодня: dayEntries(today()).map((e) => `${e.name} (${r0(e.kcal)} ккал, Б${r0(e.p)} Ж${r0(e.f)} У${r0(e.c)})`),
    осталось_сегодня: { ккал: r0(rem.kcal), белок: r0(rem.p), жиры: r0(rem.f), углеводы: r0(rem.c) },
    план_на_завтра: planFor(tomorrow).map((p) => get('meals', p.mealId)?.name).filter(Boolean),
    город: city() === 'rome' ? 'Рим (цены в евро)' : 'Караганда (цены в тенге)',
    техника_на_кухне: eq ? eq.join(', ') : 'любая',
    бюджет_в_день: !SHOW_MONEY ? 'не учитывать' : bd.soft == null ? 'не ограничен' : `${money(bd.soft)}, в исключительных случаях до ${money(bd.hard ?? bd.soft)}`,
    ЖЁСТКО_НЕЛЬЗЯ: [...(state.prefs.excluded || []), ...(state.prefs.allergies || [])],
    НЕ_ЕСТ: Object.entries(state.prefs.foods || {}).filter(([, v]) => v.s === 'avoid').map(([id]) => food(id)?.name).filter(Boolean),
    не_пробовал_не_предлагать: Object.entries(state.prefs.foods || {}).filter(([, v]) => v.s === 'unknown').map(([id]) => food(id)?.name).filter(Boolean),
    любит_продукты: Object.entries(state.prefs.foods || {}).filter(([, v]) => v.s === 'eat' && !v.rare && !v.dish && (!v.cities || v.cities.includes(city()))).map(([id]) => food(id)?.name).filter(Boolean),
    правила_вкуса: state.prefs.rules || [],
    приоритеты_по_порядку: state.prefs.ranking || [],
    его_блюда: cityMeals().filter((m) => !isExcluded({ kind: 'meal', meal: m, ingredients: countedIngs(m), name: m.name }))
      .map((m) => { const n = mealNutr(m); return `${m.id}: ${m.name} — 1 порция ${r0(n.kcal)} ккал, Б${r0(n.p)} Ж${r0(n.f)} У${r0(n.c)}${SHOW_MONEY && n.costKnown && n.cost ? ', ' + money(n.cost) : ''}${m.out ? ' (кафе/доставка)' : ''}${m.status === 'liked' ? ' (любимое)' : m.status === 'suggested' ? ' (ещё не пробовал)' : ''}`; }),
    нравится_по_истории: fb.filter(([, v]) => v > 0.5).slice(0, 10).map(([k]) => keyName(k)).filter(Boolean),
    отказывался: fb.filter(([, v]) => v < -0.5).slice(-10).map(([k]) => keyName(k)).filter(Boolean),
    ел_последние_дни: recentEntries(12).map((e) => `${e.name} (${e.date})`),
    дома_есть: live('pantry').filter((p) => !p.city || p.city === city()).map((p) => food(p.foodId)?.name).filter(Boolean),
  };
}

// Справочник только из разрешённых продуктов — запрещённых модель просто не видит
function catalog() {
  return allFoods().filter((f) => foodAllowed(f.id)).map((f) => {
    const pr = priceOf(f); const tag = foodTag(f.id);
    return `${f.id}: ${f.name} — 100 г: ${f.kcal} ккал, Б${f.p} Ж${f.f} У${f.c}; «${f.unit}» = ${f.unitG} г${SHOW_MONEY && pr != null ? `; ${money(pr)}/кг` : ''}${tag ? ` [${tag}]` : ''}`;
  }).join('\n');
}

function history() {
  return live('chat').filter((m) => !m.typing).sort((a, b) => a.t - b.t).slice(-8)
    .map((m) => `${m.role === 'me' ? 'Он' : 'Ты'}: ${(m.text || '').slice(0, 400)}${m.dishes?.length ? ' [предложены: ' + m.dishes.map((d) => d.name).join(', ') + ']' : ''}`).join('\n');
}

const SYSTEM = `Ты — личный нутрициолог и повар в приложении SILA4. Пользователь — парень 24 лет, силовые тренировки, сейчас снижает вес с сохранением мышц. Отвечай по-русски, коротко, по делу, дружелюбно, без воды и без морали.

ГЛАВНОЕ:
1. Белок — приоритет. Норма ≈2 г на кг веса (в целях дня). Он ест 1–2 раза в день, поэтому в одном приёме нормально 50–80 г белка.
2. Никогда не предлагай то, что в ЖЁСТКО_НЕЛЬЗЯ, НЕ_ЕСТ и не_пробовал_не_предлагать. Перед ответом проверь каждый ингредиент по этим спискам. Используй только продукты из справочника (он уже очищен от запрещённого) и его блюда.
3. Соблюдай правила_вкуса (например: без видимого жира и куриной кожи; каши только на молоке с сахаром; кетчуп только вместе с майонезом; рыба без костей). Продукты с пометкой [только в составе блюд] — не предлагай отдельно, [редко] — не чаще раза в неделю.
4. Учитывай город, технику на кухне (нет духовки — не предлагай запекание в духовке), бюджет на день и приоритеты_по_порядку (вкус важнее всего).
5. Разнообразие: не предлагай то, что он ел вчера-сегодня (ел_последние_дни), и не повторяй блюда, которые уже предлагал в этом разговоре.
6. Жиры ему не страшны в разумных пределах — не урезай их искусственно, если калории в норме.

КАК ПРЕДЛАГАТЬ БЛЮДА:
- Сначала смотри его_блюда (особенно любимые) — если подходят, предложи их по mealId с количеством порций.
- Затем можно придумать 1–3 НОВЫХ вкусных блюда (нормальная еда, как в кафе или дома, не «ПП-прикол») из продуктов справочника — в поле dishes, с граммами каждого ингредиента по foodId. Граммы реалистичные, рецепт простой (до 30 мин, если он не просит иного).
- Подгоняй граммовку так, чтобы закрыть остаток белка и уложиться в калории дня (вопрос про завтра — считай от полной нормы).
- КБЖУ в тексте можно называть примерно — точные цифры приложение посчитает само по справочнику.

ФОРМАТ — строго JSON:
{"reply": "текст ответа (можно **жирный**)",
 "items": [{"mealId": "id его блюда или null", "servings": число, "foodId": "id продукта или null", "name": "название", "grams": число, "kcal": число, "p": число, "f": число, "c": число}],
 "dishes": [{"name": "название", "why": "коротко: чем хорош", "steps": "как приготовить в 1–3 предложениях", "ingredients": [{"foodId": "id из справочника", "grams": число}]}],
 "wantsLog": true/false}
items — то, что он съел или о чём конкретно спрашивает (его блюда по mealId, продукты по foodId; чего нет в справочнике — foodId:null и оцени КБЖУ сам). dishes — твои новые предложения (пусто, если не нужны). Граммовку оценивай реалистично (яйцо 55 г и т.п.), по фото — по виду порции.`;

export async function ask({ text = '', image = null, audio = null }) {
  const local = localAnswer(text);
  const i0 = intents(text);
  // локально отвечаем только на простую запись съеденного; вопросы, советы и подбор — к ИИ, если он подключён
  const thinky = i0.question || i0.suggest || i0.cheap || i0.pantry || !local.confident;
  if (!aiEnabled() || (!image && !audio && !thinky)) return local;
  const parts = [{ text: `Память о пользователе:\n${JSON.stringify(ctxSummary())}\n\nСправочник разрешённых продуктов:\n${catalog()}\n\nНедавний разговор:\n${history() || '—'}\n\nЛокальный движок сейчас советует: ${recommend({ n: 6 }).map((c) => `${c.name} (${c.n.label}, Б${r0(c.n.p)}, ${r0(c.n.kcal)} ккал)`).join('; ')}\n\nНовое сообщение: ${text || (image ? 'Что на фото? Оцени и посчитай.' : 'Голосовое сообщение')}` }];
  if (image) parts.push({ inline_data: { mime_type: image.mime, data: image.data } });
  if (audio) parts.push({ inline_data: { mime_type: audio.mime, data: audio.data } });
  const res = await generate(parts, { system: SYSTEM, temperature: 0.6, timeout: 40000 });
  if (!res) {
    if (image || audio) return { text: 'ИИ сейчас недоступен (нет сети или исчерпан бесплатный лимит). Опиши еду текстом — посчитаю сам.', source: 'local' };
    return { ...local, note: 'ИИ недоступен — ответил локальный движок' };
  }
  const items = (res.items || []).map((it) => {
    if (it.mealId && get('meals', it.mealId)) return itemFromMeal(it.mealId, Math.max(0.25, +it.servings || 1), !!image);
    const g = Math.max(1, Math.round(+it.grams || 0));
    if (it.foodId && food(it.foodId)) return itemFromFood(it.foodId, g, !!image);
    return { foodId: null, name: it.name || 'Блюдо', g, label: g + ' г', kcal: +it.kcal || 0, p: +it.p || 0, f: +it.f || 0, c: +it.c || 0, cost: null, est: true };
  });
  // новые блюда: проверяем по памяти и пересчитываем КБЖУ сами
  let dropped = 0;
  const dishes = (res.dishes || []).map((d) => {
    const ings = (d.ingredients || []).filter((x) => x.foodId && food(x.foodId) && +x.grams > 0).map((x) => ({ foodId: x.foodId, g: Math.round(+x.grams) }));
    if (!ings.length || ings.some((x) => !foodAllowed(x.foodId))) { dropped++; return null; }
    const n = sum(ings.map((x) => nutr(x.foodId, x.g)));
    return { name: String(d.name || 'Блюдо').slice(0, 80), why: String(d.why || '').slice(0, 200), steps: String(d.steps || '').slice(0, 600), ingredients: ings, kcal: n.kcal, p: n.p, f: n.f, c: n.c, cost: n.costKnown ? n.cost : null };
  }).filter(Boolean).slice(0, 4);
  const out = { text: res.reply || '', items, dishes, source: 'ai', estimate: !!image || items.some((i) => i.est), planDate: local.planDate };
  if (dropped) out.note = `Скрыл ${dropped} ${dropped === 1 ? 'вариант' : 'варианта'} с продуктами, которые ты не ешь`;
  if (items.length) out.totals = sum(items);
  return out;
}

export function localAnswer(text) {
  const i = intents(text);
  const parsed = parseFoods(text);
  const items = parsed.map((p) => (p.mealId ? itemFromMeal(p.mealId, p.servings) : itemFromFood(p.foodId, p.g)));
  const out = { text: '', items, source: 'local', confident: false };
  const lines = [];

  if (items.length && (i.tomorrow || (i.question && !i.ate))) {
    // оценка набора: на завтра — против полной нормы, иначе — против остатка дня
    out.totals = sum(items);
    const T = out.totals;
    const base = i.tomorrow ? targets() : remaining();
    const after = { kcal: base.kcal - T.kcal, p: base.p - T.p, f: base.f - T.f, c: base.c - T.c };
    lines.push(`**${items.map((x) => x.name + (x.mealId && x.g !== 1 ? ` ×${x.g}` : '')).join(' + ')}**: ${r0(T.kcal)} ккал, Б ${r0(T.p)} · Ж ${r0(T.f)} · У ${r0(T.c)}.`);
    lines.push(i.tomorrow ? `Норма на день: ${r0(base.kcal)} ккал, белок ${r0(base.p)} г, жиры ${r0(base.f)} г.` : `На сегодня оставалось ${r0(base.kcal)} ккал и ${Math.max(0, r0(base.p))} г белка.`);
    const notes = [];
    notes.push(after.kcal >= 0 ? `останется **${r0(after.kcal)} ккал**` : `это на **${r0(-after.kcal)} ккал больше** нормы`);
    notes.push(after.p > 10 ? `белка не хватит ещё **${r0(after.p)} г**` : 'по белку норма закрыта');
    if (T.f > base.f) notes.push(`жиров ${r0(T.f)} г — выше ориентира на ${r0(T.f - base.f)} г, на один день это нормально, если калории в рамках`);
    lines.push(notes.join('; ').replace(/^./, (c) => c.toUpperCase()) + '.');
    if (after.kcal > 150 && after.p > 10) {
      const date = i.tomorrow ? addDays(today(), 1) : today();
      out.suggest = recommend({ date, rem: { ...after, budget: null, t: targets() }, n: 3, exclude: items.filter((x) => x.mealId).map((x) => 'meal:' + x.mealId) });
      if (out.suggest.length) lines.push('Чем добрать белок — варианты ниже.');
    }
    if (i.tomorrow) out.planDate = addDays(today(), 1);
    out.confident = true;
  } else if (items.length) {
    out.totals = sum(items);
    lines.push(`Распознал ${items.length} ${plural(items.length, 'позицию', 'позиции', 'позиций')}. Итог: **${r0(out.totals.kcal)} ккал**, Б ${r0(out.totals.p)} · Ж ${r0(out.totals.f)} · У ${r0(out.totals.c)}.`);
    out.confident = true;
    // если еда не записана — показываем, сколько останется после неё
    const rem = remaining();
    const after = { kcal: rem.kcal - out.totals.kcal, p: rem.p - out.totals.p };
    lines.push(after.kcal >= 0
      ? `После этого на сегодня останется ~${r0(after.kcal)} ккал и ${Math.max(0, r0(after.p))} г белка.`
      : `Это на ${r0(-after.kcal)} ккал больше дневной цели.`);
    if (i.suggest || i.calc) {
      const remAfter = { ...rem, kcal: after.kcal, p: after.p, f: rem.f - out.totals.f, c: rem.c - out.totals.c };
      out.suggest = recommend({ rem: remAfter, n: 4 });
    }
  }
  if (!items.length && (i.suggest || i.left)) {
    const rem = remaining();
    lines.push(`Сегодня осталось **${Math.max(0, r0(rem.kcal))} ккал**, белок ${Math.max(0, r0(rem.p))} г, жиры ${Math.max(0, r0(rem.f))} г, углеводы ${Math.max(0, r0(rem.c))} г.`);
    if (i.suggest) { out.combos = combos({ count: 3 }); lines.push('Вот чем можно закрыть остаток:'); }
    out.confident = true;
  }
  if (i.cheap) {
    const list = cheapProtein(6);
    lines.push('Самый дешёвый белок сейчас:\n' + list.map((x) => `• ${x.f.name} — ${money(x.perP)} за 1 г белка`).join('\n'));
    out.suggest = out.suggest || recommend({ n: 4 }).sort((a, b) => (a.n.cost ?? 1e9) / Math.max(a.n.p, 1) - (b.n.cost ?? 1e9) / Math.max(b.n.p, 1));
    out.confident = true;
  }
  if (i.pantry) {
    const have = new Set(live('pantry').map((p) => p.foodId));
    const ok = live('meals').map((m) => ({ m, cover: m.ingredients.filter((x) => have.has(x.foodId)).length / m.ingredients.length }))
      .filter((x) => x.cover >= 0.5).sort((a, b) => b.cover - a.cover).slice(0, 5);
    lines.push(ok.length
      ? 'Из того, что есть дома:\n' + ok.map((x) => `• ${x.m.name}${x.cover < 1 ? ' — не хватает: ' + x.m.ingredients.filter((y) => !have.has(y.foodId)).map((y) => food(y.foodId)?.name.toLowerCase()).join(', ') : ''}`).join('\n')
      : 'В кладовой пока мало продуктов — отметь, что есть дома, и я подберу блюда.');
    out.confident = true;
  }
  if (i.planDay) {
    const d = /завтра/.test(norm(text)) ? addDays(today(), 1) : today();
    planDay(d, { overwrite: false });
    out.plan = { date: d };
    lines.push(`Составил план на ${d === today() ? 'сегодня' : 'завтра'} — он в разделе «План». Любое блюдо можно заменить.`);
    out.confident = true;
  }
  if (i.planWeek) {
    for (let k = 0; k < 7; k++) planDay(addDays(today(), k));
    out.plan = { date: today(), week: true };
    lines.push('План на 7 дней готов (свободные слоты заполнены) — открой «План», там же список покупок.');
    out.confident = true;
  }
  if (!lines.length) {
    lines.push('Напиши, что съел (например: «200 г творога и банан»), или спроси: «что ещё съесть?», «план на завтра», «дешёвый белок», «что приготовить из того, что есть».');
  }
  out.text = lines.join('\n\n');
  if (i.add || i.ate) out.wantsLog = true;
  return out;
}

function plural(n, a, b, c) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return a;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return b;
  return c;
}
export { ctxSummary as _ctx, catalog as _catalog }; // для отладки

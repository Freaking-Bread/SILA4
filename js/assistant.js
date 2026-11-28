// Ассистент по питанию: сначала локальный разбор и расчёт (работает офлайн),
// при наличии ключа Gemini — понимание свободного текста, фото и голоса. Цифры КБЖУ всегда считает приложение.
import { state, live } from './db.js';
import { parseFoods, intents, norm } from './parse.js';
import {
  food, nutr, sum, targets, remaining, today, recommend, combos, cheapProtein, allFoods, r0, money, cur,
  dayEntries, mealNutr, planDay, planFor, addDays, SLOTS, slotName, unitLabel, recentEntries,
} from './nutrition.js';
import { generate, aiEnabled } from './ai.js';

function itemFromFood(foodId, g, est = false) {
  const f = food(foodId);
  return { foodId, name: f.name, g, label: unitLabel(f, g), ...nutr(foodId, g), est };
}

function ctxSummary() {
  const t = targets(), rem = remaining();
  return {
    цели: { ккал: t.kcal, белок: t.p, жиры: t.f, углеводы: t.c, режим: t.mode === 'cut' ? 'снижение веса с сохранением мышц' : 'поддержание' },
    вес: { текущий: r0(t.weight * 10) / 10, цель: `${state.profile.goalMin}–${state.profile.goalMax} кг`, темп_кг_в_неделю: t.rate },
    съедено_сегодня: dayEntries(today()).map((e) => `${e.name} (${r0(e.g)} г, ${r0(e.kcal)} ккал, Б${r0(e.p)})`),
    осталось: { ккал: r0(rem.kcal), белок: r0(rem.p), жиры: r0(rem.f), углеводы: r0(rem.c), бюджет: rem.budget == null ? null : money(rem.budget) },
    валюта: cur() === 'EUR' ? 'евро, Рим' : 'тенге, Караганда',
    исключить: [...(state.prefs.excluded || []), ...(state.prefs.allergies || [])],
    город: state.profile.city === 'rome' ? 'Рим' : 'Караганда',
    не_ест: Object.entries(state.prefs.foods || {}).filter(([, v]) => v.s === 'avoid').map(([id]) => food(id)?.name).filter(Boolean),
    не_пробовал: Object.entries(state.prefs.foods || {}).filter(([, v]) => v.s === 'unknown').map(([id]) => food(id)?.name).filter(Boolean),
    правила_вкуса: state.prefs.rules || [],
    приоритеты: state.prefs.ranking || [],
    любимые_блюда: live('meals').map((m) => m.name),
    дома_есть: live('pantry').map((p) => food(p.foodId)?.name).filter(Boolean),
    часто_ест: recentEntries(10).map((e) => e.name),
  };
}

function catalog() {
  return allFoods().map((f) => `${f.id}: ${f.name} — на 100 г ${f.kcal} ккал, Б${f.p} Ж${f.f} У${f.c}; порция «${f.unit}» = ${f.unitG} г`).join('\n');
}

const SYSTEM = `Ты — персональный ассистент по питанию в приложении SILA4. Отвечай только по-русски, коротко, дружелюбно, без воды.
Пользователь очень избирательный в еде — предлагай только то, что согласуется с его любимыми блюдами и тем, что он ест; никогда не предлагай исключённые продукты.
Цифры КБЖУ итогов НЕ считай в тексте — приложение посчитает их само по справочнику. Твоя задача — понять, что съедено (продукт и граммы), и дать совет.
Верни строго JSON: {"reply": "текст ответа", "items": [{"foodId": "id из справочника или null", "name": "название", "grams": число, "kcal": число, "p": число, "f": число, "c": число}], "wantsLog": true/false}
items — только то, что пользователь съел/собирается добавить (если он просит совет без еды — пустой массив). Если продукта нет в справочнике — foodId:null и оцени КБЖУ сам (на указанные граммы).
Граммовку определяй реалистично (яйцо 55 г, чизбургер 113 г и т.д.). Если на фото — оцени вес порций по фото.`;

export async function ask({ text = '', image = null, audio = null }) {
  const local = localAnswer(text);
  if (!aiEnabled() || (!image && !audio && local.confident)) return local;
  const parts = [{ text: `Контекст пользователя:\n${JSON.stringify(ctxSummary())}\n\nСправочник продуктов:\n${catalog()}\n\nЛокальный движок рекомендует сейчас: ${recommend({ n: 6 }).map((c) => `${c.name} (${c.n.label}, Б${r0(c.n.p)}, ${r0(c.n.kcal)} ккал)`).join('; ')}\n\nСообщение: ${text || (image ? 'Что на фото? Оцени и посчитай.' : 'Голосовое сообщение')}` }];
  if (image) parts.push({ inline_data: { mime_type: image.mime, data: image.data } });
  if (audio) parts.push({ inline_data: { mime_type: audio.mime, data: audio.data } });
  const res = await generate(parts, { system: SYSTEM });
  if (!res) {
    if (image || audio) return { text: 'ИИ сейчас недоступен (нет сети или исчерпан бесплатный лимит). Опиши еду текстом — посчитаю сам.', source: 'local' };
    return { ...local, note: 'ИИ недоступен — ответил локальный движок' };
  }
  const items = (res.items || []).map((it) => {
    const g = Math.max(1, Math.round(+it.grams || 0));
    if (it.foodId && food(it.foodId)) return itemFromFood(it.foodId, g, !!image);
    return { foodId: null, name: it.name || 'Блюдо', g, label: g + ' г', kcal: +it.kcal || 0, p: +it.p || 0, f: +it.f || 0, c: +it.c || 0, cost: null, est: true };
  });
  const out = { text: res.reply || '', items, source: 'ai', estimate: !!image || items.some((i) => i.est) };
  if (items.length) out.totals = sum(items);
  const i = intents(text);
  if (i.suggest || (!items.length && !text)) out.combos = combos({ count: 2 });
  return out;
}

export function localAnswer(text) {
  const i = intents(text);
  const parsed = parseFoods(text);
  const items = parsed.map((p) => itemFromFood(p.foodId, p.g));
  const out = { text: '', items, source: 'local', confident: false };
  const lines = [];

  if (items.length) {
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

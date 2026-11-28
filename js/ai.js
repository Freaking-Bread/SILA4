// Необязательный внешний ИИ: Google Gemini (бесплатный ключ из AI Studio). Ключ хранится только на устройстве.
// Любая ошибка (нет сети, лимит, сбой) → возвращаем null, и ассистент отвечает локальным движком. Платных вызовов нет:
// ключ без привязанной оплаты не может списать деньги.
import { local } from './db.js';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const PREFERRED = ['gemini-flash-latest', 'gemini-flash-lite-latest'];

export const aiKey = () => local.get('gemini_key', '');
export const aiEnabled = () => !!aiKey() && local.get('ai_on', true);

let cooldownUntil = 0;

async function listModels(key) {
  const cached = local.get('gemini_models');
  if (cached && cached.t > Date.now() - 7 * 864e5) return cached.list;
  try {
    const r = await fetch(`${BASE}/models?pageSize=200&key=${encodeURIComponent(key)}`);
    if (!r.ok) return PREFERRED;
    const j = await r.json();
    const names = (j.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => m.name.replace('models/', ''))
      .filter((n) => /flash/.test(n) && !/image|tts|live|audio|thinking|exp/.test(n));
    // свежие версии вперёд: сначала flash, затем flash-lite
    const score = (n) => (/lite/.test(n) ? 1 : 0) * 100 - parseFloat((n.match(/(\d+(?:\.\d+)?)/) || [0, 0])[1]);
    const list = [...new Set([...PREFERRED, ...names.sort((a, b) => score(a) - score(b))])].slice(0, 6);
    local.set('gemini_models', { t: Date.now(), list });
    return list;
  } catch { return PREFERRED; }
}

export async function testKey(key) {
  try {
    const r = await fetch(`${BASE}/models?pageSize=5&key=${encodeURIComponent(key)}`);
    return r.ok;
  } catch { return false; }
}

// parts: [{text}] или [{inline_data:{mime_type,data}}]
export async function generate(parts, { system = '', json = true, timeout = 25000, temperature = 0.4 } = {}) {
  const key = aiKey();
  if (!key || !navigator.onLine || Date.now() < cooldownUntil) return null;
  const models = await listModels(key);
  for (const model of models) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const r = await fetch(`${BASE}/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: system ? { parts: [{ text: system }] } : undefined,
          contents: [{ role: 'user', parts }],
          generationConfig: { temperature, ...(json ? { responseMimeType: 'application/json' } : {}) },
        }),
      });
      clearTimeout(timer);
      if (r.status === 429 || r.status >= 500 || r.status === 404) continue; // лимит или модель недоступна → следующая
      if (!r.ok) return null;
      const j = await r.json();
      const text = j.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
      if (!text) continue;
      local.set('gemini_last_model', model);
      if (!json) return text;
      try { return JSON.parse(text.replace(/^```json\s*|```$/g, '')); } catch { continue; }
    } catch { clearTimeout(timer); continue; }
  }
  cooldownUntil = Date.now() + 60_000; // все модели отказали — минуту не дёргаем
  return null;
}

export function blobToBase64(blob) {
  return new Promise((res) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result).split(',')[1]);
    fr.readAsDataURL(blob);
  });
}

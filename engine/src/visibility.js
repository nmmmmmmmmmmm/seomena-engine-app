// SEO MENA Engine — AI visibility tracker ("share of AI voice").
// Asks real AI answer engines the questions customers ask, several times each, and measures whether a brand is
// mentioned, where it ranks against competitors and which sites the engines cite.
// Why several runs: answers vary from run to run. The GEO study sampled 5 answers per query; Kumar & Lakkaraju (2024)
// measured rank over 200 runs with shuffled inputs. One answer is an anecdote, not a measurement.
// Keys come from the environment (never from chat or code): OPENAI_API_KEY, GEMINI_API_KEY, PERPLEXITY_API_KEY, ANTHROPIC_API_KEY.

// Models checked on the vendors' pages on 23 Dec 2026 (research/evidence/R4-models-prices-apis.md). GPT-6 Luna is the default of
// ChatGPT Free and Go. An API answer is not the consumer app: the apps add their own instructions, location and search set-up.
export const ENGINES = {
  openai: { key: 'OPENAI_API_KEY', model: 'gpt-6-luna', label: 'ChatGPT (OpenAI, web search)' },
  gemini: { key: 'GEMINI_API_KEY', model: 'gemini-3.5-flash-lite', label: 'Gemini (Google Search grounding)' },
  perplexity: { key: 'PERPLEXITY_API_KEY', model: 'perplexity/sonar', label: 'Perplexity (Sonar)' },
  claude: { key: 'ANTHROPIC_API_KEY', model: 'claude-haiku-5-5', label: 'Claude (web search)' },
};
// Our defaults until app 0.6.0. They were saved with every settings file and client file, so a saved one means "the default".
//   gpt-4.1-mini: OpenAI switches it off on 14 Jan 2027. gemini-2.5-flash: ended 1 Dec 2026, Google sends it to another model.
//   sonar: the old Perplexity address lost support on 27 Sep 2026. claude-haiku-4-5: still works, replaced by a cheaper model.
const OLD_DEFAULTS = { openai: /^gpt-4\.1-mini(-2025-04-14)?$/, gemini: /^gemini-2\.5-flash$/, perplexity: /^sonar$/, claude: /^claude-haiku-4-5(-20251001)?$/ };
/** The model to ask: the one that was chosen, or today's default. */
export const currentModel = (engine, chosen) => { const m = String(chosen || '').trim(); return !m || (OLD_DEFAULTS[engine] && OLD_DEFAULTS[engine].test(m)) ? ENGINES[engine].model : m; };

const norm = (s) => String(s || '').toLowerCase().normalize('NFKC').replace(/[ً-ْٰـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[​-‏‪-‮⁦-⁩]/g, '');
const hostOf = (u) => { try { return new URL(u).host.toLowerCase().replace(/^www\./, ''); } catch (e) { return ''; } };
const sleep = (ms, signal) => new Promise((r) => { const t = setTimeout(done, ms); function done() { clearTimeout(t); if (signal) signal.removeEventListener('abort', done); r(); } if (signal) signal.addEventListener('abort', done, { once: true }); });
// Optional cancel: an AbortSignal stops the run; askEngine and trackVisibility then reject with an AbortError.
const abortError = () => { const e = new Error('Visibility run cancelled'); e.name = 'AbortError'; return e; };

// 95% Wilson interval for a proportion — honest error bars for small samples.
export function wilson(k, n, z = 1.96) {
  if (!n) return [0, 0];
  const p = k / n; const d = 1 + (z * z) / n; const c = p + (z * z) / (2 * n); const m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (c - m) / d), Math.min(1, (c + m) / d)].map((x) => Math.round(x * 100) / 100);
}

function collect(o, texts, urls, d = 0) {
  if (!o || d > 12) return;
  if (Array.isArray(o)) { o.forEach((x) => collect(x, texts, urls, d + 1)); return; }
  if (typeof o !== 'object') return;
  for (const [k, v] of Object.entries(o)) {
    if ((k === 'text' || k === 'output_text') && typeof v === 'string') texts.push(v);
    else if ((k === 'url' || k === 'uri') && typeof v === 'string' && /^https?:/i.test(v)) urls.push(v);
    else if (k === 'citations' && Array.isArray(v) && v.every((x) => typeof x === 'string')) v.forEach((x) => urls.push(x));
    else if (v && typeof v === 'object') collect(v, texts, urls, d + 1);
  }
}

// One question to one engine → { text, urls, model, error }. model is what the engine says answered; it can differ from the name asked for.
export async function askEngine(engine, prompt, { keys = {}, models = {}, fetch: f = fetch, timeout = 60000, signal = null } = {}) {
  const E = ENGINES[engine]; if (!E) return { error: 'unknown engine ' + engine };
  const key = keys[engine] || (typeof process !== 'undefined' && process.env[E.key]);
  if (!key) return { error: 'no key (' + E.key + ')', skipped: true };
  const model = currentModel(engine, models[engine]);
  let url; let init;
  if (engine === 'openai') { url = 'https://api.openai.com/v1/responses'; init = { headers: { authorization: 'Bearer ' + key }, body: { model, input: prompt, tools: [{ type: 'web_search' }] } }; }
  if (engine === 'gemini') { url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`; init = { headers: {}, body: { contents: [{ role: 'user', parts: [{ text: prompt }] }], tools: [{ google_search: {} }] } }; }
  if (engine === 'perplexity') { url = 'https://api.perplexity.ai/v1/agent'; init = { headers: { authorization: 'Bearer ' + key }, body: { model: /\//.test(model) ? model : 'perplexity/' + model, input: prompt, tools: [{ type: 'web_search' }] } }; }
  if (engine === 'claude') { url = 'https://api.anthropic.com/v1/messages'; init = { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body: { model, max_tokens: 4000 /* thinking counts too on Claude 5 */, messages: [{ role: 'user', content: prompt }], tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 3 }] } }; }
  if (signal && signal.aborted) throw abortError();
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), timeout);
  const onCancel = signal ? () => ctrl.abort() : null; if (onCancel) signal.addEventListener('abort', onCancel, { once: true });
  try {
    const r = await f(url, { method: 'POST', headers: { 'content-type': 'application/json', ...init.headers }, body: JSON.stringify(init.body), signal: ctrl.signal });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { error: 'HTTP ' + r.status + ' ' + String((j.error && (j.error.message || j.error)) || '').slice(0, 160) };
    const texts = []; const urls = [];
    if (engine === 'perplexity') { const out = Array.isArray(j.output) ? j.output : []; collect(out.filter((o) => o.type === 'message'), texts, urls); collect(out.filter((o) => o.type !== 'message'), [], urls); }
    else if (engine === 'gemini') { const c = (j.candidates || [])[0] || {}; ((c.content || {}).parts || []).forEach((p) => p.text && texts.push(p.text)); (((c.groundingMetadata || {}).groundingChunks) || []).forEach((g) => g.web && urls.push(g.web.title && !/^https?:/.test(g.web.title) && /\./.test(g.web.title) ? 'https://' + g.web.title + '/' : g.web.uri)); }
    else if (engine === 'openai') { collect(j.output || j, texts, urls); }
    else { collect((j.content || []).filter((b) => b.type === 'text'), texts, urls); collect((j.content || []).filter((b) => b.type !== 'text'), [], urls); }
    const text = texts.join('\n').trim(); const answered = String(j.model || j.modelVersion || model);
    if (!text) return { error: 'empty answer from ' + answered }; // not the same as "the brand was not named"
    return { text, urls: [...new Set(urls)], model: answered };
  } catch (e) {
    if (signal && signal.aborted) throw abortError();
    return { error: e.name === 'AbortError' ? 'timeout' : String(e.message || e).slice(0, 160) };
  } finally { clearTimeout(t); if (onCancel) signal.removeEventListener('abort', onCancel); }
}

// Where does each entity appear in one answer? → [{ name, pos }] sorted by first mention
export function mentions(text, entities) {
  const T = norm(text); const out = [];
  for (const e of entities) {
    let pos = -1;
    for (const a of [e.name, ...(e.aliases || []), e.domain].filter(Boolean)) { const i = T.indexOf(norm(a)); if (i !== -1 && (pos === -1 || i < pos)) pos = i; }
    if (pos !== -1) out.push({ name: e.name, pos });
  }
  return out.sort((a, b) => a.pos - b.pos).map((m, i) => ({ ...m, rank: i + 1 }));
}

// config: { brand: {name, aliases, domain}, competitors: [...], prompts: ["..." | {text, lang, topic}], engines: [...], runs: 3, models: {} }
export async function trackVisibility(config, { keys = {}, fetch: f = fetch, delay = 400, log = () => {}, signal = null } = {}) {
  const brand = config.brand; const comps = config.competitors || [];
  const entities = [brand, ...comps];
  const engines = (config.engines || Object.keys(ENGINES)).filter((e) => ENGINES[e]);
  const runs = Math.max(1, Math.min(10, config.runs || 3));
  const prompts = (config.prompts || []).map((p) => (typeof p === 'string' ? { text: p } : p));
  const answers = []; const skipped = new Set(); const errors = [];
  for (const eng of engines) {
    for (const p of prompts) {
      for (let r = 0; r < runs; r++) {
        if (skipped.has(eng)) break;
        if (signal && signal.aborted) throw abortError();
        log(`${eng} · run ${r + 1}/${runs} · ${p.text.slice(0, 60)}`);
        const a = await askEngine(eng, p.text, { keys, models: config.models || {}, fetch: f, signal });
        if (a.skipped) { skipped.add(eng); break; }
        if (a.error) { errors.push({ engine: eng, prompt: p.text, error: a.error }); continue; }
        const m = mentions(a.text, entities);
        const cited = a.urls.map(hostOf).filter(Boolean);
        answers.push({ engine: eng, model: a.model, at: new Date().toISOString(), prompt: p.text, lang: p.lang || (/[؀-ۿ]/.test(p.text) ? 'ar' : 'en'), run: r + 1, mentions: m, brandRank: (m.find((x) => x.name === brand.name) || {}).rank || null, brandCited: brand.domain ? cited.some((h) => h === brand.domain.replace(/^www\./, '') || h.endsWith('.' + brand.domain.replace(/^www\./, ''))) : false, cited, chars: a.text.length, excerpt: a.text.slice(0, 600) });
        if (delay) await sleep(delay, signal);
      }
    }
  }
  if (signal && signal.aborted) throw abortError();
  return { ...summarise(answers, entities, brand), config: { brand, competitors: comps, engines, runs, prompts: prompts.map((p) => p.text), models: Object.fromEntries(engines.map((e) => [e, currentModel(e, (config.models || {})[e])])) }, skipped: [...skipped], errors, answers, at: new Date().toISOString() };
}

export function summarise(answers, entities, brand) {
  const by = (list) => {
    const n = list.length; const k = list.filter((a) => a.brandRank).length; const c = list.filter((a) => a.brandCited).length;
    const ranks = list.map((a) => a.brandRank).filter(Boolean);
    const ent = {}; for (const e of entities) ent[e.name] = list.filter((a) => a.mentions.some((m) => m.name === e.name)).length;
    const totalMentions = Object.values(ent).reduce((s, x) => s + x, 0);
    return { answers: n, mentioned: k, mentionRate: n ? Math.round((k / n) * 100) / 100 : 0, ci95: wilson(k, n), citedRate: n ? Math.round((c / n) * 100) / 100 : 0, avgRank: ranks.length ? Math.round((ranks.reduce((s, x) => s + x, 0) / ranks.length) * 10) / 10 : null, shareOfVoice: totalMentions ? Math.round((ent[brand.name] / totalMentions) * 100) / 100 : 0, entities: ent };
  };
  const engines = [...new Set(answers.map((a) => a.engine))];
  const prompts = [...new Set(answers.map((a) => a.prompt))];
  const domains = (list) => { const m = new Map(); for (const a of list) for (const h of new Set(a.cited)) m.set(h, (m.get(h) || 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([host, n]) => ({ host, answers: n })); };
  return {
    overall: by(answers),
    byEngine: Object.fromEntries(engines.map((e) => { const list = answers.filter((a) => a.engine === e); return [e, { ...by(list), models: [...new Set(list.map((a) => a.model).filter(Boolean))] }]; })),
    byPrompt: prompts.map((p) => ({ prompt: p, ...by(answers.filter((a) => a.prompt === p)) })),
    topCited: domains(answers),
    // sites the engines trust when they do NOT mention the brand → where to get listed, quoted or reviewed
    gapSources: domains(answers.filter((a) => !a.brandRank)).filter((d) => !brand.domain || !d.host.endsWith(brand.domain.replace(/^www\./, ''))),
  };
}

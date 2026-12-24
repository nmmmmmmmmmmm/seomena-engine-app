// AI visibility test: the same questions several times on every AI engine whose key is saved, with the app's own request and the
// models the app uses today. It costs money, so it runs only with an approved amount and stops before it would pass that amount.
// Every question is counted at its high price before it is sent. A question without an answer stays counted that way, because the
// engine may have charged it; an answer is counted at what it really cost.
// Saved per answer: text, sources, the model that really answered, the tokens and searches billed, and the raw reply.
import { askEngine, currentModel } from '../../engine/src/visibility.js';

export const ENGINE_KEYS = { openai: 'openai', gemini: 'gemini', perplexity: 'perplexity', claude: 'anthropic' };
export const NAMES = { openai: 'ChatGPT (OpenAI)', gemini: 'Gemini', perplexity: 'Perplexity', claude: 'Claude' };
/** Dollars per million tokens in and out, and per search. Vendors' price pages, 23 Dec 2026 (research/evidence/R4-models-prices-apis.md). A model that is not here is never asked. */
const PRICES = [[/^gpt-4\.1-mini/, 0.4, 1.6, 0.01], [/^gpt-6-luna/, 0.1, 0.5, 0.01], [/^chat-latest/, 5, 30, 0.01], [/^gemini-3\.5-flash-lite/, 0.3, 2.5, 0], [/^gemini-2\.5-flash-lite/, 0.1, 0.4, 0], [/^gemini-2\.5-flash/, 0.3, 2.5, 0], [/^gemini-4-hydrogen/, 1.5, 7.5, 0], [/^(perplexity\/)?sonar$/, 0.25, 2.5, 0.0025], [/^claude-haiku-4-5/, 1, 5, 0.01], [/^claude-haiku-5-5/, 0.1, 0.5, 0.01], [/^claude-sonnet-5-6/, 2, 10, 0.01]];
/** One question, low and high: tokens in, tokens out, searches. The same report; assumptions, not vendor figures. */
const SIZE = { openai: [[2030, 500, 1], [24030, 1500, 3]], gemini: [[30, 500, 0], [5030, 1500, 0]], perplexity: [[2030, 500, 1], [24030, 1000, 3]], claude: [[8000, 800, 1], [50000, 2500, 3]] };
/** The two models of app 0.6.0 wrote no hidden thinking. */
const OLDER = [[/^gpt-4\.1-mini/, [[8030, 500, 1], [24030, 500, 3]]], [/^claude-haiku-4-5/, [[6000, 500, 1], [38000, 600, 3]]]];
const sizeOf = (engine, model) => (OLDER.find(([rx]) => rx.test(model || '')) || [])[1] || SIZE[engine];
const priceOf = (model) => PRICES.find(([rx]) => rx.test(model || ''));
/** Dollars for one question, low and high, or null when the price of the model is not known. */
export function perCall(engine, model) { const p = priceOf(model); return p ? sizeOf(engine, model).map(([i, o, s]) => (i * p[1] + o * p[2]) / 1e6 + s * p[3]) : null; }

/** What the reply says about its own cost. */
export function usageOf(engine, j = {}) {
  const n = (x) => Number(x) || 0; const u = j.usage || {};
  if (engine === 'openai') return { model: j.model || '', input: n(u.input_tokens), output: n(u.output_tokens), searches: (j.output || []).filter((o) => o.type === 'web_search_call').length };
  if (engine === 'gemini') { const g = j.usageMetadata || {}; const c = (j.candidates || [])[0] || {}; return { model: j.modelVersion || '', input: n(g.promptTokenCount) + n(g.toolUsePromptTokenCount), output: n(g.candidatesTokenCount) + n(g.thoughtsTokenCount), searches: ((c.groundingMetadata || {}).webSearchQueries || []).length }; }
  if (engine === 'perplexity') return { model: j.model || '', input: n(u.prompt_tokens || u.input_tokens), output: n(u.completion_tokens || u.output_tokens), searches: n(u.num_search_queries) || 1, stated: u.cost && u.cost.total_cost != null ? n(u.cost.total_cost) : null };
  return { model: j.model || '', input: n(u.input_tokens) + n(u.cache_read_input_tokens) + n(u.cache_creation_input_tokens), output: n(u.output_tokens), searches: n((u.server_tool_use || {}).web_search_requests) };
}
/** Dollars for one reply: the engine's own figure if it gives one, else tokens and searches at list price, else the high case of the model that was asked. */
export function costOf(engine, use, asked) {
  if (use.stated != null) return use.stated;
  const p = priceOf(use.model) || priceOf(asked); if (!p || !(use.input + use.output)) return perCall(engine, asked)[1];
  const billed = /^gpt-4\.1-mini/.test(use.model) ? Math.max(use.input, use.searches * 8000) : use.input; // OpenAI bills 8,000 tokens per search on this model
  return (billed * p[1] + use.output * p[2]) / 1e6 + use.searches * p[3];
}

export const aiFile = (engine, q, run) => `ai/${engine}-q${String(q).padStart(2, '0')}-r${run}.json`;
const pairs = (plan) => Array.from({ length: plan.runs }, (_, r) => plan.questions.map((q) => ({ q, run: r + 1 }))).flat();

const modelOf = (e, models) => currentModel(e, models[e]);
/** What is still to ask and what it would cost. keys: { openai, gemini, perplexity, claude }; noPrice = engines left out because the price of their model is not known. */
export function aiCost({ plan, keys, models = {}, store }) {
  const withKey = Object.keys(ENGINE_KEYS).filter((e) => keys[e]); const engines = withKey.filter((e) => perCall(e, modelOf(e, models)));
  const rows = engines.map((e) => { const PER = perCall(e, modelOf(e, models)); const calls = pairs(plan).filter(({ q, run }) => !store.has(aiFile(e, q.n, run))).length; return { engine: e, name: NAMES[e], model: modelOf(e, models), calls, low: calls * PER[0], high: calls * PER[1] }; });
  const sum = (k) => rows.reduce((s, r) => s + r[k], 0); return { rows, calls: sum('calls'), low: sum('low'), high: Math.ceil(sum('high') * 100) / 100, noPrice: withKey.filter((e) => !engines.includes(e)).map((e) => `${NAMES[e]} (${modelOf(e, models)})`) };
}

export async function collectAi({ plan, keys, models = {}, maxUsd, fetch: f, store, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => new Date(), onLine = () => {} }) {
  if (!(maxUsd > 0)) throw new Error('The paid AI test was not approved.');
  const spent = { usd: 0, calls: 0, open: {}, ...(store.has('ai/spent.json') ? store.readJson('ai/spent.json') : {}) }; const keep = () => store.json('ai/spent.json', spent); const stopped = {};
  for (const usd of Object.values(spent.open)) spent.usd += usd; spent.open = {}; const before = spent.usd; // sent just before the program was stopped
  const engines = Object.keys(ENGINE_KEYS).filter((e) => keys[e] && perCall(e, modelOf(e, models)));
  const most = Object.fromEntries(engines.map((e) => [e, perCall(e, modelOf(e, models))[1]])); // the high case, or the dearest answer so far
  const room = (e) => spent.usd - before + Object.values(spent.open).reduce((a, b) => a + b, 0) + most[e] <= maxUsd + 1e-9;
  let failure = null; // a file that cannot be written: every engine stops, so nothing is paid for and lost
  await Promise.all(engines.map(async (e) => { try {
    let errors = 0; let done = 0; const todo = pairs(plan).filter(({ q, run }) => !store.has(aiFile(e, q.n, run)));
    for (const { q, run } of todo) {
      if (failure) break; if (!room(e)) { stopped[e] = 'the approved amount is reached'; break; }
      let raw = null; const t0 = Date.now(); const model = modelOf(e, models); spent.open[e] = most[e]; keep();
      const listen = async (url, init) => { const r = await f(url, init); const text = store.clean(await r.text()); try { raw = JSON.parse(text); } catch { raw = null; } return new Response(text, { status: r.status, headers: { 'content-type': 'application/json' } }); };
      const a = await askEngine(e, q.text, { keys, models: { [e]: model }, fetch: listen, timeout: 120000 });
      delete spent.open[e]; if (a.error && !/^HTTP \d/.test(a.error)) spent.usd += most[e]; keep(); // a refused question is free
      if (a.error) { errors++; onLine(`${NAMES[e]}: question ${q.n}, run ${run}: ${store.clean(a.error).slice(0, 140)}`); if (errors >= 3) { stopped[e] = `three errors in a row, last: ${store.clean(a.error).slice(0, 160)}`; break; } await sleep(4000 * errors); continue; }
      errors = 0; const use = usageOf(e, raw || {}); const usd = costOf(e, use, model); most[e] = Math.max(most[e], usd); spent.usd += usd; spent.calls++; keep();
      store.json(aiFile(e, q.n, run), { engine: e, asked: model, answered: use.model, n: q.n, lang: q.lang, question: q.text, run, at: now().toISOString(), ms: Date.now() - t0, text: a.text, urls: a.urls, usage: use, usd, raw });
      if (++done % 10 === 0 || done === todo.length) onLine(`${NAMES[e]}: ${done} of ${todo.length} answers, $${spent.usd.toFixed(2)} spent in all`);
      await sleep(400);
    }
  } catch (err) { failure ||= err; } }));
  if (failure) throw failure;
  const rows = readAi(store); const per = Object.fromEntries(engines.map((e) => [e, rows.filter((r) => r.engine === e).length]));
  return { asked: engines.length * plan.questions.length * plan.runs, saved: rows.length, perEngine: per, usd: Math.round(spent.usd * 1000) / 1000, stopped };
}
export const readAi = (store) => store.list('ai').filter((f) => /-q\d+-r\d+\.json$/.test(f)).map((f) => store.readJson('ai/' + f));

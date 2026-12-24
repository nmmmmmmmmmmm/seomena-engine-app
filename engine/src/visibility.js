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

// Letters written the same way on both sides (أ إ آ, ى, ة, ؤ, ئ; no vowel signs, no hidden marks). Capital letters stay: "Smile" is a name.
const even = (s) => String(s || '').normalize('NFKC').replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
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

// One question to one engine → { text, urls, read, model, error }. urls: websites the answer cites. read: websites its search returned that
// the answer does not cite. model is what the engine says answered; it can differ from the name asked for.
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
    const texts = []; const urls = []; const read = []; const link = (x) => x && (x.url || x.uri);
    if (engine === 'perplexity') {
      const out = Array.isArray(j.output) ? j.output : []; collect(out.filter((o) => o.type === 'message'), texts, urls); collect(out.filter((o) => o.type !== 'message'), [], read);
      // [2] or [web:2] in the text means the search result with id 2 (docs.perplexity.ai, "Migrate from Sonar", read 25 Dec 2026).
      const results = out.filter((o) => Array.isArray(o.results)).flatMap((o) => o.results).filter(Boolean); const byId = new Map(results.filter((r) => r.id != null).map((r) => [String(r.id), r]));
      for (const m of texts.join('\n').matchAll(/\[(?:[a-z]+:)?(\d{1,3})\]/gi)) { const r = byId.size ? byId.get(m[1]) : results[Number(m[1]) - 1]; if (link(r)) urls.push(link(r)); }
    } else if (engine === 'gemini') {
      const c = (j.candidates || [])[0] || {}; const G = c.groundingMetadata || {}; ((c.content || {}).parts || []).forEach((p) => p.text && texts.push(p.text));
      const used = new Set((G.groundingSupports || []).flatMap((s) => s.groundingChunkIndices || [])); // the sources behind a sentence of the answer
      (G.groundingChunks || []).forEach((g, i) => { if (g.web) (!used.size || used.has(i) ? urls : read).push(g.web.title && !/^https?:/.test(g.web.title) && /\./.test(g.web.title) ? 'https://' + g.web.title + '/' : g.web.uri); });
    } else if (engine === 'openai') { const out = j.output || j; if (Array.isArray(out)) { collect(out.filter((o) => o.type === 'message'), texts, urls); collect(out.filter((o) => o.type !== 'message'), [], read); } else collect(out, texts, urls); }
    else { collect((j.content || []).filter((b) => b.type === 'text'), texts, urls); collect((j.content || []).filter((b) => b.type !== 'text'), [], read); }
    const text = texts.join('\n').trim(); const answered = String(j.model || j.modelVersion || model); const cited = new Set(urls);
    if (!text) return { error: 'empty answer from ' + answered }; // not the same as "the brand was not named"
    return { text, urls: [...cited], read: [...new Set(read)].filter((u) => !cited.has(u)), model: answered };
  } catch (e) {
    if (signal && signal.aborted) throw abortError();
    return { error: e.name === 'AbortError' ? 'timeout' : String(e.message || e).slice(0, 160) };
  } finally { clearTimeout(t); if (onCancel) signal.removeEventListener('abort', onCancel); }
}

const escape_ = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isAr = (s) => /[\u0621-\u064A]/.test(s);
// Everyday Arabic words that are also names of businesses. Such a word, or one of up to three letters, is a name only where the answer
// shows it as one: after a kind of business, in quotes or bold, or at the start of a line.
const EVERYDAY = new Set('النور نور الحياه حياه الامل امل الشفاء شفاء السلام سلام الابتسامه ابتسامه بسمه الجمال جمال البشره بشره الصحه صحه العنايه عنايه الرعايه رعايه لمسه الحديثه الحديث المتقدم المتقدمه الدوليه الدولي الشامل الشامله الراحه راحه الثقه ثقه المستقبل القمه قمه النخبه نخبه التميز تميز الاسنان اسنان الجلديه جلديه طبيب عياده مركز'.split(' '));
const KIND = '(?:عياده|عيادات|مركز|مراكز|مستشفي|مجمع|شركه|موسسه|مختبر|مختبرات|صيدليه|مطعم|معهد|اكاديميه|متجر|مكتب|فندق|clinics?|cent(?:er|re)|hospital|company|agency)';
const SHOWN = new RegExp(`(?:${KIND}\\s+|(?:منها|مثل|وهي|ابرزها|اشهرها|such as|including)\\s*:?\\s+|[«"“'*_\`]|(?:^|\\n)\\s*(?:[-•*#]+|\\d{1,2}[.)-])?\\s*)$`, 'iu');
const TITLE = '(?:ا\\.\\s?د|د|دكتوره?|الدكتوره?|dr|doctor|prof|professor)'; const IS_TITLE = new RegExp(`^${TITLE}\\.?$`, 'iu');
/** The ways a name can stand in a text: whole words, with the Arabic letters that are written onto a word (و ف ب ل ك, ال). "Dr. Lina Haddad", "Dr Lina Haddad", «د.لينا حداد»
 *  and «الدكتورة لينا حداد» are one name; «عبد الرحمن» and «عبدالرحمن», "&" and "and" too. */
function patternOf(alias) {
  let words = even(alias).trim().replace(new RegExp(`(?<!\\p{L})(${TITLE}\\.)(?=\\p{L})`, 'giu'), '$1 ').split(/[\s"«»“”*_-]+/).filter(Boolean); const others = words.filter((w) => !IS_TITLE.test(w)).length;
  if (others >= 2 && IS_TITLE.test(words[0])) words = words.slice(1); if (!words.length) return null;
  const GAP = '[\\s"«»“”*_-]'; const joins = /^(?:و?عبد|و?ابو|ابن|ام|abu|abdul|abdel|al|el)$/i;
  // A title can be left out beside a full name; "Dr. Haddad" is not "Haddad Sweets".
  const part = (w, i) => {
    const last = i === words.length - 1; if (IS_TITLE.test(w)) return last ? escape_(w) : `(?:${TITLE}\\.?${GAP}*)${others >= 2 ? '?' : ''}`;
    return (/^(?:&|and|و)$/i.test(w) ? '(?:&|and|و)' : escape_(w)) + (last ? '' : GAP + (joins.test(w) ? '*' : '+'));
  };
  const body = words.map(part).join(''); const one = words.length === 1;
  const start = isAr(words[0]) ? (/^ال/.test(words[0]) ? `(?:[وفبلك]{0,2}|[وف]?لل(?=${body.slice(2)}))(?:${body}|${body.slice(2)}(?<=لل${body.slice(2)}))` : `[وف]?[بلك]?(?:ال)?${body}`) : body;
  return { rx: new RegExp(`(?<![\\p{L}\\p{N}])(?:${start})(?![\\p{L}\\p{N}])`, 'giu'), capital: isAr(words[0]) || !/^\p{Lu}/u.test(words[0]) ? null : one ? /^\p{Lu}/u : /\p{Lu}/u, weak: one && isAr(words[0]) && (words[0].replace(/^ال/, '').length <= 3 || EVERYDAY.has(words[0])) };
}
// "I found nothing about Nour Clinic" names the clinic, but the engine does not know or recommend it.
const NOTHING = /(?:^|[\s،,(])و?(?:لم|لا|ما|لن|ليس|ليست)\s+(?:\S+\s+){0,3}?(?:اجد|نجد|اعثر|نعثر|يعثر|العثور|اعرف|نعرف|املك|نملك|لدي|لدينا|تتوفر|يتوفر|تتوافر|يتوافر|توجد|يوجد|تظهر|يظهر|اتمكن|نتمكن|استطع|نستطع|استطيع|نستطيع)(?=\s)|\b(?:(?:could|can|did|do|was|were|am|are|have|has)(?:n['’]t| not)|cannot|unable to|not able to)\b[^.!?\n]{0,50}\b(?:find|found|locate|verify|confirm|know|aware|familiar)\b|\b(?:do|does)(?:n['’]t| not)\s+(?:\w+\s+)?have\b[^.!?\n]{0,40}\b(?:information|info|details|data|records?|knowledge|access)\b|\b(?:did|does)(?:n['’]t| not)\s+(?:return|show|bring up|turn up|yield|give)\b|\blacks?\s+(?:\w+\s+){0,2}(?:information|details|data)\b|\bno\b[^.!?\n]{0,30}\b(?:information|info|reviews?|details|data|results?|records?|listings?|mentions?|evidence|called|named|by the name)\b/iu;
// What was not found is one detail ("exact prices for Nour Clinic") or a ranking, not the business; or the sentence goes on about it ("..., but it has 4.8 stars").
const ASIDE = /\b(?:prices?|pricing|costs?|fees|opening hours|phone|address|rank\w*|best|official|single|definitive)\b|(?<!\p{L})(?:اسعار\p{L}*|سعر\p{L}*|تكلفه|ساعات|رقم|عنوان|ترتيب\p{L}*|تصنيف\p{L}*|افضل|احسن)(?!\p{L})/iu;
const GOES_ON = /^[^.!?؟\n]{0,60}?[،,;–—]?\s*(?:(?:but|however|though|although),?\s+(?:it|they|he|she|the (?:clinic|center|centre|doctor))\b|و?لكن(?:ها|ه|هم)(?!\p{L})|الا ان(?:ها|ه)|غير ان(?:ها|ه))/iu;
const NOTHING_AFTER = /^[\s:،,–—*»"”)-]*(?:و?(?:لم|لا)\s+(?:\S+\s+)?(?:اجد|نجد|اعثر|نعثر|يعثر|العثور|تتوفر|يتوفر|تتوافر|توجد|يوجد|تظهر|يظهر|ترد)(?=\s)|(?:(?:i|we)\s+)?(?:(?:could|can|did|does|was|is)(?:n['’]t| not)|cannot)\s+(?:be\s+)?(?:find|found|verified|confirmed|located|listed|show up|appear (?:in|on)))/iu;
const TURN = /(?:[\s،,;:]|^)(?:و?من (?:ال)?(?:عيادات|مراكز|اطباء|ابرز|اشهر|اهم|بين)(?: \p{L}+)?|لكن|ولكن|بل|لذلك|لذا|بينما|انما|و?من الخيارات|و?منها|و?انصح|و?ننصح|و?اقترح|و?نقترح|و?يمكنك|but|however|instead|so|therefore|while|though|recommend|suggest|consider|options? (?:include|are)|such as|try)(?=[\s،,:])/giu; const BETTER = /(?:افضل|احسن|اشهر|اقدم|اكبر)\s+من|\b(?:better|more|other)\s+(?:\S+\s+)?than\b/iu;
const denied = (text, from, to) => {
  let a = text.slice(0, from).split(/[.!?؟\n]/).pop(); const turns = [...a.matchAll(TURN)]; if (turns.length) a = a.slice(turns[turns.length - 1].index + 1);
  const none = NOTHING.exec(a); const rest = text.slice(to); if (none && (ASIDE.test(a.slice(none.index)) || GOES_ON.test(rest))) return false;
  return (!!none && !BETTER.test(a)) || NOTHING_AFTER.test(text.slice(to).split(/[.!?؟\n]/)[0]);
};

/**
 * Where does each business appear in one answer? → [{ name, pos, rank }], sorted by first mention. Whole words only («النورس» is not
 * «النور», "Nourhan" is not "Nour"), and an answer that only says it found nothing about a business does not name it.
 */
export function mentions(text, entities) {
  const T = even(text); const out = [];
  for (const e of entities) {
    let pos = -1; const found = (from, to) => { if ((pos === -1 || from < pos) && !denied(T, from, to)) pos = from; };
    for (const alias of [e.name, ...(e.aliases || [])].filter(Boolean)) {
      const P = patternOf(alias); if (!P) continue;
      for (const m of T.matchAll(P.rx)) if ((!P.capital || P.capital.test(m[0])) && (!P.weak || SHOWN.test(T.slice(Math.max(0, m.index - 40), m.index)))) found(m.index, m.index + m[0].length);
    }
    if (e.domain) for (const m of T.matchAll(new RegExp(`(?<![\\p{L}\\p{N}-])${escape_(String(e.domain).toLowerCase().replace(/^www\./, ''))}(?![\\p{L}\\p{N}-])`, 'giu'))) found(m.index, m.index + m[0].length);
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

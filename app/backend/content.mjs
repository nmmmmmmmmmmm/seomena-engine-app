// Content Editor backend: competitor pages -> content model -> live Content Score; import a page as a draft; AI answer facts
// and AI fan-out sub-queries (Anthropic key); Serper (optional key) for Google's top results; projects saved as JSON.
// All network calls run here (main process). Competitor pages are fetched like a browser visit, following robots.txt.
import { DOMParser } from 'linkedom';
import { mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';
import { parseRobots, rulesFor, robotsAllowed } from '../../engine/src/engine.js';
import { bodyText, wholePage } from '../../engine/src/decode.js';
import { readPage, readDraft, pageToDraft, finishPage } from '../../engine/src/page.js';
import { buildModel } from '../../engine/src/terms.js';
import { scoreDraft, competitorScores } from '../../engine/src/score.js';
import { templateQueries, fanoutCoverage } from '../../engine/src/fanout.js';
import { langOf, stems } from '../../engine/src/text.js';
import { createLlm } from './strategy/llm.mjs';

export const UA = 'Mozilla/5.0 (compatible; SEOMENAEngine/2.1; +https://seo-mena.com/)';
const parse = (h) => new DOMParser().parseFromString(wholePage(h), 'text/html');
const NO_TEXT = 'the page has no text: it is empty, or only JavaScript fills it';
const abortError = () => { const e = new Error('Cancelled'); e.name = 'AbortError'; return e; };

async function get(url, { fetch: f, signal, timeout = 20000 }) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), timeout);
  const onAbort = () => ctrl.abort(); if (signal) signal.addEventListener('abort', onAbort, { once: true });
  try {
    const r = await f(url, { headers: { 'user-agent': UA, 'accept-language': 'ar,en;q=0.8', accept: 'text/html,application/xhtml+xml' }, redirect: 'follow', signal: ctrl.signal });
    const ct = r.headers.get('content-type') || '';
    return { status: r.status, url: r.url || url, ct, body: r.ok ? await bodyText(r) : '' };
  } catch (e) {
    if (signal && signal.aborted) throw abortError();
    return { status: 0, url, ct: '', body: '', error: e.name === 'AbortError' ? 'no answer in 20 s' : e.message };
  } finally { clearTimeout(t); if (signal) signal.removeEventListener('abort', onAbort); }
}

/** Fetch one HTML page, following robots.txt for our crawler (cached per origin). Throws with a short reason. */
export async function fetchHtml(url, { fetch: f = fetch, signal = null, robotsCache = new Map() } = {}) {
  let u; try { u = new URL(url); } catch { throw new Error('not a valid URL'); }
  if (!/^https?:$/.test(u.protocol)) throw new Error('only http and https');
  if (!robotsCache.has(u.origin)) {
    const r = await get(u.origin + '/robots.txt', { fetch: f, signal, timeout: 10000 });
    robotsCache.set(u.origin, r.status === 200 ? rulesFor(parseRobots(r.body), 'SEOMENAEngine') : null);
  }
  const rules = robotsCache.get(u.origin);
  if (rules && !robotsAllowed(rules, u.pathname + u.search)) throw new Error('blocked by robots.txt');
  const r = await get(u.href, { fetch: f, signal });
  if (r.error) throw new Error(r.error);
  if (r.status !== 200) throw new Error('HTTP ' + r.status);
  if (r.ct && !/html|xml/i.test(r.ct)) throw new Error('not an HTML page');
  return { url: r.url, html: r.body };
}

/** Google top results through Serper (optional key): organic results, People Also Ask and related searches. */
/** One Google results page from Serper (POST /search), or with list: 'places' the places of Google's map results. The key is never part of an error message. */
export async function serperRaw({ q, key, gl = 'jo', hl, num = 10, list = 'search', fetch: f = fetch, signal = null }) {
  if (!key) throw new Error('Add the Serper key in Settings (2,500 free searches), or paste the competitor URLs yourself.');
  const r = await f(`https://google.serper.dev/${list}`, { method: 'POST', headers: { 'x-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify({ q, gl, hl: hl || langOf(q), ...(list === 'search' ? { num } : {}) }), signal });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(String(`Serper: HTTP ${r.status} ${j.message || ''}`).split(key).join('[key]').trim());
  return j;
}

export async function serperTop(opts) {
  const j = await serperRaw(opts);
  return {
    results: (j.organic || []).map((o, i) => ({ rank: o.position || i + 1, title: o.title || '', url: o.link || '', snippet: o.snippet || '' })).filter((o) => /^https?:/.test(o.url)),
    questions: (j.peopleAlsoAsk || []).map((p) => p.question).filter(Boolean),
    related: (j.relatedSearches || []).map((p) => p.query).filter(Boolean),
  };
}

// Pages are saved without their HTML: the blocks are enough to rebuild every derived field (finishPage).
const SLIM = ['url', 'lang', 'title', 'description', 'canonical', 'blocks', 'images', 'imagesWithAlt', 'tables', 'lists', 'links', 'schema', 'dates', 'faq'];
export const slimPage = (P) => Object.fromEntries(SLIM.map((k) => [k, P[k]]));

/**
 * Fetch the competitor pages (rank order), build the content model and the leave-one-out competitor scores.
 * Pages under 80 words, blocked by robots.txt or failing to load are listed with the reason and left out.
 */
export async function buildGuidelines({ keyword, urls, extraQuestions = [], fetch: f = fetch, signal = null, onProgress = () => {}, concurrency = 3 }) {
  const list = [...new Set((urls || []).map((x) => String(x).trim()).filter(Boolean))].slice(0, 20);
  if (!list.length) throw new Error('Add at least 3 competitor URLs (the pages that rank for the keyword), one per line.');
  const robotsCache = new Map(); const out = new Array(list.length); let done = 0;
  const worker = async (i) => {
    try {
      const { url, html } = await fetchHtml(list[i], { fetch: f, signal, robotsCache });
      const P = readPage(parse(html), url);
      out[i] = P.words >= 80 ? { ok: true, page: P } : { ok: false, url: list[i], reason: P.words ? `only ${P.words} words of main content` : NO_TEXT };
    } catch (e) { if (e.name === 'AbortError') throw e; out[i] = { ok: false, url: list[i], reason: e.message }; }
    done++; onProgress({ line: `Read ${done}/${list.length}: ${list[i]} ${out[i].ok ? `(${out[i].page.words} words)` : `— skipped: ${out[i].reason}`}`, pct: Math.round((done / list.length) * 90) });
  };
  for (let i = 0; i < list.length; i += concurrency) {
    if (signal && signal.aborted) throw abortError();
    await Promise.all(list.slice(i, i + concurrency).map((_, k) => worker(i + k)));
  }
  const pages = out.filter((x) => x && x.ok).map((x) => x.page);
  if (pages.length < 2) throw new Error(`Only ${pages.length} competitor page(s) could be read. Add more URLs (3-10 pages that rank).`);
  onProgress({ line: `Building the content model from ${pages.length} pages…`, pct: 94 });
  const model = buildModel({ keyword, pages, extraQuestions });
  const scores = competitorScores(model, pages, { keyword, extraQuestions });
  return { keyword: String(keyword).trim(), lang: langOf(keyword), urls: list, extraQuestions, model, pages: pages.map(slimPage), competitorScores: scores, failed: out.filter((x) => x && !x.ok).map((x) => ({ url: x.url, reason: x.reason })), builtAt: new Date().toISOString() };
}

/** Live score of a draft {title, description, url, text} against a project. */
export function scoreProject(project, draft, { fanout = null } = {}) {
  if (!project || !project.model) throw new Error('Build the guidelines first.');
  const D = readDraft({ text: draft.text || '', title: draft.title || '', description: draft.description || '', url: draft.url || '' });
  return scoreDraft(project.model, D, { aiFacts: project.aiFacts || [], fanout, url: draft.url });
}

/** Fan-out coverage of the draft: rule sub-queries + AI sub-queries + search questions, compared with the competitor pages. */
export function fanoutProject(project, draft, { location = '' } = {}) {
  if (!project || !project.model) throw new Error('Build the guidelines first.');
  const kw = project.keyword;
  const queries = [...templateQueries(kw, { lang: project.lang, location }), ...(project.fanoutQueries || []).map((q) => ({ ...q, src: 'ai' })), ...(project.extraQuestions || []).map((q) => ({ q, src: 'search' })), ...project.model.questions.slice(0, 8).map((q) => ({ q: q.q, src: 'competitors' }))];
  const D = readDraft({ text: draft.text || '', title: draft.title || '' });
  return fanoutCoverage({ queries, page: D, competitors: project.pages.map(finishPage) });
}

/** Import a live page as an editable draft (markdown-lite). */
export async function importUrl(url, { fetch: f = fetch, signal = null } = {}) {
  const { url: final, html } = await fetchHtml(url, { fetch: f, signal });
  const doc = parse(html); const P = readPage(doc, final); if (!P.words) throw new Error(NO_TEXT);
  return { title: P.title, description: P.description, url: final, text: pageToDraft(doc, final), words: P.words };
}

// ---- AI helpers (Anthropic key from Settings) ----
const FACTS_SCHEMA = { type: 'object', properties: { facts: { type: 'array', minItems: 6, maxItems: 14, items: { type: 'object', properties: { fact: { type: 'string', description: 'The fact to state, as a short label in the query language, e.g. "price range for cleaning a split AC in JOD". Never a value.' }, terms: { type: 'array', items: { type: 'string' }, maxItems: 4, description: '1-4 key words a sentence stating this fact would contain (query language)' }, numeric: { type: 'boolean', description: 'true if the fact is a number (price, time, quantity, percentage)' } }, required: ['fact', 'terms', 'numeric'] } } }, required: ['facts'] };
/** Fact topics a good AI answer to the keyword would state (labels only, no values: the writer supplies real values). */
export async function aiFacts({ keyword, key, model, fetch: f = fetch, signal = null, location = 'Amman, Jordan' }) {
  const llm = createLlm({ key, model, fetch: f, signal });
  const lang = langOf(keyword) === 'ar' ? 'Arabic' : 'English';
  const r = await llm.tool({
    system: 'You help a writer cover what AI search answers (Google AI Overviews, ChatGPT, Perplexity) usually state for a query. You never invent values: you name the facts to state, and the writer fills in real values from their own business.',
    user: `Query: ${keyword}\nMarket: ${location}\nLanguage of the labels: ${lang}\n\nList the 8 to 12 specific facts that a complete, trustworthy answer to this query would state (prices or price ranges, durations, steps, requirements, guarantees, comparisons, local details). Give each as a short label, its 1-4 key words, and whether it is numeric.`,
    name: 'answer_facts', description: 'Facts an AI search answer would state', schema: FACTS_SCHEMA, maxTokens: 2000,
  });
  return { facts: (r.facts || []).map((x) => ({ fact: String(x.fact || '').slice(0, 120), terms: (x.terms || []).map(String).slice(0, 4), numeric: !!x.numeric })).filter((x) => x.fact), usage: llm.usage() };
}

const FANOUT_SCHEMA = { type: 'object', properties: { queries: { type: 'array', minItems: 8, maxItems: 16, items: { type: 'object', properties: { q: { type: 'string' }, type: { type: 'string', enum: ['reformulation', 'related', 'implicit', 'comparative', 'entity', 'local', 'price', 'how', 'problem'] } }, required: ['q', 'type'] } } }, required: ['queries'] };
/** Sub-queries an AI search engine would issue for the keyword (query fan-out), in the keyword's language. */
export async function aiFanout({ keyword, key, model, fetch: f = fetch, signal = null, location = 'Amman, Jordan' }) {
  const llm = createLlm({ key, model, fetch: f, signal });
  const r = await llm.tool({
    system: 'You simulate the query fan-out of AI search engines (Google AI Mode, ChatGPT search): from one user query you write the background searches the engine would run to build a complete answer.',
    user: `User query: ${keyword}\nUser location: ${location}\nWrite 10 to 14 background search queries in the same language as the user query, mixing types: reformulations, related questions, implicit needs, comparisons, entities (brands, models, places), local variants, price and how-to queries. Keep each under 12 words.`,
    name: 'fanout', description: 'Background search queries', schema: FANOUT_SCHEMA, maxTokens: 1500,
  });
  const seen = new Set();
  return { queries: (r.queries || []).map((x) => ({ q: String(x.q || '').trim().slice(0, 120), type: x.type || 'related' })).filter((x) => { const k = stems(x.q).sort().join(' '); if (!x.q || !k || seen.has(k)) return false; seen.add(k); return true; }), usage: llm.usage() };
}

// ---- projects on disk: <reports>/content/<slug>.json ----
export const contentDir = (reportsDir) => join(reportsDir, 'content');
const slug = (s) => String(s || '').normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'content';
export function saveProject(reportsDir, project) {
  const dir = contentDir(reportsDir); mkdirSync(dir, { recursive: true });
  const id = project.id || `${slug(project.keyword)}-${new Date().toISOString().slice(0, 10)}`;
  const file = join(dir, `${id}.json`);
  writeFileSync(file, JSON.stringify({ ...project, id, savedAt: new Date().toISOString() }));
  return { id, file };
}
export function listProjects(reportsDir) {
  const dir = contentDir(reportsDir); if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => {
    const file = join(dir, f);
    try { const j = JSON.parse(readFileSync(file, 'utf8')); return { id: basename(f, '.json'), keyword: j.keyword, client: j.client || '', score: j.lastScore ? j.lastScore.score : null, competitorAvg: j.lastScore && j.lastScore.competitorAvg != null ? j.lastScore.competitorAvg : (j.competitorScores ? j.competitorScores.avg : null), pages: j.pages ? j.pages.length : 0, savedAt: j.savedAt || statSync(file).mtime.toISOString(), words: j.draft && j.draft.text ? readDraft({ text: j.draft.text }).words : 0 }; } catch { return null; }
  }).filter(Boolean).sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
}
export function loadProject(reportsDir, id) {
  if (!/^[\p{L}\p{N}-]{1,80}$/u.test(String(id))) throw new Error('Bad project name.');
  const file = join(contentDir(reportsDir), `${id}.json`);
  if (!existsSync(file)) throw new Error('Project not found.');
  return JSON.parse(readFileSync(file, 'utf8'));
}

/** The draft as a standalone HTML article (for "Export HTML"). */
export function draftToHtml({ title = '', description = '', text = '' }) {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const inline = (s) => esc(s).replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '<img src="$2" alt="$1">').replace(/\[([^\]]+)\]\((https?:[^)\s]+|\/[^)\s]*)\)/g, '<a href="$2">$1</a>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  const html = []; let list = false; let para = []; let rows = [];
  const table = () => { // the line |---|---| under the first row makes that row the head of the table
    if (!rows.length) return; const line = (r) => /^\|[\s:|-]+\|$/.test(r); const head = rows.length > 1 && line(rows[1]);
    html.push(`<table>\n${rows.filter((r) => !line(r)).map((r, i) => `<tr>${r.slice(1, -1).split('|').map((c) => { const t = head && i === 0 ? 'th' : 'td'; return `<${t}>${inline(c.trim())}</${t}>`; }).join('')}</tr>`).join('\n')}\n</table>`); rows = [];
  };
  const flush = () => { if (para.length) { html.push(`<p>${inline(para.join(' '))}</p>`); para = []; } table(); };
  for (const raw of String(text).split('\n')) {
    const line = raw.trim(); let m;
    if (!line) { flush(); if (list) { html.push('</ul>'); list = false; } continue; }
    if ((m = line.match(/^(#{1,6})\s+(.*)$/))) { flush(); if (list) { html.push('</ul>'); list = false; } html.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); continue; }
    if ((m = line.match(/^([-*+•]|\d+[.)])\s+(.*)$/))) { flush(); if (!list) { html.push('<ul>'); list = true; } html.push(`<li>${inline(m[2])}</li>`); continue; }
    if ((m = line.match(/^>\s?(.*)$/))) { flush(); html.push(`<blockquote>${inline(m[1])}</blockquote>`); continue; }
    if (/^\|.*\|$/.test(line)) { if (para.length) flush(); if (list) { html.push('</ul>'); list = false; } rows.push(line); continue; }
    table(); para.push(line);
  }
  flush(); if (list) html.push('</ul>');
  const ar = langOf(text) === 'ar';
  return `<!doctype html>\n<html lang="${ar ? 'ar' : 'en'}" dir="${ar ? 'rtl' : 'ltr'}">\n<head>\n<meta charset="utf-8">\n<title>${esc(title)}</title>\n<meta name="description" content="${esc(description)}">\n</head>\n<body>\n<article>\n${html.join('\n')}\n</article>\n</body>\n</html>\n`;
}

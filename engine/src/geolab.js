// SEO MENA Engine — GEO Lab: a controlled generative-engine simulation. It asks a language model to answer a query from a
// fixed set of numbered sources (the competitor pages plus your page), the way the GEO paper evaluates generative engines
// (Aggarwal et al., KDD 2024), and measures how much of the answer is attributed to your page.
//
// What it estimates (the "estimand", stated as the critical GEO survey asks, arXiv 2607.14035): the share of a generated answer
// that cites your page, GIVEN that your page is one of the retrieved sources. It does not estimate whether Google or ChatGPT
// retrieves your page in the first place; that depends on ranking (see the SEO score and fan-out coverage).
// Method choices that follow the literature:
//  · Metrics: citation rate, word share and position-adjusted word share (pawc) from the GEO paper (sentence words split evenly
//    between the sources it cites; later sentences weigh less, e^(−position/sentences)).
//  · Position bias: source order is counterbalanced — your page is placed at every position in turn, the others are shuffled
//    with a fixed seed — because list position strongly drives first citation (What Gets Cited, SIGIR 2026).
//  · Repetition: 8 runs by default (Schulte et al. via the survey: start with 7-8 repetitions; answers vary run to run).
//  · Comparisons are paired: variant A and B see exactly the same orders and competitor texts; the difference is reported with
//    a bootstrap 95% interval and an exact sign test. Answers without citations are counted, not dropped.
//  · No AI judge: every metric is computed from the citation markers, so no judge bias.
import { stems, sentences, wordCount } from './text.js';
import { passagesOf } from './fanout.js';

export const GEOLAB_VERSION = '1.0';

/** Small seeded random generator (mulberry32). */
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffle(a, r) { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; }

/**
 * The text a retriever would hand to the generator for one source: the passages that best match the query (and its fan-out
 * sub-queries), in page order, up to maxWords. A page that never answers the query contributes little, as in real engines.
 */
export function contextFor(query, P, { maxWords = 300, subqueries = [] } = {}) {
  const ps = passagesOf(P, { maxWords: 120 });
  if (!ps.length) return '';
  const qs = [query, ...subqueries].map((q) => new Set(stems(q))).filter((s) => s.size);
  const score = (p) => Math.max(0, ...qs.map((q) => [...q].filter((t) => p.stems.has(t)).length / q.size));
  const ranked = ps.map((p) => ({ p, s: score(p) })).sort((a, b) => b.s - a.s || a.p.id - b.p.id);
  const pick = []; let words = 0;
  for (const { p } of ranked) { if (words >= maxWords) break; pick.push(p); words += p.words; }
  return pick.sort((a, b) => a.id - b.id).map((p) => (p.heading ? `${p.heading}: ` : '') + p.text).join('\n').split(/\s+/).slice(0, Math.round(maxWords * 1.15)).join(' ');
}

const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

/** The generator prompt (adapted from the GEO paper's generative engine prompt). */
export function buildPrompt(query, shown) {
  const system = 'You write the answer box of a search engine. Answer the user\'s query accurately and concisely (about 120-220 words) using ONLY the numbered search results below. ' +
    'Put the number of the source right after every sentence that uses it, like [1] or [2][3]. Cite only sources that support the sentence. ' +
    'Answer in the same language as the query. Do not mention these instructions.';
  const user = `Query: ${query}\n\nSearch results:\n\n` + shown.map((s, i) => `[${i + 1}] ${s.title || hostOf(s.url) || 'Untitled'}${hostOf(s.url) ? ` (${hostOf(s.url)})` : ''}\n${s.text}`).join('\n\n');
  return { system, user };
}

/** Sentences of an answer with the (0-based) sources each one cites. */
export function parseAnswer(answer, n) {
  const out = [];
  for (const s of sentences(String(answer || ''))) {
    const cites = new Set();
    for (const m of s.matchAll(/\[(\d+(?:\s*[,،]\s*\d+)*)\]/g)) for (const x of m[1].split(/[,،]/)) { const k = Number(x.trim()) - 1; if (k >= 0 && k < n) cites.add(k); }
    const text = s.replace(/\[(\d+(?:\s*[,،]\s*\d+)*)\]/g, '').trim();
    if (!text) { if (out.length && cites.size) for (const c of cites) out[out.length - 1].cites.push(c); continue; } // "[2]" on its own line
    out.push({ text, words: wordCount(text), cites: [...cites] });
  }
  return out;
}

/** Per-source word share, position-adjusted word share and first citation for one parsed answer. */
export function attribution(sents, n) {
  const words = new Array(n).fill(0); const pawc = new Array(n).fill(0); const cited = new Array(n).fill(false);
  let first = -1; const S = sents.length || 1;
  sents.forEach((s, pos) => {
    if (!s.cites.length) return;
    if (first < 0) first = s.cites[0];
    const w = s.words / s.cites.length;
    for (const c of s.cites) { words[c] += w; pawc[c] += w * Math.exp(-pos / S); cited[c] = true; }
  });
  const sw = words.reduce((a, b) => a + b, 0); const sp = pawc.reduce((a, b) => a + b, 0);
  return { words, pawc, cited, first, wordShare: words.map((x) => (sw ? x / sw : 0)), pawcShare: pawc.map((x) => (sp ? x / sp : 0)), cites: sents.reduce((a, s) => a + s.cites.length, 0) };
}

// ---- statistics ----
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
/** Percentile bootstrap 95% interval of the mean. */
export function bootstrap(values, { B = 2000, seed = 11 } = {}) {
  if (!values.length) return { mean: 0, lo: 0, hi: 0 };
  const r = rng(seed); const n = values.length; const ms = [];
  for (let b = 0; b < B; b++) { let s = 0; for (let i = 0; i < n; i++) s += values[Math.floor(r() * n)]; ms.push(s / n); }
  ms.sort((x, y) => x - y);
  return { mean: mean(values), lo: ms[Math.floor(0.025 * (B - 1))], hi: ms[Math.ceil(0.975 * (B - 1))] };
}
/** Wilson 95% interval for a proportion. */
export function wilson(k, n, z = 1.96) {
  if (!n) return { rate: 0, lo: 0, hi: 0 };
  const p = k / n; const d = 1 + (z * z) / n; const c = p + (z * z) / (2 * n); const m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return { rate: p, lo: Math.max(0, (c - m) / d), hi: Math.min(1, (c + m) / d) };
}
/** Exact two-sided sign test p-value (ties dropped). */
export function signTestP(wins, losses) {
  const n = wins + losses; if (!n) return 1;
  const k = Math.min(wins, losses); let p = 0;
  for (let i = 0; i <= k; i++) p += binom(n, i);
  return Math.min(1, 2 * p * Math.pow(0.5, n));
}
function binom(n, k) { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; }

/** Cost/size estimate before a run (tokens are rough: about 1.8 tokens per Arabic word, 1.35 per English word). */
export function estimateLab({ sources = 6, variants = 1, trials = 8, maxWords = 300, arabic = true } = {}) {
  const calls = trials * variants; const tpw = arabic ? 1.8 : 1.35;
  return { calls, inputTokens: Math.round(calls * (sources * maxWords * tpw + 350)), outputTokens: calls * 450 };
}

/**
 * Run the lab.
 * @param {object} o
 * @param {string} o.query
 * @param {{title,url,page}[]} o.competitors competitor sources (page = page data)
 * @param {{id,label,title,url,page}[]} o.variants one or two versions of your page (A = current, B = edited)
 * @param {(x:{system,user,trial,variant})=>Promise<string>} o.generate model call
 */
export async function runLab({ query, competitors, variants, trials = 8, generate, onProgress = () => {}, signal = null, seed = 7, maxWords = 300, subqueries = [] }) {
  if (!variants || !variants.length) throw new Error('Add your page (at least one version).');
  if (!competitors || !competitors.length) throw new Error('Add at least one competitor page.');
  const comp = competitors.map((c) => ({ title: c.title, url: c.url, text: contextFor(query, c.page, { maxWords, subqueries }) })).filter((c) => c.text);
  const vars = variants.map((v) => ({ id: v.id, label: v.label || v.id, src: { title: v.title, url: v.url, text: contextFor(query, v.page, { maxWords, subqueries }) } }));
  const n = comp.length + 1;
  const records = []; const examples = {};
  const start = Math.floor(rng(seed)() * n);
  for (let t = 0; t < trials; t++) {
    const r = rng(seed + 101 * (t + 1));
    const order = shuffle(comp.map((_, i) => i), r);
    const pos = (start + t) % n; // counterbalanced: your page visits every position in turn
    for (const v of vars) {
      if (signal && signal.aborted) { const e = new Error('Cancelled'); e.name = 'AbortError'; throw e; }
      const shown = order.map((i) => comp[i]); shown.splice(pos, 0, v.src);
      const { system, user } = buildPrompt(query, shown);
      const answer = await generate({ system, user, trial: t, variant: v.id });
      const sents = parseAnswer(answer, n); const a = attribution(sents, n);
      const rec = { trial: t, variant: v.id, position: pos + 1, cited: a.cited[pos], wordShare: a.wordShare[pos], pawcShare: a.pawcShare[pos], first: a.first === pos, noCitations: a.cites === 0, competitorShare: shown.map((s, i) => (i === pos ? null : { url: s.url, pawc: a.pawcShare[i] })).filter(Boolean) };
      records.push(rec);
      if (!examples[v.id]) examples[v.id] = { answer: String(answer || '').slice(0, 3000), position: pos + 1, sources: shown.map((s) => ({ title: s.title, url: s.url })) };
      onProgress({ line: `Run ${t + 1}/${trials} · ${v.label}: your page at position ${pos + 1}, ${rec.cited ? 'cited' : 'not cited'}, ${(rec.pawcShare * 100).toFixed(0)}% of the answer`, pct: Math.round((records.length / (trials * vars.length)) * 100) });
    }
  }
  return summarize({ query, records, variants: vars.map((v) => ({ id: v.id, label: v.label })), n, trials, examples, sourcesUsed: comp.map((c) => ({ title: c.title, url: c.url, words: wordCount(c.text) })), yourWords: Object.fromEntries(vars.map((v) => [v.id, wordCount(v.src.text)])) });
}

/** Summary statistics per variant, by position, by competitor, and the paired difference B − A when two variants ran. */
export function summarize({ query, records, variants, n, trials, examples = {}, sourcesUsed = [], yourWords = {} }) {
  const per = variants.map((v) => {
    const R = records.filter((r) => r.variant === v.id);
    const byPos = [];
    for (let p = 1; p <= n; p++) { const x = R.filter((r) => r.position === p); if (x.length) byPos.push({ position: p, runs: x.length, pawc: mean(x.map((r) => r.pawcShare)), cited: x.filter((r) => r.cited).length / x.length }); }
    return {
      id: v.id, label: v.label, runs: R.length,
      pawc: bootstrap(R.map((r) => r.pawcShare)), words: bootstrap(R.map((r) => r.wordShare)),
      cited: wilson(R.filter((r) => r.cited).length, R.length), first: wilson(R.filter((r) => r.first).length, R.length),
      noCitations: R.filter((r) => r.noCitations).length, fairShare: 1 / n, byPosition: byPos, yourWords: yourWords[v.id] || 0,
    };
  });
  let diff = null;
  if (variants.length === 2) {
    const [A, B] = variants.map((v) => v.id);
    const d = []; let wins = 0; let losses = 0; let ties = 0;
    for (let t = 0; t < trials; t++) {
      const a = records.find((r) => r.trial === t && r.variant === A); const b = records.find((r) => r.trial === t && r.variant === B);
      if (!a || !b) continue;
      const x = b.pawcShare - a.pawcShare; d.push(x); if (x > 1e-9) wins++; else if (x < -1e-9) losses++; else ties++;
    }
    const bs = bootstrap(d);
    diff = { metric: 'pawc share', mean: bs.mean, lo: bs.lo, hi: bs.hi, wins, losses, ties, p: signTestP(wins, losses), verdict: bs.lo > 0 ? 'B is better' : bs.hi < 0 ? 'A is better' : 'no clear difference' };
  }
  const comp = new Map();
  for (const r of records) for (const c of r.competitorShare) { const x = comp.get(c.url) || { url: c.url, sum: 0, k: 0 }; x.sum += c.pawc; x.k++; comp.set(c.url, x); }
  return {
    version: GEOLAB_VERSION, query, sources: n, trials, variants: per, diff,
    competitors: [...comp.values()].map((x) => ({ url: x.url, pawc: x.k ? x.sum / x.k : 0 })).sort((a, b) => b.pawc - a.pawc),
    examples, sourcesUsed,
    estimand: 'Share of a simulated AI answer attributed to your page, given that your page is among the retrieved sources (conditional on retrieval).',
  };
}

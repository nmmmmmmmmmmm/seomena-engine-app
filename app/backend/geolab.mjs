// GEO Lab backend: runs the engine's generative-engine simulation (engine/src/geolab.js) with Claude as the answer engine,
// saves JSON + an HTML report, and gives a cost estimate before the run. Your page can be a live URL or the Content Editor
// draft; an edited draft can run as version B on exactly the same source orders (paired comparison).
import { DOMParser } from 'linkedom';
import { wholePage } from '../../engine/src/decode.js';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runLab, estimateLab } from '../../engine/src/geolab.js';
import { readPage, readDraft, finishPage } from '../../engine/src/page.js';
import { langOf } from '../../engine/src/text.js';
import { fetchHtml } from './content.mjs';
import { createLlm, priceOf, roundUsd, isGen5 } from './strategy/llm.mjs';

// Claude Haiku 5.5: the current fast model, $0.10 / $0.50 per million tokens (Dec 2026), so 12-16 runs per version stay cheap.
export const LAB_DEFAULT_MODEL = 'claude-haiku-5-5';
export const MAX_COMPETITORS = 7;
const parse = (h) => new DOMParser().parseFromString(wholePage(h), 'text/html');
const same = (a, b) => { try { const x = new URL(a); const y = new URL(b); return x.host.replace(/^www\./, '') === y.host.replace(/^www\./, '') && x.pathname.replace(/\/$/, '') === y.pathname.replace(/\/$/, ''); } catch { return false; } };

/** Calls, tokens and an approximate USD cost before a run. */
export function estimateGeoLab({ competitors = 5, variants = 1, trials = 8, model = LAB_DEFAULT_MODEL, arabic = true } = {}) {
  const e = estimateLab({ sources: Math.min(MAX_COMPETITORS, competitors) + 1, variants, trials, arabic });
  const [pi, po] = priceOf(model);
  // Claude 5 models count about 30% more tokens for the same text.
  const k = isGen5(model) ? 1.3 : 1; const inputTokens = Math.round(e.inputTokens * k); const outputTokens = Math.round(e.outputTokens * k);
  return { ...e, inputTokens, outputTokens, model, usd: roundUsd((inputTokens * pi + outputTokens * po) / 1e6) };
}

export async function runGeoLabJob({ client = '', query, competitorUrls = [], competitorPages = null, yours = {}, edited = null, trials = 8, key, model = LAB_DEFAULT_MODEL, outDir, fetch: f = fetch, signal = null, onProgress = () => {}, generate = null }) {
  if (!String(query || '').trim()) throw new Error('Write the query to test.');
  if (!key && !generate) throw new Error('Add the Anthropic key in Settings first. The GEO Lab uses Claude as the answer engine.');
  const robotsCache = new Map();
  // Your page: version A (current) and optional version B (edited draft).
  let A;
  if (yours.mode === 'url') {
    onProgress({ line: `Reading your page ${yours.url}…`, pct: 2 });
    const { url, html } = await fetchHtml(yours.url, { fetch: f, signal, robotsCache });
    A = { id: 'A', label: 'Current page', title: '', url, page: readPage(parse(html), url) }; A.title = A.page.title;
    if (!A.page.words) throw new Error('Your page has no text for the test: it is empty, or only JavaScript fills it. No question was asked and nothing was paid.');
  } else {
    const d = yours.draft || {};
    if (!String(d.text || '').trim()) throw new Error('The Content Editor draft is empty. Write it first or test a live URL.');
    A = { id: 'A', label: 'Draft', title: d.title || '', url: d.url || 'https://your-site.example/draft', page: readDraft(d) };
  }
  const variants = [A];
  if (edited && String(edited.text || '').trim()) variants.push({ id: 'B', label: 'Edited draft', title: edited.title || A.title, url: A.url, page: readDraft(edited) });
  // Competitor sources.
  let comps = [];
  if (competitorPages && competitorPages.length) comps = competitorPages.map((p) => { const P = finishPage(p); return { title: P.title, url: P.url, page: P }; });
  else {
    const list = [...new Set(competitorUrls.map((x) => String(x).trim()).filter(Boolean))];
    let i = 0;
    for (const u of list) {
      if (comps.length >= MAX_COMPETITORS) break;
      if (signal && signal.aborted) { const e = new Error('Cancelled'); e.name = 'AbortError'; throw e; }
      i++; onProgress({ line: `Reading competitor ${i}/${list.length}: ${u}`, pct: 2 + Math.round((i / list.length) * 8) });
      try { const { url, html } = await fetchHtml(u, { fetch: f, signal, robotsCache }); const P = readPage(parse(html), url); if (P.words >= 60) comps.push({ title: P.title, url, page: P }); else onProgress({ line: `  skipped (only ${P.words} words)` }); } catch (e) { if (e.name === 'AbortError') throw e; onProgress({ line: `  skipped: ${e.message}` }); }
    }
  }
  comps = comps.filter((c) => !same(c.url, A.url)).slice(0, MAX_COMPETITORS);
  if (!comps.length) throw new Error('No competitor page could be read. Add 3-7 pages that rank for the query.');
  const llm = generate ? null : createLlm({ key, model, fetch: f, signal, timeout: 120000 });
  const gen = generate || (({ system, user }) => llm.text({ system, user, maxTokens: 800, temperature: 0.7 }));
  onProgress({ line: `Running ${trials} run(s) × ${variants.length} version(s) with ${comps.length + 1} sources on ${model}…`, pct: 10 });
  const R = await runLab({ query, competitors: comps, variants, trials, generate: gen, signal, onProgress: (x) => onProgress({ line: x.line, pct: 10 + Math.round((x.pct || 0) * 0.88) }) });
  R.model = generate ? 'test' : model; R.usage = llm ? llm.usage() : null; R.ranAt = new Date().toISOString(); R.lang = langOf(query); R.client = client;
  const files = outDir ? saveLab(outDir, R) : null;
  onProgress({ line: 'Done.', pct: 100 });
  return { result: R, files };
}

function saveLab(outDir, R) {
  const dir = outDir; mkdirSync(dir, { recursive: true }); // reports folder root, so the Reports screen lists it
  const base = `${String(R.query).normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'query'}-geolab-${R.ranAt.slice(0, 10)}`;
  const json = join(dir, base + '.json'); const html = join(dir, base + '.html');
  writeFileSync(json, JSON.stringify(R, null, 1)); writeFileSync(html, renderGeoLabReport(R));
  return { json, html };
}

const pctS = (x) => `${Math.round(x * 100)}%`;
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Standalone HTML report of a GEO Lab run. */
export function renderGeoLabReport(R) {
  const v = R.variants.map((x) => `<tr><td><b>${esc(x.label)}</b></td><td>${x.runs}</td><td>${pctS(x.cited.rate)} <small>(${pctS(x.cited.lo)}–${pctS(x.cited.hi)})</small></td><td>${pctS(x.pawc.mean)} <small>(${pctS(x.pawc.lo)}–${pctS(x.pawc.hi)})</small></td><td>${pctS(x.first.rate)}</td><td>${pctS(x.fairShare)}</td><td>${x.noCitations}</td></tr>`).join('');
  const pos = R.variants.map((x) => `<tr><td>${esc(x.label)}</td>${x.byPosition.map((p) => `<td>#${p.position}: ${pctS(p.pawc)} <small>(${p.runs} run${p.runs > 1 ? 's' : ''})</small></td>`).join('')}</tr>`).join('');
  const d = R.diff ? `<p class="diff"><b>Edited − current:</b> ${R.diff.mean >= 0 ? '+' : ''}${(R.diff.mean * 100).toFixed(1)} points of answer share (95% interval ${(R.diff.lo * 100).toFixed(1)} to ${(R.diff.hi * 100).toFixed(1)}); better in ${R.diff.wins} of ${R.diff.wins + R.diff.losses + R.diff.ties} paired runs, sign test p = ${R.diff.p.toFixed(3)}. <b>${esc(R.diff.verdict)}</b>.</p>` : '';
  const comp = R.competitors.map((c) => `<tr><td dir="ltr">${esc(c.url)}</td><td>${pctS(c.pawc)}</td></tr>`).join('');
  const ex = Object.entries(R.examples || {}).map(([id, e]) => `<h3>Example answer (${esc(id)}, your page at position ${e.position})</h3><div class="ans" dir="auto">${esc(e.answer).replace(/\n/g, '<br>')}</div><ol class="src">${e.sources.map((s) => `<li dir="auto">${esc(s.title)} <small dir="ltr">${esc(s.url)}</small></li>`).join('')}</ol>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>GEO Lab: ${esc(R.query)}</title><style>
body{font-family:"Readex Pro",system-ui,sans-serif;color:#0B1220;max-width:980px;margin:32px auto;padding:0 20px;line-height:1.55}h1{font-size:24px}table{border-collapse:collapse;width:100%;margin:12px 0}td,th{border:1px solid #e3e7ef;padding:6px 8px;text-align:left;vertical-align:top;font-size:14px}th{background:#f5f7fb}small{color:#5b6475}.note{background:#f5f7fb;border-radius:10px;padding:10px 14px;font-size:14px}.ans{background:#fbfcff;border:1px solid #e3e7ef;border-radius:10px;padding:12px 14px}.diff{font-size:16px}
</style></head><body><h1>GEO Lab: <span dir="auto">${esc(R.query)}</span></h1>
<p class="note">${esc(R.estimand)} Simulated answer engine: ${esc(R.model)}, ${R.sources} sources, ${R.trials} runs per version with your page moved through every position. Run on ${esc((R.ranAt || '').slice(0, 10))}${R.usage ? `, ${R.usage.calls} calls, about $${R.usage.usd}` : ''}.</p>
<table><tr><th>Version</th><th>Runs</th><th>Cited (95% CI)</th><th>Answer share, position-adjusted (95% CI)</th><th>Cited first</th><th>Fair share</th><th>Answers without citations</th></tr>${v}</table>${d}
<h2>By position of your page</h2><table>${pos}</table>
<h2>Competitors' answer share</h2><table><tr><th>Page</th><th>Average share</th></tr>${comp}</table>
${ex}
<p class="note">How to read this: "fair share" is what every source would get if the engine cited them equally. Above it, your page is preferred. The interval shows the range the true value is likely in; when the intervals of two versions overlap a lot, more runs are needed. This is a simulation with one model, not Google's or ChatGPT's real ranking. Method: GEO (KDD 2024) metrics, counterbalanced source order (SIGIR 2026), 8+ repetitions and paired comparison (GEO survey 2026).</p></body></html>`;
}

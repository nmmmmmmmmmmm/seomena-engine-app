// The measurements of the accuracy project (research/measure/, research/lib/stats.mjs, aivis.mjs), on made-up data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spearman, ranks, wilson, bootstrap, mean } from '../../research/lib/stats.mjs';
import { allFindings, drawFindings, falseAlarms } from '../../research/measure/findings.mjs';
import { scoreSearch, positions } from '../../research/measure/positions.mjs';
import { todaysVerdict, demandSignals, realTop, keywords } from '../../research/measure/keywords.mjs';
import { audits } from '../../research/measure/audits.mjs';
import { compare, compareReport } from '../../research/measure/compare.mjs';
import { mix, merge } from '../../research/blind.mjs';
import { calibrate, calibrationReport, shape, meanRho } from '../../research/measure/calibrate.mjs';
import { CONTENT_WEIGHTS, combine } from '../../engine/src/score.js';
import { seeded } from '../../research/lib/sites.mjs';
import { knownProblems } from '../../research/measure/known-problems.mjs';
import { locationCheck, loadData, main } from '../../research/measure.mjs';
import W from '../helpers/research-web.cjs';
import { collectSerps, readSerps, topOf } from '../../research/lib/serps.mjs';
import { collectPages, readPages } from '../../research/lib/pages.mjs';
import { siteTable, pickSites } from '../../research/lib/sites.mjs';
import { auditSite, collectAudits, CRAWL } from '../../research/lib/audits.mjs';
import { createPolite } from '../../research/lib/polite.mjs';
import { aiCost, collectAi, readAi, costOf, usageOf } from '../../research/lib/aivis.mjs';
import { createStore } from '../../research/lib/store.mjs';

const near = (a, b, e = 0.005) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const autocomplete = JSON.parse(readFileSync(new URL('../../research/autocomplete-jo-2026-12-23.json', import.meta.url), 'utf8'));

test('statistics: rank correlation, Wilson interval and bootstrap give the textbook values', () => {
  assert.deepEqual(ranks([10, 20, 20, 5]), [2, 3.5, 3.5, 1]);
  assert.equal(spearman([1, 2, 3, 4], [2, 4, 6, 9]), 1); assert.equal(spearman([1, 2, 3, 4], [9, 6, 4, 2]), -1);
  near(spearman([106, 100, 86, 101, 99, 103, 97, 113, 112, 110], [7, 27, 2, 50, 28, 29, 20, 12, 6, 17]), -0.1758, 0.0001); // the worked example on Wikipedia
  assert.equal(spearman([1, 2, 3], [5, 5, 5]), null); assert.equal(spearman([1, 2], [1, 2]), null);
  near(wilson(0, 20).high, 0.1611); near(wilson(5, 150).low, 0.0143); near(wilson(5, 150).high, 0.0757); assert.equal(wilson(0, 0).rate, null);
  const b = bootstrap([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], mean); assert.equal(b.value, 5.5); assert.ok(b.low > 3.4 && b.low < 4.1 && b.high > 6.9 && b.high < 7.6); assert.deepEqual(b, bootstrap([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], mean));
});

const result = (rules) => ({ issues: rules.map((id) => ({ id, cat: 'tech', sev: 'low', scope: id.startsWith('p_') ? 'page' : 'site', count: 3, share: 0.5, en: id, fixEn: 'fix', examples: id.startsWith('p_') ? ['https://x/a', 'https://x/b', 'https://x/c'] : [] })) });
const twentyFive = Array.from({ length: 25 }, (_, i) => ({ host: `h${i}.example`, result: result(['p_often', 'often', 'p_half', ...(i % 2 ? ['half'] : []), ...Array.from({ length: 6 }, (_, k) => `r${k}`), ...(i === 3 ? ['once'] : [])]) }));

test('findings: 150 drawn, every rule at least twice (or as often as it fired), nothing twice, repeatable', () => {
  const all = allFindings(twentyFive); const a = drawFindings(all); assert.equal(a.length, 150); assert.deepEqual(a, drawFindings(all)); assert.notDeepEqual(a, drawFindings(all, { seed: 1 }));
  const n = (rule) => a.filter((f) => f.rule === rule).length; assert.equal(n('once'), 1); for (const r of ['p_often', 'often', 'p_half', 'half', 'r0', 'r5']) assert.ok(n(r) >= 2, r);
  assert.equal(new Set(a.map((f) => f.host + f.rule)).size, 150); for (const f of a) assert.equal(f.scope === 'page', !!f.page);
});

test('findings: the false-alarm rate, per rule and corrected for the drawing; no verdict is an error', () => {
  const all = allFindings(twentyFive); const a = drawFindings(all);
  assert.throws(() => falseAlarms(a, all), /have no verdict/);
  const F = falseAlarms(a.map((f, i) => ({ ...f, verdict: f.rule === 'once' ? 'false' : i === 0 ? 'unclear' : 'true' })), all);
  assert.equal(F.all.k, 1); assert.equal(F.all.unclear, 1); assert.equal(F.all.n, 149); near(F.all.rate, 1 / 149, 1e-9); near(F.all.weighted, 1 / all.length, 0.001); assert.equal(F.rules[0].rule, 'once'); assert.equal(F.rules[0].fired, 1);
});

const words = (n, extra = '', from = 1) => Array.from({ length: n }, (_, i) => `نشرح في العيادة خطوات علاج الاسنان ${extra} ومدة الجلسة رقم ${i + from} وما يحتاجه المريض قبل الموعد.`).join('</p><p>'); // each paragraph once: a paragraph that stands on a page twice is read once
const html = (n, title, extra) => `<html lang="ar"><head><title>${title}</title></head><body><main><h1>${title}</h1><p>${words(n, extra)}</p><h2>كم السعر؟</h2><p>السعر 40 دينار. ${words(3, extra, 100)}</p></main></body></html>`;
const serp = (n, q, urls, extra = {}) => ({ n, q, group: 'dental', set: n % 2 ? 'train' : 'test', at: '2026-12-23T10:00:00Z', params: {}, answer: { organic: urls.map((link, i) => ({ position: i + 1, link, title: `${q} ${i}` })), ...extra } });

test('positions: a score that follows the order gives a positive rho; pages that could not be read are named', () => {
  const q = 'زراعة اسنان عمان'; const urls = Array.from({ length: 7 }, (_, i) => `https://s${i}.example/p`);
  const pages = new Map(urls.slice(0, 5).map((u, i) => [u, { url: u, finalUrl: u, at: '2026-12-23T10:00:00Z', status: 200, html: i < 3 ? html(24 - i * 4, q, 'وزراعة اسنان عمان') : html(6 - i, 'صفحة اخرى') }])); pages.set(urls[5], { url: urls[5], reason: 'HTTP 403' });
  const r = scoreSearch(serp(1, q, urls), pages); assert.equal(r.read, 5); assert.ok(r.rho.content > 0.5, String(r.rho.content)); assert.equal(r.rho.words, 1);
  assert.equal(r.rows[5].left, 'HTTP 403'); assert.equal(r.rows[6].left, 'not saved'); assert.ok(!('page' in r.rows[0]));
  const P = positions([serp(1, q, urls), serp(2, q, urls), serp(3, q, urls)], pages); assert.equal(P.mean.content.n, 3); near(P.mean.content.value, r.rho.content, 1e-9); assert.equal(P.test.content.n, 1);
});

test('keywords: today\'s verdict comes from the app\'s own functions; hand-made corrections of the site kind are used', () => {
  const s = demandSignals(autocomplete); const v = todaysVerdict('افضل دكتور اسنان في عمان', s); assert.equal(v.intent, 'local'); assert.equal(v.win, 4.5); assert.equal(v.verdict, 'GO'); assert.equal(todaysVerdict('افضل دكتور اسنان في عمان', s, { coverage: 3 }).win, 3);
  const top = serp(1, 'دكتور اسنان عمان', ['https://jordan.vezeeta.com/x', 'https://a.example/', 'https://www.facebook.com/p', 'https://b.example/']);
  assert.deepEqual(realTop(top).kinds, { directory: 1, clinic: 2, social: 1 }); assert.deepEqual(realTop(top, { kinds: new Map([['b.example', 'hospital']]) }).kinds, { directory: 1, clinic: 1, social: 1, hospital: 1 });
  assert.equal(realTop(top).kd, null); assert.ok(realTop(top, { opr: { 'jordan.vezeeta.com': 5, 'a.example': 1, 'b.example': 2 } }).kd > 0);
  const K = keywords([top, serp(2, 'افضل دكتور جلدية في عمان', ['https://a.example/', 'https://b.example/'])], { autocomplete }); assert.equal(K.rows.length, 2); assert.equal(K.agreement.difficulty.value, null);
});

test('audits: rho is positive when better places have higher scores; the high group is compared with the low group', () => {
  const rows = [1, 2, 3, 2, 7, 8, 9, 10].map((best, i) => ({ ok: true, host: `h${i}`, level: best <= 3 ? 'high' : 'low', best, scores: { overall: 95 - best * 3, speed: null } }));
  const A = audits([...rows, { ok: false, host: 'x', level: 'low' }]); assert.equal(A.sites, 8); near(A.rho.overall.value, 1); assert.ok(A.gap.overall.gap > 15 && A.gap.overall.from > 0); assert.equal(A.speedMeasured, 0); assert.equal(A.rho.speed.value, null);
});

test('location check: shared websites and how far they move', () => {
  const a = serp(12, 'q', ['https://a.example/', 'https://b.example/', 'https://c.example/']); const b = { ...serp(12, 'q', ['https://b.example/', 'https://a.example/', 'https://d.example/']), params: { location: 'Amman, Jordan' } };
  assert.deepEqual(locationCheck([a], [b]), [{ n: 12, q: 'q', location: 'Amman, Jordan', shared: 2, of: 4, sameTop3: 2, meanMove: 1 }]);
});

test('the measuring command reads what the collector saves: strength, corrections made by hand, findings that cannot be judged', async () => {
  const w = W.makeResearchWeb(); const plan = JSON.parse(readFileSync(new URL('../../research/searches.json', import.meta.url), 'utf8')); const dir = mkdtempSync(join(tmpdir(), 'seomena-measure-')); const S = createStore(join(dir, 'data')); const no = { sleep: async () => {} };
  await collectSerps({ plan, key: 'K-1234567', fetch: w.fetch, store: S, gapMs: 0, ...no }); const serps = readSerps(S); const table = siteTable(serps); const pick = pickSites(table); const four = pick.audit.filter((s) => !/clinic0[56]/.test(s.host)).slice(0, 4); const urls = serps.slice(0, 6).flatMap((s) => topOf(s).map((o) => o.url));
  await collectPages({ urls, polite: createPolite({ fetch: w.fetch, gapMs: 0, ...no }), store: S, headers: {} }); w.sites[four[0].host]['/robots.txt'].body = 'User-agent: *\nDisallow: /llms.txt\n';
  await collectAudits({ sites: four, store: S, atOnce: 1, run: (s) => auditSite(s, { fetch: w.fetch, store: S, crawl: { ...CRAWL, delay: 0 }, gapMs: 0, ...no }) });
  // The same files, under the names the collector gives them in research/data.
  S.json('serps.json', [...serps, ...readSerps(S, { repeats: true })]); S.jsonl('pages.jsonl.gz', readPages(S)); S.json('sites.json', { ...pick, table }); S.json('strength.json', { rows: table.map((t, i) => ({ domain: t.site, found: true, pageRank: i % 7 })) });
  for (const s of four) S.gz(`audits/${s.host}.result.json.gz`, S.readGz(`audits/${s.host}/result.json.gz`));
  const checks = join(dir, 'checks'); mkdirSync(checks); writeFileSync(join(checks, 'sites.json'), JSON.stringify({ kinds: { [four[1].host]: 'hospital' } })); const D = loadData(join(dir, 'data'), checks);
  assert.equal(D.serps.length, 40); assert.equal(D.repeats.length, 5); assert.equal(D.rows.length, 3, 'the site that is really a hospital is left out'); assert.equal(typeof D.opr['tebcan.com'], 'number');
  const findings = allFindings(D.results); assert.ok(findings.some((f) => f.rule === 'no_llms') && !findings.some((f) => f.rule === 'no_llms' && f.host === four[0].host), 'robots.txt closed llms.txt there, so nobody can say it is missing');
  const say = console.log; const out = []; console.log = (s) => out.push(s); const args = [`--data=${join(dir, 'data')}`, `--checks=${checks}`, `--out=${join(dir, 'results')}`]; try { assert.equal(await main(['scores', ...args]), 0); assert.equal(await main(['draw', ...args]), 0); assert.equal(await main(['draw', ...args]), 1, 'never drawn twice'); assert.equal(await main(['nonsense']), 2); } finally { console.log = say; }
  assert.match(out[0], /Agreement with the measured difficulty of the top 10: rho -?[\d.]+ \(/); assert.match(out[0], /\| 1 \| دكتور اسنان عمان \| GO \d+ \| 4 \| (GO|MAYBE) \d+ \| [\d.]+ \| \d of \d+ \| \d+ (very easy|easy|possible|difficult|hard)/); assert.match(out[0], /## The same search with the location set to Amman\n\n\| # \|/); assert.match(out[0], /this sample is too small to prove that a score predicts rankings/);
});

test('replay and compare: the same saved websites, two engines side by side, verdicts kept only for the same finding', async () => {
  const w = W.makeResearchWeb(); const dir = mkdtempSync(join(tmpdir(), 'seomena-compare-')); const S = createStore(join(dir, 'list')); const no = { sleep: async () => {} }; const sites = [1, 2, 13].map((i) => ({ origin: 'https://' + w.clinicHost(i), level: 'place not known', best: null, groups: ['dental'] }));
  await collectAudits({ sites, store: S, atOnce: 1, run: (s) => auditSite(s, { fetch: w.fetch, store: S, crawl: { ...CRAWL, delay: 0 }, gapMs: 0, ...no }) }); S.json('sites.json', { audit: sites, holdout: [], rule: 'our own list' });
  for (const s of sites) { const h = new URL(s.origin).host; const r = S.readGz(`audits/${h}/result.json.gz`); r.issues.push({ id: 'old_rule', cat: 'tech', sev: 'high', scope: 'site', en: 'An old rule', count: 1, examples: [] }); r.scores = { ...r.scores, overall: 50 }; S.gz(`audits/${h}.result.json.gz`, r); S.jsonl(`audits/${h}.answers.jsonl.gz`, S.readJsonl(`audits/${h}/answers.jsonl.gz`)); }
  const say = console.log; const out = []; console.log = (s) => out.push(s); const base = [`--checks=${join(dir, 'checks')}`, `--out=${join(dir, 'results')}`]; const A = `--data=${join(dir, 'list')}`; const B = join(dir, 'again');
  try {
    assert.equal(await main(['replay', ...base, A]), 2, 'it asks where to write'); assert.equal(await main(['replay', ...base, A, `--to=${B}`]), 0); assert.equal(await main(['compare', ...base, A, `--with=${B}`, '--label=t']), 0);
    assert.equal(await main(['draw', ...base, A]), 0); const f = join(dir, 'checks', 'findings.json'); const list = JSON.parse(readFileSync(f, 'utf8')); writeFileSync(f, JSON.stringify(list.map((x) => ({ ...x, verdict: x.rule === 'old_rule' ? 'false' : 'true', why: 'looked' }))));
    assert.equal(await main(['draw', `--checks=${join(dir, 'checks2')}`, `--out=${join(dir, 'results')}`, `--data=${B}`, `--reuse=${f}`]), 0);
  } finally { console.log = say; }
  const C = JSON.parse(readFileSync(join(dir, 'results', 't.compare.json'), 'utf8')); assert.equal(C.sites.length, 3); assert.ok(C.sites.every((s) => s.before.score === 50 && s.missing === 0)); const old = C.rules.find((r) => r.rule === 'old_rule'); assert.deepEqual([old.before, old.after, old.gone.length, old.levelsBefore], [3, 0, 3, ['high']]);
  assert.deepEqual(C.rules.filter((r) => r.rule !== 'old_rule' && (r.before !== r.after || r.gone.length || r.added.length)), [], 'the same engine on the same pages finds the same'); assert.match(out.find((t) => /^# The same websites/.test(t)), /\| Middle score \| 50 \|/);
  const second = JSON.parse(readFileSync(join(dir, 'checks2', 'findings.json'), 'utf8')); assert.ok(second.length > 5); assert.deepEqual(second.filter((x) => x.rule === 'old_rule' || x.verdict !== 'true' || !x.reused).map((x) => [x.host, x.rule, x.page]), []); assert.deepEqual(readdirSync(join(dir, 'checks')), ['findings.json']);
});

const KEYS = { openai: 'OPENAI-secret-1234567', gemini: 'GEMINI-secret-1234567', claude: 'CLAUDE-secret-1234567', perplexity: '' };
const plan = { runs: 2, questions: [{ n: 1, lang: 'ar', text: 'مين افضل دكتور؟' }, { n: 2, lang: 'en', text: 'Best dentist?' }] };
const reply = (url) => (/openai/.test(url) ? { model: 'gpt-6-luna', output: [{ type: 'web_search_call' }, { type: 'message', content: [{ type: 'output_text', text: 'A', annotations: [{ url: 'https://a.example/' }] }] }], usage: { input_tokens: 300, output_tokens: 400 } }
  : /googleapis/.test(url) ? { modelVersion: 'gemini-3.5-flash-lite', candidates: [{ content: { parts: [{ text: 'B' }] }, groundingMetadata: { webSearchQueries: ['x', 'y'], groundingChunks: [{ web: { uri: 'https://v.example/1', title: 'b.example' } }] } }], usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 500 } }
    : { model: 'claude-haiku-5-5', content: [{ type: 'text', text: 'C' }], usage: { input_tokens: 9000, output_tokens: 300, server_tool_use: { web_search_requests: 1 } } });
const quiet = { sleep: async () => {} };

test('AI test: the cost is shown before anything is sent, and nothing runs without an approved amount', async () => {
  const S = createStore(mkdtempSync(join(tmpdir(), 'seomena-ai-')), { secrets: Object.values(KEYS) }); const C = aiCost({ plan, keys: KEYS, store: S });
  assert.deepEqual(C.rows.map((r) => [r.engine, r.calls]), [['openai', 4], ['gemini', 4], ['claude', 4]]); assert.ok(C.low > 0 && C.high > C.low); assert.deepEqual(C.noPrice, []);
  const other = aiCost({ plan, keys: KEYS, models: { openai: 'gpt-5.5', claude: 'claude-sonnet-5-6' }, store: S }); assert.deepEqual(other.noPrice, ['ChatGPT (OpenAI) (gpt-5.5)'], 'a model without a known price is never asked'); assert.ok(other.rows.find((r) => r.engine === 'claude').high > 2 * C.rows.find((r) => r.engine === 'claude').high);
  assert.deepEqual(aiCost({ plan, keys: KEYS, models: { openai: 'gpt-4.1-mini', gemini: 'gemini-2.5-flash', claude: 'claude-haiku-4-5' }, store: S }).rows, C.rows, 'a saved old default means the default of today');
  let sent = 0; await collectAi({ plan, keys: { openai: KEYS.openai }, models: { openai: 'gpt-5.5' }, maxUsd: 9, fetch: async () => { sent++; }, store: S, ...quiet }); assert.equal(sent, 0);
  let asked = 0; await assert.rejects(collectAi({ plan, keys: KEYS, maxUsd: 0, fetch: async () => { asked++; }, store: S, ...quiet }), /not approved/); assert.equal(asked, 0);
});

test('AI test: answers, sources, real model and cost are saved, no key in any file, and a second run asks for nothing', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'seomena-ai-')); const S = createStore(dir, { secrets: Object.values(KEYS) }); let asked = 0;
  const f = async (url) => { asked++; return new Response(JSON.stringify({ ...reply(url), echo: `key ${KEYS.openai}` }), { status: 200 }); };
  const r = await collectAi({ plan, keys: KEYS, maxUsd: 5, fetch: f, store: S, ...quiet }); assert.equal(asked, 12); assert.equal(r.saved, 12); assert.deepEqual(r.stopped, {});
  const one = readAi(S).find((x) => x.engine === 'gemini'); assert.equal(one.asked, 'gemini-3.5-flash-lite'); assert.equal(one.answered, 'gemini-3.5-flash-lite'); assert.deepEqual(one.urls, ['https://b.example/']); assert.equal(one.usage.searches, 2);
  near(readAi(S).find((x) => x.engine === 'openai').usd, (300 * 0.1 + 400 * 0.5) / 1e6 + 0.01, 1e-9); near(readAi(S).find((x) => x.engine === 'claude').usd, (9000 * 0.1 + 300 * 0.5) / 1e6 + 0.01, 1e-9);
  for (const file of readdirSync(join(dir, 'ai'))) assert.ok(!Object.values(KEYS).some((k) => k && readFileSync(join(dir, 'ai', file), 'utf8').includes(k)), file);
  await collectAi({ plan, keys: KEYS, maxUsd: 5, fetch: f, store: S, ...quiet }); assert.equal(asked, 12);
});

test('AI test: it stops at the approved amount, and an engine that keeps failing is left after three errors', async () => {
  const S = createStore(mkdtempSync(join(tmpdir(), 'seomena-ai-')), { secrets: Object.values(KEYS) }); let asked = 0;
  const r = await collectAi({ plan: { ...plan, runs: 7 }, keys: { claude: KEYS.claude }, maxUsd: 0.12, fetch: async (u) => { asked++; return new Response(JSON.stringify(reply(u))); }, store: S, ...quiet });
  assert.ok(r.usd <= 0.12 && asked < 14 && asked >= 5, `${asked} calls, $${r.usd}`); assert.match(r.stopped.claude, /approved amount/);
  // A question without an answer counts at its high price, and so does one that was open when the program was stopped.
  const S3 = createStore(mkdtempSync(join(tmpdir(), 'seomena-ai-')), { secrets: Object.values(KEYS) }); S3.json('ai/spent.json', { usd: 0.1, calls: 3, open: { claude: 0.03625 } }); let lost = 0;
  const slow = await collectAi({ plan, keys: { claude: KEYS.claude }, maxUsd: 5, fetch: async (u) => { if (lost++ < 1) throw new TypeError('fetch failed'); return new Response(JSON.stringify(reply(u))); }, store: S3, ...quiet }); assert.equal(slow.saved, 3); near(slow.usd, 0.1 + 0.03625 + 0.03625 + 3 * ((9000 * 0.1 + 300 * 0.5) / 1e6 + 0.01), 0.001);
  asked = 0; const S2 = createStore(mkdtempSync(join(tmpdir(), 'seomena-ai-')), { secrets: Object.values(KEYS) });
  const bad = await collectAi({ plan, keys: { openai: KEYS.openai }, maxUsd: 5, fetch: async () => { asked++; return new Response(JSON.stringify({ error: { message: `no credit for ${KEYS.openai}` } }), { status: 429 }); }, store: S2, ...quiet });
  assert.equal(asked, 3); assert.match(bad.stopped.openai, /three errors/); assert.ok(!JSON.stringify(bad).includes(KEYS.openai));
  near(costOf('openai', usageOf('openai', {}), 'gpt-4.1-mini'), 0.040412, 1e-9); near(costOf('openai', usageOf('openai', {}), 'gpt-6-luna'), 0.033153, 1e-9); // an unknown bill counts as the high case
  near(costOf('openai', { model: 'gpt-4.1-mini-2025-04-14', input: 300, output: 400, searches: 1 }, 'gpt-4.1-mini'), (8000 * 0.4 + 400 * 1.6) / 1e6 + 0.01, 1e-9); // this model bills 8,000 tokens per search
});

test('AI test: when an answer cannot be saved, every engine stops and nothing more is sent', async () => {
  const S = createStore(mkdtempSync(join(tmpdir(), 'seomena-ai-')), { secrets: Object.values(KEYS) }); const broken = { ...S, json: (rel, v) => { if (/^ai\/gemini-/.test(rel)) throw new Error('EPERM: operation not permitted'); return S.json(rel, v); } }; let sent = 0;
  await assert.rejects(collectAi({ plan: { ...plan, runs: 7 }, keys: KEYS, maxUsd: 9, fetch: async (u) => { sent++; await new Promise((r) => setTimeout(r, 5)); return new Response(JSON.stringify(reply(u))); }, store: broken, ...quiet }), /EPERM/);
  const until = sent; await new Promise((r) => setTimeout(r, 60)); assert.equal(sent, until); assert.ok(sent <= 6, `${sent} questions sent`);
});

test('the list of engine problems found while preparing: six, each one shown by a run of the engine', async () => {
  const rows = await knownProblems(); assert.equal(rows.length, 6); for (const r of rows) { assert.equal(typeof r.there, 'boolean', r.problem); assert.ok(r.shown.length > 20, r.problem); }
});

test('blind check: one task for a statement both engines made, no hint which engine it is from, verdicts go back to both', () => {
  const f = (id, host, rule, says, more = {}) => ({ id, host, rule, sev: 'high', says, page: null, pages: null, examples: [], verdict: null, why: '', ...more });
  const samples = { a: [f(1, 'one.example', 'no_map', 'No map'), f(2, 'one.example', 'thin_content', 'Thin pages', { page: 'https://one.example/a', pages: 3 }), f(3, 'two.example', 'no_faq', 'No FAQ')], b: [f(1, 'one.example', 'no_map', 'No map'), f(2, 'one.example', 'thin_content', 'Thin pages', { page: 'https://one.example/b', pages: 3 }), f(3, 'three.example', 'no_tel', 'No link', { verdict: 'true', why: 'kept' })] };
  const M = mix(samples, { parts: 2 }); const tasks = M.files.flat(); assert.equal(tasks.length, 4, 'the map is asked once, the kept verdict not at all'); assert.ok(tasks.every((t) => !('rule' in t) && !('sev' in t) && !('from' in t)));
  assert.ok(M.files.every((x) => new Set(x.map((t) => t.website)).size === x.map((t) => t.website).filter((w, i, a) => w !== a[i - 1]).length), 'a website stays in one piece'); assert.deepEqual(mix(samples, { parts: 2 }), M, 'the same seed, the same files');
  const verdicts = tasks.map((t) => ({ n: t.n, verdict: t.statement === 'No map' ? 'false' : 'true', why: 'seen', how: 'live' })); assert.deepEqual(merge(samples, M.key, verdicts.slice(1)), [verdicts[0].n]); assert.deepEqual(merge(samples, M.key, verdicts), []);
  assert.deepEqual([samples.a[0].verdict, samples.b[0].verdict, samples.a[1].verdict, samples.b[2].why], ['false', 'false', 'true', 'kept']);
});

test('comparison of two engines: a website without a score does not pull the range to 0', () => {
  const r = (host, score, sev) => ({ host, notMeasured: [], result: { grade: score == null ? null : 'B', scores: { overall: score }, issues: [{ id: 'x', sev }] } });
  const C = compare([r('a.example', 70, 'high'), r('b.example', 80, 'high'), r('c.example', 90, 'low')], [r('a.example', 60, 'low'), r('b.example', null, 'info'), r('c.example', 95, 'low')]);
  assert.deepEqual([C.after.low, C.after.high, C.after.median, C.after.unread], [60, 95, 77.5, 1]); const md = compareReport(C, { label: 't', enginesBefore: '1', engineAfter: '2', date: '2026-12-24' }); assert.match(md, /\| b\.example \| 80 B \| no score \|/); assert.ok(!/null/.test(md));
});

// Made-up searches: `drive` says which part of the score really moves the made-up positions, `noise` how much chance is in them.
const PARTS_OF_SCORE = ['terms', 'structure', 'headings', 'placement', 'upfront', 'facts', 'evidence'];
const madeUp = ({ drive, noise, seed = 5, count = 40 }) => { const rnd = seeded(seed); return Array.from({ length: count }, (_, i) => { const pages = Array.from({ length: 9 }, () => { const shares = Object.fromEntries(PARTS_OF_SCORE.map((k) => [k, rnd()])); return { shares, pull: (drive ? shares[drive] : 0) + noise * rnd() }; }).sort((a, b) => b.pull - a.pull); return { n: i + 1, set: i % 10 < 3 ? 'test' : 'tune', rows: pages.map((p, k) => ({ rank: k + 1, shares: p.shares })) }; }); };

test('weights: found on the searches for tuning, taken only when they win on the ones set aside', () => {
  const clear = calibrate(madeUp({ drive: 'facts', noise: 0.4 }), { starts: 2, steps: 80, runs: 3 }); assert.equal(clear.take, true); assert.ok(clear.splits.gain.low > 0 && clear.splits.runs === 3 && clear.splits.searches > 12); assert.deepEqual([clear.tune, clear.test], [28, 12]); assert.ok(clear.onTest.after > clear.onTest.before + 0.2 && clear.onTest.gain.low > 0); const share = (W) => (1 - W.seoShare) * W.ai.facts; assert.ok(share(clear.found) > share(CONTENT_WEIGHTS));
  // Positions that come from chance alone: whatever was found, the decision follows the 12, and the report says that the sample shows nothing.
  for (const seed of [1, 2, 3]) { const C = calibrate(madeUp({ drive: null, noise: 1, seed }), { starts: 1, steps: 40, runs: 3 }); assert.equal(C.take, C.onTest.gain.low > 0 && C.splits.gain.low > 0 && JSON.stringify(C.found) !== JSON.stringify(CONTENT_WEIGHTS)); assert.equal(C.take, false, 'noise never changes the weights'); const md = calibrationReport(C, { label: 't', engine: 'x', date: 'd' }); assert.match(md, C.take ? /new weights are taken/ : /Today's weights stay/); if (C.onTest.gain.low <= 0) assert.match(md, /includes 0: this sample does not show a real difference/); assert.match(md, /no proof that the score predicts rankings/); }
  const W = clear.found; assert.equal(Object.values(W.seo).reduce((a, x) => a + x, 0), 100); assert.equal(Object.values(W.ai).reduce((a, x) => a + x, 0), 100); assert.ok([...Object.values(W.seo), ...Object.values(W.ai)].every((x) => x >= 0 && x % 5 === 0));
  assert.deepEqual(calibrate(madeUp({ drive: 'facts', noise: 0.4 }), { starts: 2, steps: 80, runs: 3 }).found, W, 'the same data gives the same weights');
  const said = (low, high, [a, b] = [low, high]) => calibrationReport({ enough: true, take: low > 0 && a > 0, splits: { runs: 200, searches: 27, gain: { value: (a + b) / 2, low: a, high: b } }, tune: 28, test: 12, tried: [], price: 0, today: CONTENT_WEIGHTS, found: CONTENT_WEIGHTS, onTune: {}, onTest: { gain: { value: (low + high) / 2, low, high } } }, { label: 't' }); assert.match(said(-0.85, -0.44), /below 0: the new weights are worse/); assert.match(said(-0.2, 0.3), /includes 0/); assert.match(said(0.1, 0.3), /taken[\s\S]*better beyond chance/); assert.match(said(0.02, 0.54, [-0.04, 0.19]), /Today's weights stay[\s\S]*lies above 0\.\nOne split can be lucky[\s\S]*not better beyond chance/, 'a lucky split does not change the weights');
  const few = calibrate(madeUp({ drive: 'facts', noise: 0.4, count: 12 })); assert.equal(few.enough, false); assert.match(calibrationReport(few, { label: 't' }), /Not measured/);
});

test('weights: the seven numbers and the shape in the engine say the same, a missing part is left out', () => {
  const v = [0.3, 0.12, 0.09, 0.09, 0.4 * 35 / 90, 0.4 * 35 / 90, 0.4 * 20 / 90]; const W = shape(v); assert.ok(Math.abs(W.seoShare - 0.6) < 1e-9 && Math.abs(W.seo.terms - 50) < 1e-9 && Math.abs(W.ai.facts - 35) < 1e-9); assert.deepEqual(shape(v, { step: 5 }), CONTENT_WEIGHTS);
  const full = Object.fromEntries(PARTS_OF_SCORE.map((k) => [k, 1])); assert.equal(Math.round(combine(full).score), 100); const { facts, ...without } = full; assert.equal(Math.round(combine(without).ai), 100); assert.equal(facts, 1); assert.equal(meanRho([], CONTENT_WEIGHTS), null);
});

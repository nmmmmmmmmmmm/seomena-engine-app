// Content Editor, GEO Lab and Keyword data backends against local fixture pages and mocked APIs (no real sites are contacted).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from '../helpers/static-server.mjs';
import * as Content from '../../app/backend/content.mjs';
import { runGeoLabJob, estimateGeoLab, renderGeoLabReport } from '../../app/backend/geolab.mjs';
import * as Wiki from '../../app/backend/strategy/wiki.mjs';
import { serpCheck } from '../../app/backend/serp.mjs';
import { makeFakeFetch } from '../helpers/fake-net.mjs';
import { listReports, checkReportPath } from '../../app/backend/reports.mjs';

const FX = fileURLToPath(new URL('../../engine/test/fixtures/content/', import.meta.url)).replace(/\/$/, '');
const KW = 'صيانة مكيفات في عمان';
const GOOD = readFileSync(join(FX, 'good-draft.md'), 'utf8');
let srv; let tmp;
before(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'seomena-content-'));
  srv = await startStaticServer(FX, { onRequest: (req, res) => { if (req.url === '/robots.txt') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('User-agent: *\nDisallow: /off.html\n'); return true; } return false; } });
});
after(async () => { await srv.close(); rmSync(tmp, { recursive: true, force: true }); });

const urls = () => ['c1', 'c2', 'c3', 'c4', 'c5', 'off'].map((f) => `${srv.origin}/${f}.html`);
const draft = { title: 'صيانة مكيفات في عمان | من 15 دينار', description: 'صيانة مكيفات في عمان: تنظيف المكيف السبليت من 15 دينار وتعبئة غاز الفريون من 25 دينار، فني يصلك خلال ساعتين.', url: '', text: GOOD };
let project;

test('content: guidelines from competitor URLs (robots.txt followed), live score, fan-out', async () => {
  const lines = [];
  project = await Content.buildGuidelines({ keyword: KW, urls: [...urls(), `${srv.origin}/missing.html`], extraQuestions: ['كم سعر صيانة المكيف'], onProgress: (x) => lines.push(x.line) });
  assert.equal(project.pages.length, 5);
  assert.deepEqual(project.failed.map((f) => f.reason).sort(), ['HTTP 404', 'blocked by robots.txt']);
  assert.ok(project.model.terms.length >= 20 && project.model.terms[0].primary);
  assert.equal(project.competitorScores.n, 5);
  assert.ok(lines.some((l) => /blocked by robots/.test(l)));
  assert.ok(!('html' in project.pages[0]) && project.pages[0].blocks.length > 5, 'pages are stored slim');
  const s = Content.scoreProject(project, draft);
  assert.ok(s.score >= 70 && s.seo >= 65 && s.ai >= 65, `score ${s.score} seo ${s.seo} ai ${s.ai}`);
  const thin = Content.scoreProject(project, { title: KW, text: `# ${KW}\n\nنصلح المكيفات.\n` });
  assert.ok(thin.score < s.score - 30);
  const f = Content.fanoutProject(project, draft);
  assert.ok(f.items.length >= 14 && f.coverage > 50, `coverage ${f.coverage}`);
  const s2 = Content.scoreProject(project, draft, { fanout: f });
  assert.ok(s2.aiParts.some((p) => p.id === 'fanout'));
  assert.throws(() => Content.scoreProject(null, draft), /Build the guidelines first/);
  await assert.rejects(Content.buildGuidelines({ keyword: KW, urls: [`${srv.origin}/c1.html`] }), /Only 1 competitor page/);
});

test('content: import a page as a draft, export HTML, save and reopen a project', async () => {
  const d = await Content.importUrl(`${srv.origin}/c3.html`);
  assert.ok(d.text.startsWith('# فني صيانة مكيفات في عمان') && /## /.test(d.text) && d.words > 60);
  await assert.rejects(Content.importUrl(`${srv.origin}/off.html`), /robots/);
  const html = Content.draftToHtml({ title: 'T', description: 'D', text: '# عنوان\n\nفقرة [رابط](https://a.jo/x).\n\n- بند 1\n- بند 2\n\n> اقتباس' });
  assert.ok(html.includes('dir="rtl"') && html.includes('<h1>عنوان</h1>') && html.includes('<a href="https://a.jo/x">رابط</a>') && html.includes('<li>بند 2</li>') && html.includes('<blockquote>'));
  assert.ok(!Content.draftToHtml({ text: '<script>alert(1)</script>' }).includes('<script>alert'));
  assert.match(Content.draftToHtml({ text: 'قبل\n\n| الخدمة | السعر |\n|---|---|\n| تنظيف | 15 دينار |\n\nبعد' }), /<p>قبل<\/p>\n<table>\n<tr><th>الخدمة<\/th><th>السعر<\/th><\/tr>\n<tr><td>تنظيف<\/td><td>15 دينار<\/td><\/tr>\n<\/table>\n<p>بعد<\/p>/);
  for (const body of ['', '  ', '<!-- nothing -->', '<div id="app"></div><script>render()</script>']) await assert.rejects(Content.importUrl('https://x.example/', { fetch: async (u) => ({ ok: true, status: 200, url: u, headers: new Headers({ 'content-type': 'text/html' }), text: async () => (/robots/.test(u) ? '' : body) }) }), /the page has no text/, body);
  const saved = Content.saveProject(tmp, { ...project, draft });
  assert.ok(existsSync(saved.file));
  const list = Content.listProjects(tmp); assert.equal(list.length, 1); assert.equal(list[0].keyword, KW); assert.equal(list[0].words, Content.scoreProject(project, draft).structure.values.words, 'the list counts words as the editor does, without addresses of pictures');
  const back = Content.loadProject(tmp, saved.id); assert.equal(back.draft.text, GOOD); assert.equal(back.model.terms.length, project.model.terms.length);
  assert.ok(Content.scoreProject(back, draft).score > 0);
  assert.throws(() => Content.loadProject(tmp, '../etc/passwd'), /Bad project name/);
});

const okJson = (body, status = 200) => ({ ok: status < 400, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) });

test('content: Serper results and the AI helpers (mocked API)', async () => {
  const calls = [];
  const fetchSerper = async (url, init) => { calls.push({ url, init }); return okJson({ organic: [{ position: 1, title: 'A', link: 'https://a.jo/x', snippet: 's' }, { position: 2, title: 'B', link: 'https://b.jo/y' }], peopleAlsoAsk: [{ question: 'كم سعر صيانة المكيف؟' }], relatedSearches: [{ query: 'صيانة مكيفات خلدا' }] }); };
  const r = await Content.serperTop({ q: KW, key: 'k-123', fetch: fetchSerper });
  assert.deepEqual(r.results.map((x) => x.url), ['https://a.jo/x', 'https://b.jo/y']); assert.equal(r.questions.length, 1); assert.equal(r.related[0], 'صيانة مكيفات خلدا');
  assert.equal(calls[0].init.headers['x-api-key'], 'k-123'); assert.equal(JSON.parse(calls[0].init.body).gl, 'jo'); assert.equal(JSON.parse(calls[0].init.body).hl, 'ar');
  await assert.rejects(Content.serperTop({ q: KW, key: '' }), /Serper key/);
  await assert.rejects(Content.serperTop({ q: KW, key: 'secret-key', fetch: async () => okJson({ message: 'bad secret-key' }, 403) }), (e) => !e.message.includes('secret-key'));
  const tool = (name, input) => async () => okJson({ content: [{ type: 'tool_use', name, input }], usage: { input_tokens: 100, output_tokens: 50 }, stop_reason: 'tool_use' });
  const f = await Content.aiFacts({ keyword: KW, key: 'k', model: 'claude-sonnet-5-5', fetch: tool('answer_facts', { facts: [{ fact: 'سعر تنظيف المكيف السبليت بالدينار', terms: ['سعر', 'تنظيف'], numeric: true }, { fact: 'مدة الزيارة', terms: ['مدة'], numeric: true }, { fact: '', terms: [], numeric: false }] }) });
  assert.equal(f.facts.length, 2); assert.ok(f.usage.calls === 1 && f.usage.usd >= 0);
  const q = await Content.aiFanout({ keyword: KW, key: 'k', model: 'claude-sonnet-5-5', fetch: tool('fanout', { queries: [{ q: 'كم سعر صيانة المكيف في عمان', type: 'price' }, { q: 'كم سعر صيانة المكيفات في عمان', type: 'price' }, { q: 'أفضل فني صيانة مكيفات في خلدا', type: 'local' }] }) });
  assert.equal(q.queries.length, 2, 'near-duplicate sub-queries are merged');
});

test('geo lab job: draft vs edited draft on the project pages, report saved and listed', async () => {
  const weak = { title: 'خدمات', text: '# خدماتنا\n\nنقدم خدمات منزلية متنوعة بجودة عالية في كل الأوقات ونهتم برضا الزبائن دائما ونعمل بسرعة.\n' };
  let n = 0;
  const generate = async ({ user, trial }) => { n++; const blocks = user.split(/\n\n(?=\[\d+\])/).slice(1); const best = blocks.map((b, i) => ({ i, s: (b.match(/دينار|الفريون|تنظيف|سعر/g) || []).length + ((trial + i) % 3) * 0.2 })).sort((a, b) => b.s - a.s); return `السعر من 15 دينار [${best[0].i + 1}]. التعبئة من 25 دينار [${best[1].i + 1}][${best[2].i + 1}].`; };
  const r = await runGeoLabJob({ query: 'كم سعر صيانة المكيف في عمان', competitorPages: project.pages.slice(0, 4), yours: { mode: 'draft', draft: weak }, edited: draft, trials: 6, generate, outDir: tmp });
  assert.equal(n, 12); assert.equal(r.result.variants.length, 2); assert.equal(r.result.sources, 5);
  assert.ok(r.result.diff && r.result.diff.mean > 0, 'the complete draft wins');
  assert.ok(existsSync(r.files.html) && existsSync(r.files.json));
  const html = readFileSync(r.files.html, 'utf8'); assert.ok(html.includes('GEO Lab') && html.includes('Fair share'));
  const rep = listReports(tmp).find((x) => x.type === 'geolab'); assert.ok(rep && /share/.test(rep.score)); assert.ok(checkReportPath(tmp, rep.path));
  await assert.rejects(runGeoLabJob({ query: 'x', yours: { mode: 'draft', draft: { text: '' } }, competitorPages: project.pages, generate }), /draft is empty/);
  await assert.rejects(runGeoLabJob({ query: 'x', yours: { mode: 'draft', draft: weak }, competitorPages: project.pages }), /Anthropic key/);
  const asked = n; const shell = async (u) => (String(u).endsWith('/robots.txt') ? new Response('', { status: 404 }) : new Response('<!DOCTYPE html><html><head><title>Clinic</title></head><body><div id="root"></div><script>start()</script></body></html>', { status: 200, headers: { 'content-type': 'text/html' } }));
  await assert.rejects(runGeoLabJob({ query: 'x', yours: { mode: 'url', url: 'https://shell.example/' }, competitorPages: project.pages, generate, fetch: shell }), /no text for the test/); assert.equal(n, asked, 'no question is paid for a page that has no words in its HTML');
  const e = estimateGeoLab({ competitors: 5, variants: 2, trials: 8, model: 'claude-haiku-4-5' }); assert.equal(e.calls, 16); assert.ok(e.usd > 0 && e.usd < 1);
  assert.ok(renderGeoLabReport({ ...r.result, query: '<b>x</b>' }).includes('&lt;b&gt;x&lt;/b&gt;'));
});

test('keyword data: Wikipedia interest, most read in Jordan, Open PageRank (mocked)', async () => {
  const seen = [];
  const f = async (url, init = {}) => {
    seen.push({ url: String(url), ua: init.headers && init.headers['user-agent'] });
    if (url.includes('/search/title')) return okJson({ pages: [{ title: 'تبييض الأسنان', key: 'تبييض_الأسنان' }, { title: 'أسنان', key: 'أسنان' }] });
    if (url.includes('/per-article/')) return okJson({ items: Array.from({ length: 12 }, (_, i) => ({ timestamp: `2026${String(i + 1).padStart(2, '0')}0100`, views: 1000 + i * 100 })) });
    if (url.includes('/top-per-country/JO/')) return okJson({ items: [{ articles: [{ article: 'الصفحة_الرئيسية', project: 'ar.wikipedia', views_ceil: 90000, rank: 1 }, { article: 'عمان', project: 'ar.wikipedia', views_ceil: 12300, rank: 2 }, { article: 'Amman', project: 'en.wikipedia', views_ceil: 4500, rank: 3 }, { article: 'X', project: 'fr.wikipedia', views_ceil: 100, rank: 4 }] }] });
    if (url.includes('openpagerank')) return okJson({ results: [{ domain: 'seo-mena.com', found: true, open_page_rank: 2.1, rank: 9000000, referring_domains: 12 }] });
    return okJson({}, 404);
  };
  const d = await Wiki.wikiDemand(['تبييض الأسنان', 'zzzz qqqq'], { fetch: async (u, i) => (u.includes('zzzz') ? okJson({ pages: [] }) : f(u, i)), delayMs: 0, cacheDir: join(tmp, 'cache', 'suggest') });
  assert.equal(d[0].article, 'تبييض الأسنان'); assert.equal(d[0].median, 1500); assert.equal(d[0].monthly.length, 12); assert.ok(d[0].trend > 0); assert.equal(d[1].note, 'No matching Wikipedia article');
  assert.ok(seen.every((s) => /SEOMENAEngine\/2\.1 \(https:\/\/seo-mena\.com; hello@seo-mena\.com\)/.test(s.ua)), 'descriptive User-Agent on every Wikimedia call');
  const again = await Wiki.wikiDemand(['تبييض الأسنان'], { fetch: async () => { throw new Error('should use the cache'); }, delayMs: 0, cacheDir: join(tmp, 'cache', 'suggest') });
  assert.equal(again[0].median, 1500);
  const top = await Wiki.topInCountry({ country: 'JO', fetch: f, now: new Date('2026-12-19T00:00:00Z') });
  assert.equal(top.month, '2026-11'); assert.deepEqual(top.articles.map((a) => a.article), ['عمان', 'Amman']);
  assert.ok(seen.some((s) => s.url.includes('/top-per-country/JO/all-access/2026/11/all-days')));
  const o = await Wiki.openPageRank(['https://www.seo-mena.com/x', 'seo-mena.com'], { key: 'k', fetch: f });
  assert.equal(o.length, 1); assert.equal(o[0].pageRank, 2.1);
});

test('Top 10 check: difficulty, intent, weak spots, clusters, cache, and the keys stay out of errors', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'serp-')); const cacheDir = join(dir, 'suggest');
  try {
    const f = makeFakeFetch(globalThis.fetch);
    const kws = ['صيانة مكيفات في عمان', 'اسعار صيانة مكيفات في عمان', 'كيف انظف المكيف'];
    const R = await serpCheck({ keywords: kws, gl: 'jo', serperKey: 'SERPER-SECRET', oprKey: 'OPR-SECRET', cacheDir, fetch: f, you: 'ac2.example.jo' });
    assert.equal(R.usage.serperCalls, 3); assert.equal(f.calls.opr, 1);
    assert.equal(R.rows.length, 3);
    const [a, b, c] = R.rows;
    assert.ok(a.difficulty.kd != null && a.difficulty.kd < 30, `local SERP of small sites is easy (${a.difficulty.kd})`);
    assert.equal(a.intent.primary, 'local'); assert.ok(a.features.some((x) => /Local pack/.test(x)));
    assert.equal(c.intent.primary, 'informational'); assert.ok(c.features.includes('Featured snippet'));
    assert.ok(a.weakSpots.some((w) => w.domain === 'facebook.com'));
    assert.equal(a.youRank, 2);
    assert.deepEqual(R.clusters.map((x) => x.keywords.map((k) => k.keyword)), [[kws[0], kws[1]], [kws[2]]]);
    // Second run: everything from the cache, no network.
    const f2 = makeFakeFetch(globalThis.fetch);
    const R2 = await serpCheck({ keywords: kws, serperKey: 'SERPER-SECRET', oprKey: 'OPR-SECRET', cacheDir, fetch: f2 });
    assert.equal(R2.usage.serperCalls, 0); assert.equal(R2.usage.cached, 3); assert.equal(f2.calls.serper || 0, 0); assert.equal(f2.calls.opr || 0, 0);
    assert.deepEqual(R2.rows.map((r) => r.difficulty.kd), R.rows.map((r) => r.difficulty.kd));
    for (const file of readdirSync(join(dir, 'serp'))) assert.ok(!readFileSync(join(dir, 'serp', file), 'utf8').includes('SECRET'), 'no key in the cache');
    // Without the Open PageRank key the difficulty is unknown, the rest still works.
    const R3 = await serpCheck({ keywords: ['زراعة الاسنان'], serperKey: 'SERPER-SECRET', cacheDir, fetch: makeFakeFetch(globalThis.fetch) });
    assert.equal(R3.rows[0].difficulty.kd, null); assert.equal(R3.hasOpr, false);
    // A Serper error never shows the key.
    await assert.rejects(serpCheck({ keywords: ['تبييض الاسنان'], serperKey: 'SERPER-SECRET', fetch: makeFakeFetch(globalThis.fetch, { serperFail: true }) }), (e) => /Serper: HTTP 403/.test(e.message) && !e.message.includes('SERPER-SECRET'));
    await assert.rejects(serpCheck({ keywords: ['x'], serperKey: '' }), /Serper key/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('LLM text call: Claude 5 models get no temperature and thinking off, older ones keep temperature, one relaxed retry on a 400', async () => {
  const { createLlm, priceOf } = await import('../../app/backend/strategy/llm.mjs');
  const bodies = []; let fail = 0;
  const f = async (url, init) => {
    const b = JSON.parse(init.body); bodies.push(b);
    if (fail > 0) { fail--; return new Response(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'temperature is not supported on this model' } }), { status: 400 }); }
    return new Response(JSON.stringify({ content: [{ type: 'thinking', thinking: '...' }, { type: 'text', text: 'جواب [1]' }], stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 100 } }), { status: 200 });
  };
  const h5 = createLlm({ key: 'K', model: 'claude-haiku-5-5', fetch: f });
  assert.equal(await h5.text({ system: 's', user: 'u' }), 'جواب [1]');
  assert.equal(bodies[0].temperature, undefined); assert.deepEqual(bodies[0].thinking, { type: 'disabled' });
  const o5 = createLlm({ key: 'K', model: 'claude-opus-5-5', fetch: f }); await o5.text({ system: 's', user: 'u', maxTokens: 800 });
  assert.equal(bodies[1].thinking, undefined); assert.equal(bodies[1].max_tokens, 4800);
  const h4 = createLlm({ key: 'K', model: 'claude-haiku-4-5', fetch: f }); fail = 1;
  assert.equal(await h4.text({ system: 's', user: 'u', temperature: 0.7 }), 'جواب [1]');
  assert.equal(bodies[2].temperature, 0.7); assert.equal(bodies[3].temperature, undefined, 'retried without temperature');
  assert.equal(h4.usage().calls, 1); assert.equal(h4.usage().usd, 0.002, 'Haiku 4.5 at $1 / $5');
  assert.equal(h5.usage().usd, 0, 'Haiku 5.5 at $0.10 / $0.50 rounds to $0.000 for 1,100 tokens');
  assert.deepEqual(priceOf('claude-haiku-4-5-20251001'), [1, 5]);
  const { estimateGeoLab } = await import('../../app/backend/geolab.mjs');
  const a = estimateGeoLab({ competitors: 5, variants: 2, trials: 8 }); const b = estimateGeoLab({ competitors: 5, variants: 2, trials: 8, model: 'claude-haiku-4-5' });
  assert.equal(a.model, 'claude-haiku-5-5'); assert.ok(a.inputTokens > b.inputTokens, 'Claude 5 counts more tokens'); assert.ok(a.usd < b.usd / 5, 'and still costs far less');
});

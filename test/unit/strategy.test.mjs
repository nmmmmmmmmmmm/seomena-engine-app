// One-button client strategy: free sources, scoring, AI steps (mocked) and the full run against local fixture sites.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from '../helpers/static-server.mjs';
import { makeFakeFetch, TRENDS_RSS } from '../helpers/fake-net.mjs';
import { normKey, stem, stems, wordCount } from '../../app/backend/strategy/normalize.mjs';
import { createSuggestClient, expandSeeds, expansionQueries, parseSuggest, createCollector, seedFilter } from '../../app/backend/strategy/suggest.mjs';
import { parseTrendsRss, relevantTrends } from '../../app/backend/strategy/trends.mjs';
import { sampleSite, pickPages } from '../../app/backend/strategy/sites.mjs';
import { createLlm, priceOf, DEFAULT_STRATEGY_MODEL } from '../../app/backend/strategy/llm.mjs';
import { intentOf, scoreOf, verdictOf, demandOf, winnabilityOf, winnabilityFromTop10, buildTables, calendar, WIN_RULES, VERDICT_RULES, NO_STRENGTH, placesText } from '../../app/backend/strategy/score.mjs';
import { normalizeIntake, saveClient, loadClient, listClients, clientPath, parseGscCsv } from '../../app/backend/strategy/intake.mjs';
import { runStrategyJob, estimateRun } from '../../app/backend/strategy/pipeline.mjs';
import { placesFor } from '../../app/backend/strategy/offsite.mjs';
import { strategyMd } from '../../app/backend/sync.mjs';

const fx = (p) => fileURLToPath(new URL('../fixtures/strategy/' + p, import.meta.url));
let client; let compa; let compb; let tmp;
before(async () => { client = await startStaticServer(fx('client')); compa = await startStaticServer(fx('compa')); compb = await startStaticServer(fx('compb')); tmp = mkdtempSync(join(tmpdir(), 'seomena-strategy-')); });
after(async () => { await client.close(); await compa.close(); await compb.close(); rmSync(tmp, { recursive: true, force: true }); });
const KEY = 'sk-ant-FAKE-strategy-key-9999';
const INTAKE = () => ({
  nameAr: 'عيادة سمايل للاختبار', nameEn: 'Smile Test Clinic', website: client.origin, industry: 'dental', oneLiner: 'عيادة اسنان في عمان: تبييض وزراعة وتقويم',
  services: 'تبييض الاسنان | 120 دينار\nزراعة الاسنان\nتقويم الاسنان', locations: 'عمان\nخلدا', countries: ['JO'], languages: ['ar', 'en'],
  questions: 'كم يدوم التبييض؟\nهل الزراعة مؤلمة؟', experts: 'د. سارة | طبيبة اسنان | رقم ترخيص 1234', differentiators: 'طبيبة تقويم في خلدا',
  competitors: `مركز أ | ${compa.origin}\nعيادة ب | ${compb.origin}`, seasons: 'قبل الاعراس في الصيف', pagesPerWeek: 2, depth: 'quick', maxCompetitorPages: 10,
});

test('normalisation: Arabic letters, diacritics, stems', () => {
  assert.equal(normKey('أسعارُ  تبييضِ الأسنان؟'), 'اسعار تبييض الاسنان');
  assert.equal(normKey('عيادة إنجليزي ى'), 'عياده انجليزي ي');
  assert.equal(normKey('١٢٣ Dental'), '123 dental');
  assert.equal(stem('الاسنان'), 'اسن'); assert.equal(stem('والخدمات'), 'خدم'); assert.equal(stem('clinics'), 'clinic'); assert.equal(stem('agencies'), 'agency');
  assert.deepEqual(stems('افضل عيادة في عمان'), ['عياد', 'عمان']);
  assert.equal(wordCount('تبييض الاسنان في المنزل'), 4);
});

test('autocomplete: queries per seed, parsing, collector signals', () => {
  assert.ok(expansionQueries('تبييض الاسنان', 'ar', 'quick').length >= 20);
  assert.ok(expansionQueries('teeth whitening', 'en', 'standard').some((q) => q === 'teeth whitening z'));
  assert.deepEqual(parseSuggest('["q",["a","b"],[],{}]'), ['a', 'b']);
  const c = createCollector();
  c.add(['تبييض الاسنان', 'اسعار تبييض الاسنان'], { source: 'google', query: 'تبييض', lang: 'ar' });
  c.add(['اسعار تبييض الأسنان'], { source: 'bing', query: 'اسعار تبييض الاسنان', lang: 'ar' });
  const r = c.list().find((x) => x.key === 'اسعار تبييض الاسنان');
  assert.deepEqual(r.sources.sort(), ['bing', 'google']); assert.equal(r.hits, 2); assert.equal(r.bestPos, 0);
  assert.ok(r.minTyped < 0.4, 'typed only part of it');
});

test('autocomplete: ask for the next word, drop completions of a different word', async () => {
  const q = expansionQueries('شركة سيو', 'ar', 'standard');
  assert.ok(q.includes('شركة سيو '), 'bare seed ends with a space');
  assert.ok(q.includes('افضل شركة سيو '), 'before-modifier ends with a space');
  assert.ok(q.includes('شركة سيو في '), 'a preposition after the seed asks for the next word');
  assert.ok(q.includes('شركة سيو سعر'), 'a content word after the seed may still be completed');
  assert.ok(q.includes('شركة سيو ب'), 'letter queries unchanged');
  const ok = seedFilter('شركة سيو');
  assert.ok(ok('شركة سيو في عمان')); assert.ok(ok('افضل شركات السيو في الاردن'), 'plural and article still match');
  assert.ok(!ok('شركة سيوز القنيطرة')); assert.ok(!ok('شركة سيولة')); assert.ok(!ok('سيو مينا'));
  const en = seedFilter('seo agency');
  assert.ok(en('best seo agencies in amman')); assert.ok(!en('seo tools'));
  assert.ok(seedFilter('how')('anything'), 'a seed of stop words keeps everything');
  // A source that completes the last word: the noise is dropped and counted.
  const noisy = async (u) => { const q = new URL(u).searchParams.get('q'); return new Response(JSON.stringify([q, q.endsWith(' ') ? [q.trim() + ' في عمان', q.trim() + ' في الاردن'] : ['شركة سيولة', 'شركة سيوز القنيطرة', 'شركة سيو مينا']]), { status: 200 }); };
  const res = await expandSeeds([{ text: 'شركة سيو', lang: 'ar' }], { client: createSuggestClient({ fetch: noisy, delayMs: 0 }), depth: 'standard', sources: ['google'] });
  const keys = res.keywords.map((k) => k.keyword);
  assert.ok(keys.includes('شركة سيو في عمان')); assert.ok(!keys.some((k) => /سيولة|سيوز/.test(k)));
  assert.ok(res.stats.offTopic > 0); assert.ok(res.notes.some((n) => /left out/.test(n)));
});

test('autocomplete client: cache, rate limit, blocked source', async () => {
  const f = makeFakeFetch(fetch);
  const cacheDir = join(tmp, 'cache1');
  const cl = createSuggestClient({ fetch: f, cacheDir, delayMs: 0 });
  const a = await cl.get('google', 'تبييض الاسنان', { lang: 'ar', geo: 'JO' });
  assert.ok(a.includes('اسعار تبييض الاسنان'));
  const b = await createSuggestClient({ fetch: f, cacheDir, delayMs: 0 }).get('google', 'تبييض الاسنان', { lang: 'ar', geo: 'JO' });
  assert.deepEqual(a, b); assert.equal(f.calls.suggest, 1, 'second answer came from the disk cache');
  const fb = makeFakeFetch(fetch, { blockBing: true });
  const res = await expandSeeds([{ text: 'تبييض الاسنان', lang: 'ar' }], { client: createSuggestClient({ fetch: fb, delayMs: 0 }), depth: 'quick', sources: ['google', 'bing'] });
  assert.ok(res.keywords.length > 3, 'Google still answered');
  assert.ok(res.notes.some((n) => /bing stopped answering/.test(n)));
  assert.deepEqual(res.stats.blocked, ['bing']);
}, { timeout: 60000 });

test('trending RSS: parse and keep only items that match the client topics', () => {
  const items = parseTrendsRss(TRENDS_RSS, 'JO');
  assert.equal(items.length, 2); assert.equal(items[0].traffic, '500+'); assert.equal(items[0].trafficMin, 500);
  assert.equal(items[0].news[0].url, 'https://news.example/teeth');
  const rel = relevantTrends(items, ['تبييض الاسنان', 'زراعة الاسنان']);
  assert.equal(rel.length, 1); assert.equal(rel[0].title, 'تبييض الاسنان بالفحم');
});

test('site sampler: sitemap, home links, robots.txt, other hosts and files skipped', async () => {
  const a = await sampleSite(compa.origin + '/', { maxPages: 10 });
  assert.equal(a.robotsFound, true); assert.equal(a.sitemapUrls, 5);
  assert.ok(a.pages.some((p) => p.h1 === 'زراعة الاسنان في عمان'));
  assert.ok(!a.pages.some((p) => /pdf/.test(p.url)));
  const b = await sampleSite(compb.origin + '/', { maxPages: 10 });
  assert.ok(b.notes.some((n) => /No sitemap/.test(n)));
  assert.ok(b.pages.some((p) => p.h1 === 'تبييض الاسنان بالليزر'));
  assert.ok(!b.pages.some((p) => /private/.test(p.url)), 'robots.txt followed');
  assert.ok(b.pages.every((p) => p.url.startsWith(compb.origin)), 'other hosts skipped');
  assert.deepEqual(pickPages(['/a/', '/a/x/', '/b/', '/a/y/'], 'http://h.example', 2), ['http://h.example/a/', 'http://h.example/b/']);
});

test('site sampler: nothing on Facebook or in a directory is a page of the client; a free website in a folder is read, and only its folder', async () => {
  const asked = []; const site = { '/clinic': '<title>Clinic</title><h1>Clinic</h1><a href="/clinic/services">Services</a><a href="/shop">another website</a>', '/clinic/services': '<title>Services</title><h1>Services</h1>', '/shop': '<h1>Shop</h1>' };
  const web = async (u) => { asked.push(String(u)); const p = new URL(u).pathname; return site[p] ? new Response(`<!DOCTYPE html><html><body>${site[p]}</body></html>`, { status: 200, headers: { 'content-type': 'text/html' } }) : new Response('', { status: 404 }); };
  for (const u of ['https://www.facebook.com/OurClinic', 'https://www.medxjordan.com/ar/clinic/clinic-name']) { const r = await sampleSite(u, { fetch: web }); assert.deepEqual([r.pages.length, r.error, asked.length], [0, null, 0]); assert.match(r.notes[0], /not a website of its own/); }
  const r = await sampleSite('https://name.wixsite.com/clinic', { fetch: web }); assert.deepEqual(r.pages.map((p) => p.h1), ['Clinic', 'Services']);
});

test('AI client: forced tool JSON, retries, key never in errors', async () => {
  const f = makeFakeFetch(fetch);
  const llm = createLlm({ key: KEY, fetch: f });
  const r = await llm.tool({ system: 's', user: 'u', name: 'seeds', description: 'd', schema: { type: 'object' } });
  assert.ok(r.seeds.length >= 3); assert.equal(f.calls.keys[0], KEY);
  assert.equal(llm.usage().calls, 1); assert.equal(llm.usage().model, DEFAULT_STRATEGY_MODEL); assert.ok(llm.usage().usd > 0);
  const bad = createLlm({ key: KEY, fetch: makeFakeFetch(fetch, { anthropicFail: true }) });
  await assert.rejects(() => bad.tool({ system: 's', user: 'u', name: 'seeds', description: 'd', schema: { type: 'object' } }), (e) => /HTTP 401/.test(e.message) && !e.message.includes(KEY));
  let n = 0;
  const flaky = async (u, init) => (++n < 2 ? new Response('{}', { status: 529, headers: { 'retry-after': '0' } }) : makeFakeFetch(fetch)(u, init));
  const ok = await createLlm({ key: KEY, fetch: flaky }).tool({ system: 's', user: 'u', name: 'seeds', description: 'd', schema: { type: 'object' } });
  assert.ok(ok.seeds); assert.equal(n, 2);
  assert.throws(() => createLlm({ key: '' }), /No Anthropic key/);
  assert.deepEqual(priceOf('claude-sonnet-5-5'), [2, 10]); assert.deepEqual(priceOf('unknown-model'), [2, 10]);
}, { timeout: 30000 });

test('intent rules and score formula', () => {
  assert.equal(intentOf('اسعار تبييض الاسنان'), 'transactional');
  assert.equal(intentOf('افضل طبيب اسنان'), 'commercial');
  assert.equal(intentOf('كيف ابيض اسناني'), 'informational');
  assert.equal(intentOf('وظيفة طبيب اسنان في عمان'), 'jobs');
  assert.equal(intentOf('طبيب اسنان في عمان', { locations: ['عمان'] }), 'local');
  assert.equal(intentOf('dentist near me'), 'local');
  // A treatment with a place is a patient looking for a clinic (found in the accuracy project, 23 Dec 2026).
  for (const q of ['علاج طبيعي عمان', 'دكتور علاج طبيعي عمان', 'علاج الديسك بدون جراحة عمان', 'علاج طبيعي طريق المطار عمان', 'وين دكتور جلدية عمان']) assert.equal(intentOf(q, { locations: ['عمان'] }), 'local', q);
  assert.equal(intentOf('كيف اختار دكتور اسنان عمان', { locations: ['عمان'] }), 'informational');
  assert.equal(intentOf('اسباب الم الظهر'), 'informational'); assert.equal(intentOf('علاج الصداع'), 'informational'); assert.equal(intentOf('علاج طبيعي للظهر'), 'commercial'); assert.equal(intentOf('فوائد العلاج الطبيعي'), 'informational');
  assert.equal(intentOf('مركز الشفاء للاسنان', { competitorNames: ['مركز الشفاء'] }), 'navigational'); assert.equal(intentOf('smile clinic amman', { competitorNames: ['Smile'], locations: ['amman'] }), 'navigational'); assert.equal(intentOf('دكتور احمد الخطيب تقويم', { competitorNames: ['عيادة د. أحمد الخطيب'] }), 'navigational');
  for (const [k, name] of [['hollywood smile price amman', 'Smile'], ['هل زراعة الاسنان تدوم مدى الحياة', 'الحياة'], ['مركز اسنان عمان', 'مركز عمان للأسنان التخصصي']]) assert.notEqual(intentOf(k, { competitorNames: [name], locations: ['عمان', 'amman'] }), 'navigational', k);
  // Words that look like a purchase, a job or a service and are none.
  for (const k of ['التحاليل المطلوبة قبل زراعة الاسنان', 'كم مدة تقويم الاسنان تقريبا', 'كيف تستخدم فرشاة الاسنان الكهربائية', 'متى يستخدم واقي الاسنان الليلي', 'مواعيد ظهور الاسنان اللبنية', 'عرض اعراض التهاب اللثة', 'رقم الضرس السادس', 'number of sessions for laser hair removal', 'what to eat in order to keep teeth white', 'العناية بعد خلع السن']) assert.equal(intentOf(k), 'informational', k);
  for (const [k, right] of [['مطلوب طبيب اسنان', 'jobs'], ['رقم عيادة اسنان', 'transactional'], ['حجز موعد دكتور جلدية', 'transactional'], ['عروض تبييض الاسنان', 'transactional'], ['خدمات تمريض منزلي', 'commercial'], ['عيادة اسنان قريبة', 'local'], ['clinic phone number', 'transactional'], ['زراعة الاسنان قبل وبعد', 'commercial']]) assert.equal(intentOf(k), right, k);
  // Whole words: a job search is not a treatment, and a word inside another word means nothing (found by the tester, 24 Dec 2026).
  for (const [q, want] of [['وظائف طبيب اسنان', 'jobs'], ['وظائف ممرضين عمان', 'jobs'], ['مطلوب سكرتيرة عيادة', 'jobs'], ['علاج وظيفي', 'commercial'], ['مركز علاج وظيفي عمان', 'local'], ['العلاج الوظيفي للاطفال', 'commercial'], ['مراتب طبية', 'commercial'], ['حساب السعرات الحرارية', 'informational'], ['معرض اسنان', 'commercial'], ['بكم زراعة الاسنان', 'transactional'], ['باسعار مناسبة تقويم', 'transactional'], ['رقم عيادة اسنان', 'transactional']]) assert.equal(intentOf(q, { locations: ['عمان'] }), want, q);
  assert.equal(scoreOf({ value: 5, demand: 5, win: 5, click: 5, relevance: 5 }), 100);
  assert.equal(scoreOf({ value: 4, demand: 3, win: 3, click: 4, relevance: 5 }), 72);
  assert.equal(verdictOf(90, 'jobs', 5), 'NO'); assert.equal(verdictOf(72, 'commercial', 4), 'GO'); assert.equal(verdictOf(55, 'commercial', 4), 'MAYBE'); assert.equal(verdictOf(80, 'commercial', 1), 'NO'); assert.deepEqual([verdictOf(80, 'local', 5, 0.2), verdictOf(80, 'local', 5, 2), verdictOf(80, 'local', 5)], ['MAYBE', 'GO', 'GO'], 'a top 10 nobody new can win is no GO');
  assert.equal(demandOf({ sources: [] }, { impressions: 999 }).basis, 'search-console');
  assert.ok(demandOf({ sources: ['google', 'bing', 'youtube'], hits: 8, bestPos: 0, minTyped: 0.3 }).value > demandOf({ sources: ['google'], hits: 1, bestPos: 8, minTyped: 1 }).value);
  assert.ok(winnabilityOf('تبييض الاسنان في المنزل بسرعة', { coverage: 0 }) > winnabilityOf('تبييض', { coverage: 4 }));
  const cal = calendar([{ id: 'a', pillarCore: false, page_type: 'article', priority: 500, go: 3, maybe: 0 }, { id: 'b', pillarCore: true, page_type: 'service', priority: 10, go: 1, maybe: 0 }, { id: 'c', pillarCore: true, page_type: 'price', priority: 90, go: 1, maybe: 0 }], 2);
  assert.deepEqual(cal.map((r) => [r.cluster, r.week]), [['b', 1], ['c', 1], ['a', 2]], 'money pages first, 2 a week');
});

test('intake: validation, saved clients, Search Console CSV', () => {
  const i = normalizeIntake(INTAKE());
  assert.equal(i.services.length, 3); assert.equal(i.services[0].price, '120 دينار');
  assert.equal(i.competitors[0].name, 'مركز أ'); assert.equal(i.competitors[0].website, compa.origin + '/');
  assert.equal(i.experts[0].credentials, 'رقم ترخيص 1234'); assert.equal(i.website, client.origin + '/');
  assert.deepEqual(normalizeIntake(i), i, 'normalising twice changes nothing');
  const at = (website) => normalizeIntake({ ...INTAKE(), website }).website; assert.deepEqual(['https://www.facebook.com/OurClinic/', 'https://www.facebook.com/profile.php?id=111&ref=x', 'https://clinic.example/ar/about', 'https://sites.google.com/view/clinic/home'].map(at), ['https://www.facebook.com/OurClinic', 'https://www.facebook.com/profile.php?id=111', 'https://clinic.example/', 'https://sites.google.com/view/clinic'], 'a page on a platform is that page; a website is its first page'); assert.equal(at(at('https://www.facebook.com/OurClinic')), 'https://www.facebook.com/OurClinic');
  assert.throws(() => at('https://www.facebook.com/share/1AbCdEf/'), /share link does not say which page/);
  assert.throws(() => normalizeIntake({ ...INTAKE(), nameAr: '', nameEn: '' }), /business name/);
  assert.throws(() => normalizeIntake({ ...INTAKE(), services: '' }), /at least one service/);
  assert.throws(() => normalizeIntake({ ...INTAKE(), oneLiner: '' }), /required/);
  assert.throws(() => normalizeIntake({ ...INTAKE(), pagesPerWeek: 0 }), /Pages per week/);
  const dir = join(tmp, 'clients');
  const s = saveClient(dir, INTAKE());
  assert.equal(s.id, 'Smile_Test_Clinic');
  assert.deepEqual(listClients(dir).map((c) => c.name), ['Smile Test Clinic']);
  assert.deepEqual(loadClient(dir, s.id), normalizeIntake(INTAKE()));
  assert.throws(() => clientPath(dir, '../x'), /not valid/);
  const g = parseGscCsv('﻿Top queries,Clicks,Impressions,CTR,Position\nتبييض الاسنان,3,120,2.5%,8.4\n"dentist, amman",0,40,0%,21\n');
  assert.deepEqual(g[0], { query: 'تبييض الاسنان', clicks: 3, impressions: 120, position: 8.4 });
  assert.equal(g[1].query, 'dentist, amman');
  assert.throws(() => parseGscCsv('a,b\n1,2'), /not a Search Console/);
  assert.ok(placesFor('dental').some((p) => p.name === 'Vezeeta Jordan'));
});

test('full run: keywords, map, gaps, zero-day, off-site, briefs and files; no key in files', async () => {
  const log = []; const f = makeFakeFetch(fetch, { anthropicLog: log });
  const out = join(tmp, 'reports'); const prog = [];
  const est = estimateRun(INTAKE());
  assert.ok(est.lookups > 100 && est.usdHigh > est.usdLow && est.sites === 3);
  const gscRows = [{ query: 'تبييض الاسنان', clicks: 3, impressions: 120, position: 8.4 }];
  const r = await runStrategyJob({ intake: INTAKE(), key: KEY, outDir: out, cacheDir: join(tmp, 'cache2'), gscRows, onProgress: (p) => prog.push(p), deps: { fetch: f, delayMs: 0 } });
  for (const p of Object.values(r.files)) assert.ok(existsSync(p), p);
  assert.match(r.files.html, /Smile_Test_Clinic-strategy-\d{4}-\d{2}-\d{2}\.html$/);
  for (const p of Object.values(r.files)) assert.ok(!readFileSync(p, 'utf8').includes(KEY), 'key in ' + p);
  assert.deepEqual([...new Set(log.map((x) => x.name))], ['seeds', 'topical_map', 'assign', 'offsite', 'briefs']);
  const S = JSON.parse(readFileSync(r.files.json, 'utf8'));
  const c = (id) => S.clusters.find((x) => x.id === id);
  assert.equal(c('p1c1').action, 'improve'); assert.ok(c('p1c1').clientPage.endsWith('/services/whitening/'));
  assert.equal(c('p1c2').gap, 'competitors-only'); assert.deepEqual(c('p1c2').coveredBy, ['مركز أ']);
  assert.equal(c('p3c2').gap, 'open');
  assert.ok(S.keywords.some((k) => k.verdict === 'GO'), 'GO keywords');
  assert.ok(S.keywords.filter((k) => /وظيفة/.test(k.keyword)).every((k) => k.verdict === 'NO'), 'job searches are NO');
  const gk = S.keywords.find((k) => k.key === 'تبييض الاسنان'); assert.equal(gk.demandBasis, 'search-console'); assert.equal(gk.gscImpressions, 120);
  assert.equal(S.trends.length, 1); assert.equal(S.trends[0].title, 'تبييض الاسنان بالفحم');
  assert.ok(S.offsite.places.some((p) => p.verify));
  assert.ok(S.briefs.length >= 4 && S.briefs[0].answer_first);
  assert.ok(S.calendar[0].page_type === 'service' || S.calendar[0].page_type === 'price', 'money pages first');
  assert.ok(S.links.some((l) => l.from === 'p1c2' && l.to === 'pillar:p1'));
  const csv = readFileSync(r.files.keywords, 'utf8'); assert.ok(csv.startsWith('﻿keyword,score,verdict')); assert.ok(csv.includes('تبييض الاسنان'));
  const html = readFileSync(r.files.html, 'utf8');
  for (const s of ['Topical map: pillars and clusters', 'Content gap', 'Zero-day: publish first', 'Third-party presence and trust', 'Page briefs', 'Website standards']) assert.ok(html.includes(s), s);
  assert.ok(!/<script/i.test(html), 'report needs no JavaScript');
  assert.equal(r.card.counts.clusters, 6); assert.ok(r.card.counts.go > 0);
  assert.equal(prog.at(-1).pct, 1); assert.ok(prog.filter((p) => p.pct != null).every((p, i, a) => i === 0 || p.pct >= a[i - 1].pct - 0.2));
}, { timeout: 120000 });

test('winnability from the real first page: it follows how many places are open to a small business website, 5 when the client already stands there', () => {
  const room = (share) => ({ open: 3, of: 8, share }); assert.equal(winnabilityFromTop10({ room: room(1) }), 5); assert.equal(winnabilityFromTop10({ room: room(0) }), 0); assert.ok(winnabilityFromTop10({ room: room(0.6) }) > winnabilityFromTop10({ room: room(0.2) }));
  assert.equal(winnabilityFromTop10({ room: room(0.1), youRank: 7 }), 5); assert.equal(winnabilityFromTop10({ room: null }), null); assert.equal(winnabilityFromTop10({ room: room(0.6) }, { clientHasPage: true }), 3.5); assert.equal(verdictOf(82, 'local', 5, 1.9), 'MAYBE'); assert.equal(verdictOf(82, 'local', 5, 2.1), 'GO');
  const k = (keyword) => ({ keyword, key: normKey(keyword), lang: 'ar', sources: ['google'], hits: 3, bestPos: 1, minTyped: 0.4 }); const list = [k('عيادة اسنان عمان'), k('زراعة اسنان عمان'), k('تقويم اسنان عمان')];
  const row = (kd, basis, domains, share) => ({ difficulty: { kd, basis }, room: { open: Math.round(8 * share), of: 8, share }, youRank: null, top: domains.map((domain) => ({ domain, opr: basis === 'open pagerank' ? 5 : null })) });
  const { rows } = buildTables({ keywords: list, assignments: list.map((x) => ({ keyword: x.keyword, relevance: 5, intent: 'local' })), map: { pillars: [] }, top10: new Map([[list[0].key, row(85, 'open pagerank', ['altibbi.com', 'webteb.com', 'vezeeta.com', 'x.jo'], 0.16)], [list[1].key, row(10, 'kind of site', ['a.jo'], 0.9)]]) });
  const at = (x) => rows.find((r) => r.key === x.key); assert.deepEqual([at(list[0]).winBasis, at(list[1]).winBasis, at(list[2]).winBasis], ['top 10', 'top 10, site strength assumed', 'estimate']);
  assert.deepEqual(at(list[0]).ranking, ['altibbi.com', 'webteb.com', 'vezeeta.com']); assert.equal(at(list[0]).win, 0.8); assert.deepEqual(at(list[0]).room, { open: 1, of: 8, social: 0 }); assert.equal(at(list[0]).verdict, 'MAYBE'); assert.equal(at(list[1]).win, 4.5); assert.equal(at(list[2]).room, null); assert.ok(at(list[1]).score > at(list[0]).score, 'the same search words, another top 10, another score'); assert.equal(at(list[2]).difficulty, null);
});

test('winnability in words: the limit, the weight of a place and the pages on social networks are named, and a row that the limit holds says why', () => {
  assert.match(WIN_RULES, /higher up counts more/); assert.match(WIN_RULES, /Facebook/); assert.match(WIN_RULES, /adds 0\.5/); assert.match(WIN_RULES, /top 10 gets 5/); assert.match(VERDICT_RULES, /under 2 the verdict is MAYBE at best/); assert.match(NO_STRENGTH, /does not know counts as open/); assert.ok(!/key/.test(NO_STRENGTH), 'a key may be saved and the service may not answer');
  assert.deepEqual([[5, 0], [5, 2], [3, 3], [1, 1]].map(([open, social]) => placesText({ open, of: 8, social })), ['5 of 8 places open', '5 of 8 places open, 2 of them on social networks', '3 of 8 places open, all on social networks', '1 of 8 places open, on a social network']); assert.equal(placesText(null), '');
  const k = (keyword) => ({ keyword, key: normKey(keyword), lang: 'ar', sources: ['google', 'bing', 'youtube'], hits: 9, bestPos: 0, minTyped: 0.2 }); const list = [k('سعر زراعة الاسنان عمان'), k('سعر تقويم الاسنان عمان')]; const top = (share) => ({ difficulty: { kd: 50 }, room: { open: 1, of: 8, social: 1, share }, youRank: null, top: [{ domain: 'a.jo', opr: null }] });
  const { rows } = buildTables({ keywords: list, assignments: list.map((x) => ({ keyword: x.keyword, relevance: 5, intent: 'transactional' })), map: { pillars: [] }, top10: new Map([[list[0].key, top(0.3)], [list[1].key, top(0.6)]]) }); const of = (x) => rows.find((r) => r.key === x.key);
  assert.ok(of(list[0]).score >= 70, String(of(list[0]).score)); assert.deepEqual([of(list[0]).verdict, of(list[0]).held, of(list[1]).verdict, of(list[1]).held], ['MAYBE', true, 'GO', false]);
  const edge = buildTables({ keywords: list, assignments: list.map((x) => ({ keyword: x.keyword, relevance: 5, intent: 'transactional' })), map: { pillars: [] }, top10: new Map([[list[0].key, top(0.39)], [list[1].key, top(0.4)]]) }).rows; assert.deepEqual(edge.map((r) => [r.win, r.verdict]), [[2, 'GO'], [2, 'GO']], 'the verdict goes by the number that is shown');
});

test('full run with a Serper key: main keywords are measured, the rest says estimate; a failing key costs only the measurement', async () => {
  const base = { intake: INTAKE(), key: KEY, serpCache: join(tmp, 'serp'), cacheDir: join(tmp, 'cache2'), deps: { delayMs: 0 } }; const SERPER = 'SERPER-SECRET-1'; const OPR = 'OPR-SECRET-1'; const read = (r) => JSON.parse(readFileSync(r.files.json, 'utf8'));
  const f = makeFakeFetch(fetch); const r = await runStrategyJob({ ...base, outDir: join(tmp, 'top10'), serperKey: SERPER, oprKey: OPR, deps: { ...base.deps, fetch: f } }); const S = read(r);
  const measured = S.keywords.filter((k) => k.winBasis === 'top 10'); assert.ok(measured.length > 0 && measured.length <= 20, String(measured.length)); assert.equal(S.data.top10.read, measured.length); assert.equal(f.calls.serper, S.data.top10.searches); assert.equal(S.data.top10.strength, true); assert.match(S.data.top10.at, /^\d{4}-/);
  assert.ok(S.keywords.filter((k) => k.winBasis === 'estimate').length > 0); const same = (k) => [...new Set(stems(k.keyword))].sort().join(' '); assert.equal(new Set(measured.map(same)).size, measured.length, 'no search is spent on the same words in another order'); assert.ok(S.clusters.filter((c) => c.go + c.maybe > 0).slice(0, 3).every((c) => measured.some((k) => k.keyword === c.primary)) || measured.length === 20, 'the main keyword of a page comes first');
  const html = readFileSync(r.files.html, 'utf8'); assert.match(html, /Winnability is measured for \d+ main keywords from the real Google top 10 \(JO, \d{4}-\d\d-\d\d\)/); assert.match(html, />measured<\/div>/); assert.match(html, />estimate<\/div>/); assert.match(html, />\d of \d+ places open[^<]*<\/div>/); assert.match(html, /under 2 the verdict is MAYBE at best/); assert.ok(measured.every((k) => k.room.of >= 3 && k.room.open <= k.room.of)); assert.match(readFileSync(r.files.keywords, 'utf8').split('\r\n')[0], /winnability,winnability_basis,difficulty,open_places,ranks_first/);
  for (const p of Object.values(r.files)) for (const k of [KEY, SERPER, OPR]) assert.ok(!readFileSync(p, 'utf8').includes(k)); assert.equal(r.card.top10.read, measured.length); assert.match(strategyMd(r.card).md, /\(measured\) \|/);
  const g = makeFakeFetch(fetch); const again = read(await runStrategyJob({ ...base, outDir: join(tmp, 'top10b'), serperKey: SERPER, deps: { ...base.deps, fetch: g } })); assert.equal(g.calls.serper || 0, 0, 'the same day: from the cache'); assert.ok(again.keywords.some((k) => k.winBasis === 'top 10, site strength assumed') && !again.keywords.some((k) => k.winBasis === 'top 10'), 'without the Open PageRank key the strength is assumed, and it says so');
  const bad = read(await runStrategyJob({ ...base, serpCache: join(tmp, 'other', 'suggest'), outDir: join(tmp, 'top10c'), serperKey: SERPER, deps: { ...base.deps, fetch: makeFakeFetch(fetch, { serperFail: true }) } })); assert.ok(bad.keywords.every((k) => k.winBasis === 'estimate')); assert.equal(bad.data.top10, null); assert.ok(bad.notes.some((n) => /top 10 could not be read/.test(n) && !n.includes(SERPER)));
}, { timeout: 120000 });

test('full run: cancel stops it and writes nothing', async () => {
  const out = join(tmp, 'reports-cancel'); const ctrl = new AbortController();
  const f = makeFakeFetch(fetch);
  await assert.rejects(() => runStrategyJob({ intake: INTAKE(), key: KEY, outDir: out, signal: ctrl.signal, onProgress: (p) => { if (p.line && /Expanding/.test(p.line)) ctrl.abort(); }, deps: { fetch: f, delayMs: 5 } }), (e) => e.name === 'AbortError');
  assert.ok(!existsSync(out) || readdirSync(out).length === 0);
}, { timeout: 60000 });

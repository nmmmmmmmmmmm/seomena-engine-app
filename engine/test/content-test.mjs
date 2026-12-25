// Tests for the content model, Content Score, query fan-out and GEO Lab (engine 2.1). Run: node --test test/content-test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOMParser } from 'linkedom';
import * as T from '../src/text.js';
import { readPage, readDraft, toDraftText, isQuestion } from '../src/page.js';
import { buildModel, mergeQuestions } from '../src/terms.js';
import { scoreDraft, competitorScores, spearman, termTargets, combine, CONTENT_WEIGHTS } from '../src/score.js';
import { templateQueries, fanoutCoverage, passagesOf } from '../src/fanout.js';
import { parseAnswer, attribution, runLab, wilson, bootstrap, signTestP, rng, contextFor, buildPrompt, estimateLab } from '../src/geolab.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'content');
const load = (f) => readPage(new DOMParser().parseFromString(readFileSync(join(dir, f + '.html'), 'utf8'), 'text/html'), `https://${f}.example.jo/ac-maintenance/`);
const KW = 'صيانة مكيفات في عمان';
const comps = ['c1', 'c2', 'c3', 'c4', 'c5'].map(load);
const off = load('off');

export const GOOD = readFileSync(join(dir, 'good-draft.md'), 'utf8');
const goodDraft = () => readDraft({ text: GOOD, title: 'صيانة مكيفات في عمان | تنظيف وتعبئة غاز من 15 دينار', description: 'صيانة مكيفات في عمان: تنظيف المكيف السبليت من 15 دينار، تعبئة غاز الفريون من 25 دينار، فني يصلك خلال ساعتين وضمان 3 أشهر.', url: 'https://seo-mena.com/ac-maintenance-amman/' });

test('text: Arabic normalisation, tokens with harakat, light stems, sentences', () => {
  assert.equal(T.norm('أإآٱ ى ة ؤ ئ ٣'), 'اااا ي ه و ي 3');
  assert.deepEqual(T.tokenize('تقييمًا عند عمّان'), ['تقييم', 'عند', 'عمان']); // tanween alef dropped
  assert.equal(T.stem('المكيفات'), 'مكيف'); assert.equal(T.stem('والمكيف'), 'مكيف'); assert.equal(T.stem('مكيف'), 'مكيف');
  assert.equal(T.stem('agencies'), 'agency'); assert.equal(T.stem('services'), 'service');
  assert.deepEqual(T.sentences('السعر 3.5 دينار. كم المدة؟ ساعة'), ['السعر 3.5 دينار.', 'كم المدة؟', 'ساعة']);
  assert.equal(T.countPhrase(T.stemSeq('صيانة المكيفات في عمان وصيانة مكيف'), T.stemSeq('صيانة مكيفات').join(' ')), 2); // و is a conjunction prefix
  assert.deepEqual(T.clauses('السعر 15 دينار، والتعبئة 25: حسب الغاز'), ['السعر 15 دينار', 'والتعبئة 25', 'حسب الغاز']);
  const r = T.readability('Clean the filter every six months. Dirty filters raise power use. A technician checks the gas pressure before refilling it, which takes about one hour in most homes.');
  assert.equal(r.lang, 'en'); assert.ok(r.avgSentence > 5 && r.avgSentence < 15);
});

test('page: main content without menus and footers, facts, price, date; draft format round trip', () => {
  const p = comps[0];
  assert.equal(p.h1, 'صيانة مكيفات في عمان');
  assert.ok(p.headings.length >= 4);
  assert.ok(!/محفوظة|النشرة البريدية|الرئيسية/.test(p.text), 'menus, sidebar and footer are dropped');
  assert.ok(p.hasPrice && p.hasDateText && p.numbers >= 3);
  assert.ok(p.facts.some((s) => /15 دينار/.test(s)));
  const d = goodDraft();
  assert.equal(d.h1, KW); assert.equal(d.headings.length, 6); assert.equal(d.images, 1); assert.equal(d.lists, 1);
  assert.equal(d.quotes, 1); assert.ok(d.links.external >= 1 && d.sources >= 2); assert.ok(d.hasPrice && d.hasDateText);
  assert.ok(d.firstParagraph.startsWith('صيانة المكيفات في عمان تبدأ من 15 دينار'));
  const back = readDraft({ text: toDraftText(p) });
  assert.equal(back.headings.length, p.headings.length); assert.equal(back.h1, p.h1);
});

// Found on 25 Dec 2026 on 144 pages from Google's first results for clinics in Amman: 33 of them have 150 words or more and lost nearly all of them.
test('page: the ways real websites are built keep their text (page builders, one form around the page, plain divs, closed answers)', () => {
  const read = (body) => readPage(new DOMParser().parseFromString(`<!doctype html><html lang="ar"><head><title>t</title></head><body>${body}</body></html>`, 'text/html'), 'https://x.example/'); const long = (n, w = 'علاج الاسنان في العيادة بدون الم') => Array(n).fill(w).join('، ');
  const menu = '<header><nav><ul><li>الرئيسية</li><li>اتصل بنا</li></ul></nav></header>'; const foot = '<footer>جميع الحقوق محفوظة</footer>';
  const widget = (t) => `<div class="elementor-element elementor-widget elementor-widget-text-editor"><div class="elementor-widget-container"><p>${t}</p></div></div>`;
  const elementor = read(`${menu}<main class="site-main">${[1, 2, 3, 4].map((i) => widget(`القسم ${i}: ${long(5)}`)).join('')}</main>${foot}`); assert.ok(elementor.words > 120, `page builder ${elementor.words}`); assert.ok(!/الرئيسية|محفوظة/.test(elementor.text));
  const box = read(`${menu}<div class="content">${[1, 2, 3].map((i) => `<div class="widget gsc-heading"><h2>قسم ${i}</h2><ul><li>${long(6)}</li></ul></div>`).join('')}</div>${foot}`); assert.ok(box.words > 100, `boxes named widget ${box.words}`);
  const form = read(`<form id="aspnetForm" action="./"><input type="hidden" value="1">${menu}<div><h1>عن العيادة</h1><p>${long(30)}</p><form><label>الاسم</label><input></form><button>ارسل</button></div>${foot}</form>`); assert.ok(form.words > 150, `one form around the page ${form.words}`);
  const small = read(`<div><p>${long(30)}</p></div><form><p>املأ النموذج وسنتصل بك</p><select><option>اختر</option></select></form>`); assert.ok(!/النموذج|اختر/.test(small.text), 'a form that is a part of the page is dropped');
  const divs = read(`${menu}<div class="wrap"><div class="card"><div>د. ${long(12)}</div><span>25 دينار</span></div><div class="card"><div>د. ${long(12)}</div></div></div>${foot}`); assert.ok(divs.words > 100, `plain divs ${divs.words}`); assert.ok(divs.hasPrice); assert.equal(divs.blocks[0].type, 'p');
  const labels = read(`<div><p>${long(20)}</p><div><span>ليزر</span><span>بوتوكس</span><span>فيلر</span></div><h2><span>W</span><span>e</span>lcome</h2><div><span>12</span><span>سنة خبرة</span></div></div>`); assert.match(labels.text, /ليزر بوتوكس فيلر/); assert.match(labels.text, /Welcome/); assert.match(labels.text, /12 سنة خبرة/);
  const faq = read(`<main><p>${long(20)}</p><h3><button aria-expanded="false" aria-controls="a1">كم سعر الزراعة؟</button></h3><div id="a1" hidden><p>من 300 دينار</p></div><div hidden><p>نص لا يفتحه شيء</p></div></main>`); assert.ok(faq.questions.includes('كم سعر الزراعة؟')); assert.match(faq.text, /300 دينار/); assert.ok(!/لا يفتحه/.test(faq.text));
  const side = read(`<div id="wrap"><div class="post"><h1>x</h1><p>${long(40)}</p></div><div class="sidebar"><p>آخر المقالات</p></div><div class="main-menu"><a href="/a">قائمة</a></div><div class="cookie-notice">نستخدم ملفات تعريف الارتباط</div></div>`); assert.ok(!/المقالات|قائمة|تعريف الارتباط/.test(side.text)); assert.ok(side.words > 150);
  assert.equal(read('<div id="app"></div><script>render()</script>').words, 0, 'a page that only JavaScript fills stays empty');
});

test('terms: guidelines from competitors, keyword first, boilerplate and off-topic pages ignored', () => {
  const m = buildModel({ keyword: KW, pages: [...comps, off], extraQuestions: ['كم سعر صيانة المكيف', 'صيانة مكيفات خلدا'] });
  assert.equal(m.pages, 6);
  assert.ok(m.terms[0].primary && m.terms[0].term === KW);
  const keys = m.terms.map((t) => t.term).join(' | ');
  for (const w of ['غاز الفريون', 'الكهرباء', 'الفلاتر', 'الكمبروسر']) assert.ok(keys.includes(w), `term ${w}`);
  for (const w of ['القطايف', 'محفوظة', 'الخصوصية', 'النشرة']) assert.ok(!keys.includes(w), `not ${w}`);
  assert.ok(m.structure.words[0] > 50 && m.structure.words[1] > m.structure.words[0]);
  assert.ok(m.questions.some((q) => /سعر صيانة المكيف/.test(q.q) && q.search));
  assert.ok(m.factTopics.length >= 4 && m.factTopics.some((f) => f.numeric));
  assert.ok(m.headingTerms.length >= 3);
  assert.ok(m.signals.priceShare >= 0.8);
  const t = termTargets(m, 1000); assert.ok(t.every((x) => x.min >= 1 && x.max > x.min));
  assert.equal(mergeQuestions([{ q: 'كم سعر صيانة المكيف؟', src: 'competitor', page: 0 }, { q: 'كم سعر صيانة المكيفات', src: 'search' }]).length, 1);
});

test('score: a complete page beats a thin one; stuffing and missing terms cost points; competitors score with leave-one-out', () => {
  const m = buildModel({ keyword: KW, pages: comps });
  const good = scoreDraft(m, goodDraft());
  const thin = scoreDraft(m, readDraft({ title: KW, text: `# ${KW}\n\nنصلح المكيفات.\n\n## خدماتنا\n\nتنظيف وغاز.\n` }));
  assert.ok(good.score >= 75, `good score ${good.score}`); assert.ok(thin.score <= 40, `thin score ${thin.score}`);
  assert.ok(good.seo >= 70 && good.ai >= 70, `good seo ${good.seo} ai ${good.ai}`);
  const stuffed = scoreDraft(m, readDraft({ title: KW, text: `# ${KW}\n\n${Array(40).fill(KW).join('، ')}.\n\n${GOOD.split('\n').slice(2).join('\n')}` }));
  assert.equal(stuffed.terms.find((t) => t.primary).status, 'over');
  assert.ok(stuffed.seoParts.terms < good.seoParts.terms);
  // Adding a missing core term raises the score.
  const missing = good.terms.find((t) => t.status === 'missing' && t.tier === 'core');
  if (missing) { const more = scoreDraft(m, readDraft({ text: GOOD + `\n${missing.term} ${missing.term}.\n`, title: goodDraft().title, description: goodDraft().description })); assert.ok(more.seoParts.terms >= good.seoParts.terms); }
  assert.ok(thin.suggestions.length >= 4 && thin.suggestions[0].points >= thin.suggestions[1].points);
  const cs = competitorScores(m, comps, { keyword: KW });
  assert.equal(cs.n, 5); assert.ok(cs.avg > 40 && cs.avg <= 100); assert.ok(cs.rho >= -1 && cs.rho <= 1);
  assert.equal(spearman([1, 2, 3, 4], [10, 20, 30, 40]), 1); assert.equal(spearman([1, 2, 3, 4], [4, 3, 2, 1]), -1);
});

test('fan-out: rule sub-queries and passage coverage vs competitors', () => {
  const qs = templateQueries(KW);
  assert.equal(qs.length, 14); assert.ok(qs.some((q) => q.q === 'كم سعر صيانة مكيفات' && q.numeric));
  assert.ok(templateQueries('ac repair amman', { lang: 'en' }).some((q) => q.q === 'how much does ac repair cost'));
  const ps = passagesOf(goodDraft()); assert.ok(ps.length >= 6 && ps.every((p) => p.words <= 260));
  const cov = fanoutCoverage({ queries: [...qs, { q: 'كم مدة تعبئة غاز الفريون' }], page: goodDraft(), competitors: comps });
  const price = cov.items.find((i) => i.q === 'كم سعر صيانة مكيفات');
  assert.equal(price.status, 'covered'); assert.ok(price.competitors >= 3);
  assert.ok(cov.coverage > 40 && cov.coverage <= 100); assert.equal(cov.items.length, 15);
  const thin = fanoutCoverage({ queries: qs, page: readDraft({ text: `# ${KW}\n\nنصلح المكيفات بسرعة.\n` }), competitors: comps });
  assert.ok(thin.coverage < cov.coverage); assert.ok(thin.gaps.length >= 1);
});

test('geo lab: parsing, attribution, counterbalanced runs and the paired comparison', async () => {
  const s = parseAnswer('التنظيف من 15 دينار [1][3]. التعبئة من 25 دينار [2، 3]. ننصح بالصيانة كل 6 أشهر.\n[4]', 4);
  assert.deepEqual(s.map((x) => x.cites), [[0, 2], [1, 2], [3]]);
  const a = attribution(s, 4);
  assert.ok(Math.abs(a.pawcShare.reduce((x, y) => x + y, 0) - 1) < 1e-9); assert.equal(a.first, 0); assert.ok(a.cited[2] && !a.cited[1] === false);
  assert.ok(contextFor(KW, comps[0], { maxWords: 60 }).split(/\s+/).length <= 70);
  const { user } = buildPrompt(KW, [{ title: 'A', url: 'https://a.jo/x', text: 'نص' }]); assert.ok(user.includes('[1] A (a.jo)'));
  // A fake answer engine: cites the sources that share the most query words, with a small bias for the first positions.
  const q = 'كم سعر صيانة المكيف وتعبئة غاز الفريون في عمان';
  const qs = new Set(T.stems(q));
  const fake = ({ user, trial }) => {
    const blocks = user.split(/\n\n(?=\[\d+\])/).slice(1).map((b, i) => ({ i, st: new Set(T.stems(b)) }));
    const r = rng(1000 + trial);
    const ranked = blocks.map((b) => ({ i: b.i, s: [...qs].filter((t) => b.st.has(t)).length + (b.i === 0 ? 0.8 : b.i === 1 ? 0.4 : 0) + r() * 0.5 })).sort((x, y) => y.s - x.s);
    return `${ranked.slice(0, 2).map((x) => `جملة عن الأسعار والتعبئة في عمان [${x.i + 1}].`).join(' ')} جملة ثالثة عن الضمان [${ranked[2].i + 1}].`;
  };
  const weak = readDraft({ title: 'خدمات', text: '# خدماتنا\n\nنقدم خدمات منزلية متنوعة بجودة عالية في كل الأوقات ونهتم برضا الزبائن دائما.\n' });
  const R = await runLab({ query: q, competitors: comps.slice(0, 4).map((p) => ({ title: p.title, url: p.url, page: p })), variants: [{ id: 'A', label: 'Current', title: 'خدمات', url: 'https://me.jo/a', page: weak }, { id: 'B', label: 'Edited', title: 'صيانة', url: 'https://me.jo/b', page: goodDraft() }], trials: 10, generate: fake });
  assert.equal(R.sources, 5); assert.equal(R.variants[0].runs, 10);
  assert.deepEqual(R.variants[1].byPosition.map((x) => x.position), [1, 2, 3, 4, 5]); // every position visited
  assert.ok(R.variants[1].pawc.mean > R.variants[0].pawc.mean);
  assert.equal(R.diff.verdict, 'B is better'); assert.ok(R.diff.p < 0.05 && R.diff.lo > 0);
  const e = estimateLab({ sources: 6, variants: 2, trials: 8 }); assert.equal(e.calls, 16); assert.ok(e.inputTokens > 16 * 3000);
});

test('statistics: Wilson and bootstrap intervals cover the truth about 95% of the time; exact sign test', () => {
  const r = rng(42); let cw = 0; let cb = 0; const E = 400;
  for (let e = 0; e < E; e++) {
    const xs = Array.from({ length: 40 }, () => (r() < 0.3 ? 1 : 0)); const k = xs.reduce((a, b) => a + b, 0);
    const w = wilson(k, 40); if (w.lo <= 0.3 && 0.3 <= w.hi) cw++;
    const ys = Array.from({ length: 30 }, () => -Math.log(1 - r()) * 0.2); // exponential, mean 0.2
    const b = bootstrap(ys, { B: 400, seed: e }); if (b.lo <= 0.2 && 0.2 <= b.hi) cb++;
  }
  assert.ok(cw / E > 0.91 && cw / E < 0.99, `wilson coverage ${cw / E}`);
  assert.ok(cb / E > 0.86 && cb / E < 0.99, `bootstrap coverage ${cb / E}`);
  assert.ok(Math.abs(signTestP(8, 0) - 0.0078125) < 1e-9); assert.equal(signTestP(0, 0), 1); assert.ok(signTestP(5, 5) > 0.99);
});

test('questions: Arabic ones need no question mark, and a word that only starts like one is none', () => {
  for (const q of ['كيف أختار طبيب الأسنان', 'كم سعر الزراعة', 'ما هي مدة العلاج', 'هل العلاج مؤلم؟', 'How long does it take', 'السعر؟']) assert.ok(isQuestion(q), q);
  for (const q of ['مائدة صحية', 'كمادات باردة', 'هلا عمان', 'Canine teeth', 'خدماتنا']) assert.ok(!isQuestion(q), q);
});

test('Content Score: the table of weights and the parts add up to the score that is shown', () => {
  const m = buildModel({ keyword: KW, pages: comps }); const r = scoreDraft(m, goodDraft()); const c = combine(r.shares); assert.deepEqual([Math.round(c.score), Math.round(c.seo), Math.round(c.ai)], [r.score, r.seo, r.ai]);
  assert.equal(Object.values(CONTENT_WEIGHTS.seo).reduce((a, x) => a + x, 0), 100); assert.equal(Object.values(CONTENT_WEIGHTS.ai).reduce((a, x) => a + x, 0), 100); assert.ok(Object.values(r.shares).every((x) => x >= 0 && x <= 1.0001));
});

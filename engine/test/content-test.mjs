// Tests for the content model, Content Score, query fan-out and GEO Lab (engine 2.1). Run: node --test test/content-test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOMParser } from 'linkedom';
import * as T from '../src/text.js';
import { readPage, readDraft, toDraftText, pageToDraft, isQuestion } from '../src/page.js';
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
  const box = read(`${menu}<div class="content">${[1, 2, 3].map((i) => `<div class="widget gsc-heading"><h2>قسم ${i}</h2><ul><li>${i}: ${long(6)}</li></ul></div>`).join('')}</div>${foot}`); assert.ok(box.words > 100, `boxes named widget ${box.words}`);
  const form = read(`<form id="aspnetForm" action="./"><input type="hidden" value="1">${menu}<div><h1>عن العيادة</h1><p>${long(30)}</p><form><label>الاسم</label><input></form><button>ارسل</button></div>${foot}</form>`); assert.ok(form.words > 150, `one form around the page ${form.words}`);
  const small = read(`<div><p>${long(30)}</p></div><form><p>املأ النموذج وسنتصل بك</p><select><option>اختر</option></select></form>`); assert.ok(!/النموذج|اختر/.test(small.text), 'a form that is a part of the page is dropped');
  const divs = read(`${menu}<div class="wrap"><div class="card"><div>د. ${long(12)}</div><span>25 دينار</span></div><div class="card"><div>د. ${long(12, 'تقويم الاسنان للاطفال بدون الم')}</div></div></div>${foot}`); assert.ok(divs.words > 100, `plain divs ${divs.words}`); assert.ok(divs.hasPrice); assert.equal(divs.blocks[0].type, 'p');
  const labels = read(`<div><p>${long(20)}</p><div><span>ليزر</span><span>بوتوكس</span><span>فيلر</span></div><h2><span>W</span><span>e</span>lcome</h2><div><span>12</span><span>سنة خبرة</span></div></div>`); assert.match(labels.text, /ليزر بوتوكس فيلر/); assert.match(labels.text, /Welcome/); assert.match(labels.text, /12 سنة خبرة/);
  const faq = read(`<main><p>${long(20)}</p><h3><button aria-expanded="false" aria-controls="a1">كم سعر الزراعة؟</button></h3><div id="a1" hidden><p>من 300 دينار</p></div><div hidden><p>نص لا يفتحه شيء</p></div></main>`); assert.ok(faq.questions.includes('كم سعر الزراعة؟')); assert.match(faq.text, /300 دينار/); assert.ok(!/لا يفتحه/.test(faq.text));
  const side = read(`<div id="wrap"><div class="post"><h1>x</h1><p>${long(40)}</p></div><div class="sidebar"><p>آخر المقالات</p></div><div class="main-menu"><a href="/a">قائمة</a></div><div class="cookie-notice">نستخدم ملفات تعريف الارتباط</div></div>`); assert.ok(!/المقالات|قائمة|تعريف الارتباط/.test(side.text)); assert.ok(side.words > 150);
  assert.equal(read('<div id="app"></div><script>render()</script>').words, 0, 'a page that only JavaScript fills stays empty');
});

// The second reading of the same 144 pages, 25 Dec 2026: 21 ways in which the first repair was wrong or not finished. Every line here is one of them, written new.
const D = (body) => new DOMParser().parseFromString(`<!doctype html><html lang="ar"><head><title>t</title></head><body>${body}</body></html>`, 'text/html'); const R = (body) => readPage(D(body), 'https://x.example/');
const W = (n, w) => Array.from({ length: n }, (_, i) => w + 'abcdefg'[i % 7]).join(' '); const count = (r, w) => (r.text.match(new RegExp(w, 'g')) || []).length; const show = (r) => r.blocks.map((b) => `${b.type}${b.level || ''}:${b.text}`).join(' | ');

test('page: the whole text of a page and nothing beside it', () => {
  const faq = R(`<div><article><h1>Price</h1><p>${W(300, 'post')}</p></article><section><h2>FAQ</h2><h3>How much is it?</h3><p>${W(200, 'answer')}</p></section></div>`); assert.equal(count(faq, 'answer'), 200); assert.equal(count(faq, 'post'), 300); assert.equal(faq.questions.length, 1);
  const two = R(`<div><h1>Services</h1><p>${W(30, 'intro')}</p><article><h2>A</h2><p>${W(110, 'first')}</p></article><article><h2>B</h2><p>${W(95, 'second')}</p></article></div>`); assert.deepEqual(['intro', 'first', 'second'].map((w) => count(two, w)), [30, 110, 95]);
  const beside = R(`<div class="content"><h1>Clinic</h1><p>${W(150, 'content')}</p></div><aside><article><p>${W(100, 'aside')}</p></article></aside>`); assert.deepEqual([count(beside, 'content'), count(beside, 'aside')], [150, 0]);
  const opening = R(`<div class="page"><div class="hero"><h1>Clinic</h1><p>${W(40, 'intro')} from 25 JOD</p></div><div class="body"><p>${W(200, 'body')}</p></div></div>`); assert.equal(count(opening, 'intro'), 40); assert.ok(opening.hasPrice);
  assert.equal(R(`<div class="post hentry"><h3 class="post-title">كيف تختار مكيف</h3><div class="post-body"><p>${W(200, 'body')}</p></div></div>`).headings.length, 1);
  assert.equal(count(R(`<header><nav><ul>${Array.from({ length: 200 }, (_, i) => `<li><a href="/${i}">menu entry number${i}</a></li>`).join(' ')}</ul></nav></header><form action="./"><h1>Clinic</h1><p>${W(300, 'text')}</p></form>`), 'text'), 300, 'a big menu outside the form around the page');
  assert.match(show(R(`<main><h1>x</h1><p>${W(60, 'text')}</p><section><header><h2>اسعار الزراعة</h2><p>تبدأ من 300 دينار</p></header><p>يشمل السعر الفحص</p></section></main>`)), /h2:اسعار الزراعة \| p:تبدأ من 300 دينار \| p:يشمل السعر الفحص/);
  assert.match(show(R(`<header><h1>عيادة<br>الابتسامة</h1><p>زراعة الاسنان من 300 دينار</p></header><main><h2>خدماتنا</h2><p>${W(20, 'text')}</p></main>`)), /^h1:عيادة الابتسامة \| p:زراعة/);
  const next = R(`<div id="__next"><template id="B:0"></template></div><div hidden id="S:0"><main><h1>Clinic</h1><p>${W(300, 'text')}</p></main></div>`); assert.equal(count(next, 'text'), 300, 'a part that a small script moves into the page');
  const long = R(`<div class="post-body">${Array.from({ length: 12 }, (_, i) => W(60, `part${i}x`)).join('<br><br>')}</div>`); assert.deepEqual([long.words, long.paragraphs], [720, 12]);
  assert.equal(R(`<div>${W(900, 'oneblock')}</div>`).words, 900, 'nothing is cut off after 2,000 characters');
  const t = performance.now(); const deep = R(`${'<div>'.repeat(300)}${`<p>${W(30, 'deep')}</p>`.repeat(3)}${'</div>'.repeat(300)}`); assert.ok(deep.words >= 30 && performance.now() - t < 1500);
});

test('page: a name of a class decides only together with what the part is', () => {
  const main = (b) => R(`<main><h1>x</h1><p>${W(120, 'text')}</p>${b}</main>`); const around = (part) => { const page = `<div class="wrap"><h1>Clinic</h1><p>${W(200, 'text')}</p></div>`; return R(/footer/.test(part) ? page + part : part + page); };
  const menu = main(Array.from({ length: 8 }, (_, i) => `<div class="menu-item"><img src="/${i}.jpg" alt="a"><h3>منسف ${i}</h3><p>لحم بلدي ولبن جميد</p><span>${i + 3} دينار</span></div>`).join('')); assert.deepEqual([menu.headings.length, menu.images, menu.hasPrice], [8, 8, true], 'the dishes of a restaurant');
  for (const id of ['social-media-management', 'ads-on-google', 'navigation-and-structure']) assert.equal(main(`<h2 id="${id}">Heading</h2><p>x y</p>`).headings.length, 1, id);
  assert.equal(count(main(`<div class="tab-content" id="nav-tabContent"><div class="tab-pane active" id="nav-home"><p>${W(70, 'tab')}</p></div></div>`), 'tab'), 70); assert.ok(main('<div class="card"><h3>تنظيف</h3><div class="card-footer">السعر 25 دينار</div></div>').hasPrice);
  assert.equal(count(R(`<div class="content-area no-sidebar"><h1>x</h1><p>${W(100, 'text')}</p></div>`), 'text'), 100); assert.equal(main([1, 2, 3, 4].map((i) => `<div class="col"><div class="footer">${W(20, `row${i}x`)}</div></div>`).join('')).words, 201);
  const links = Array.from({ length: 30 }, (_, i) => `<a href="/${i}">foreign entry ${i}</a>`).join(' '); const say = (n) => `<p>${W(n, 'foreign')}</p>`;
  for (const part of [`<div class="main-menu-container">${links}</div>`, `<div class="footer">${say(130)}</div>`, `<div id="sidebar">${say(80)}</div>`, `<div class="gdpr gdpr-banner">${say(70)}</div>`, `<div id="onetrust-consent-sdk">${say(70)}</div>`, `<div class="cc-window cc-banner">${say(70)}</div>`]) { const r = around(part); assert.deepEqual([count(r, 'foreign'), count(r, 'text')], [0, 200], part.slice(0, 50)); }
  const foot = R(`<div class="a"><h1>x</h1><p>${W(120, 'text')}</p><div class="b"><ul><li><a href="/p">Phone book</a></li><li><a href="/j">Jobs</a></li></ul><p>© 2026 Clinic. All rights reserved.</p></div><div class="c"><p>Developed by <a href="https://a.example/">Someone</a></p></div></div>`); assert.equal(foot.words, 121, show(foot));
  assert.match(main('<p>Copyright registration in Jordan takes two weeks.</p><p>Developed by Allergan and used for thirty years, Botox is a brand name that people know well.</p>').text, /two weeks[\s\S]*thirty years/, 'a page may write about copyright');
});

test('page: what a visitor does not see is not read, what opens with a click is', () => {
  const main = (b) => R(`<main><h1>x</h1><p>${W(120, 'text')}</p>${b}</main>`); const none = 'style="display:none"';
  for (const b of ['<video><source src="a.mp4">Your browser does not support the video tag.</video>', '<title>a title in the page</title>', `<span class="updated" ${none}>2018-08-06T13:06:13+03:00</span>`]) assert.equal(main(b).words, 121, b);
  assert.equal(count(main(`<div ${none}><p>${'نص عربي طويل عن علاج الاسنان في العيادة '.repeat(12)}</p></div>`), 'عربي'), 0, 'the copy of the page in the other language'); assert.equal(count(main(`<div class="answer" ${none}><p>${W(30, 'closed')}</p></div>`), 'closed'), 30, 'a closed answer stays');
  assert.equal(count(main(`<div class="for-phones"><p>${W(30, 'same')}</p></div><div class="for-computers"><p>${W(30, 'same')}</p></div>`), 'same'), 30, 'the copy for phones counts once');
  assert.match(show(main('<h3><button aria-expanded="false" aria-controls="a1">كم سعر الزراعة؟</button></h3><div id="a1" aria-hidden="true"><p>من 300 دينار</p></div>')), /h3:كم سعر الزراعة؟ \| p:من 300 دينار/); assert.match(show(main('<button class="accordion">كم السعر؟</button><div class="panel"><p>من 300 دينار</p></div>')), /p:كم السعر؟ \| p:من 300 دينار/);
  for (const img of ['<img src="/a.jpg" alt="a">', '<img class="skip-lazy" src="/a.jpg" alt="a">', '<button><img src="/a.jpg" alt="a"></button>', '<a class="image-popup" href="/a.jpg"><img src="/a.jpg" alt="a"></a>']) assert.equal(main(img).images, 1, img);
  const empty = ['', ' \n ', '<!-- nothing -->'].map((h) => readPage(new DOMParser().parseFromString(h, 'text/html'), 'https://x.example/').words); assert.deepEqual(empty, [0, 0, 0]);
});

test('page: words are neither torn apart nor joined', () => {
  for (const [html, text] of [
    ['<h2><span>Consulta</span><span>nt Dermatologist</span></h2>', 'Consultant Dermatologist'], ['<h2><span>الاستشار</span><span>ات الطبية</span></h2>', 'الاستشارات الطبية'], ['<p>info@smile<wbr>clinic.example</p>', 'info@smileclinic.example'], ['<p>العناية و<a href="/a">المتابعة</a></p>', 'العناية والمتابعة'], ['<p>our <a href="/a">implant</a>s</p>', 'our implants'],
    ['<h2>Best dentist in Amman<span>How to choose</span></h2>', 'Best dentist in Amman How to choose'], ['<div><strong>قبل الجلسة</strong>يستهدف الليزر</div>', 'قبل الجلسة يستهدف الليزر'], ['<ul><li>التأمين الصحي<a href="/x">شركات التأمين</a></li></ul>', 'التأمين الصحي شركات التأمين'], ['<ul><li>صورة شخصية<b>5</b></li></ul>', 'صورة شخصية 5'], ['<p><b>Welcome!</b><span>أهلاً وسهلاً</span></p>', 'Welcome! أهلاً وسهلاً'], ['<p><b>العشاء خفيف</b>قد يفيد</p>', 'العشاء خفيف قد يفيد'],
  ]) { const r = R(`<main><h1>x</h1><p>${W(100, 'text')}</p>${html}</main>`); assert.equal(r.blocks.at(-1).text, text, html); }
});

// The third reading, 25 Dec 2026: what the second repair took away or let in. A name decides only together with what the box holds and where it stands.
test('page: carousels, galleries, tabs and cards stay whatever they are called; the foot of the page goes whatever it is called', () => {
  const main = (b) => R(`<main><h1>x</h1><p>${W(120, 'text')}</p>${b}</main>`); const pics = Array.from({ length: 8 }, (_, i) => `<img src="/${i}.jpg" alt="p${i}">`).join('');
  for (const c of ['elementor-widget-n-carousel elementor-pagination-type-bullets', 'foogallery foogallery-lightbox-foobox', 'gallery lightbox', 'owl-carousel owl-theme owl-nav-show', 'swiper-container swiper-pagination-outside', 'rc-carousel nav-control-layout2', 'popup-gallery']) assert.equal(main(`<div class="${c}">${pics}</div>`).images, 8, c); assert.equal(main('<div class="video elementor-open-lightbox"><img src="/a.jpg" alt=""></div>').images, 1);
  const linked = (n, w, words) => Array.from({ length: n }, (_, i) => `<a href="/${i}">${W(words, w)}</a>`).join(' '); assert.equal(count(main(`<div class="owl-carousel navigation-1">${linked(6, 'service', 20)}</div>`), 'service'), 120, 'cards that are links as a whole'); assert.equal(count(main(`<div class="tabs tabs-vertical tabs-navigation">${linked(12, 'entry', 4)}</div>`), 'entry'), 48);
  assert.equal(count(main(Array.from({ length: 5 }, (_, i) => `<ul class="pointer-nav"><li><a href="/m${i}">${W(6, 'street')}</a></li></ul>`).join('')), 'street'), 30); assert.equal(count(main(`<button class="card"><b>Whitening</b> ${W(4, 'label')} from $90</button>`), 'label'), 4, 'a card that is a button'); assert.equal(count(main(`<section id="social-media">${W(80, 'agency')}</section>`), 'agency'), 80);
  for (const layout of ['sidebar-none', 'sidebar-right', 'right-sidebar', 'no-sidebar']) assert.equal(count(R(`<nav>${linked(60, 'menu', 3)}</nav><div id="main" class="${layout}"><h2>Clinic</h2><p>${W(200, 'text')}</p></div><footer>${W(80, 'foot')}</footer>`), 'text'), 200, layout);
  for (const c of ['product type-product product_cat-cookies', 'informed-consent']) assert.equal(count(main(`<div class="${c}"><h2>Cookies</h2><p>${W(140, 'dates')}</p></div>`), 'dates'), 140, c); assert.equal(count(main(`<div class="cookies"><p>We use cookies. ${W(20, 'note')}</p></div>`), 'note'), 0);
  const page = `<h1>x</h1><p>${W(200, 'text')}</p>`; const foot = `<h3>Contact</h3><p>${W(60, 'foot')}</p><a href="/c">Contact</a>`; for (const b of [`<main>${page}<footer>${foot}</footer></main>`, `<main>${page}</main><section><footer>${foot}</footer></section>`, `<div>${page}</div><div class="footer-width-fixer">${foot}</div>`, `<div>${page}</div><div class="acme-footer">${foot}</div><div class="copyright">© 2026 Clinic</div>`, `<div>${page}</div><div class="btSiteFooter">${foot}</div>`]) assert.deepEqual([count(R(b), 'text'), count(R(b), 'foot')], [200, 0], b.slice(-150));
  const row = (n) => `<ul>${Array.from({ length: n }, (_, i) => `<li><a href="/${i}">${i ? `Entry ${i}` : 'Contact us'}</a></li>`).join('')}</ul>`; assert.ok(!/Entry/.test(R(`<div>${page}</div><div class="linkgroup">${row(12)}</div>`).text), 'a row of links at the end'); assert.ok(/Entry/.test(R(`<div>${page}<div class="linkgroup">${row(5)}</div></div>`).text), 'five links may be a list of services');
  assert.equal(count(R(`<div class="sidemenu-wrapper">${W(40, 'panel')}</div><div>${page}</div>`), 'panel'), 0); assert.equal(count(R(`<div class="top-bar">${W(9, 'bar')}</div><div>${page}</div>`), 'bar'), 0); assert.equal(count(R(`<div class="row"><div class="col"><div class="page-sidebar">${W(60, 'side')}</div></div><div class="col">${page}</div></div>`), 'side'), 0, 'a sidebar stands beside something bigger');
  assert.equal(count(R(`<div class="logo"><h1>Clinic</h1></div><div id="main-menu">${linked(9, 'menu', 2)}</div><div><h2>x</h2><p>${W(200, 'text')}</p></div>`), 'menu'), 0, 'a name in the header may be a heading');
});

test('page: a line with © or "by", closed parts in the other language, an opening above the main part, words with small numbers', () => {
  const main = (b) => R(`<main><h1>x</h1><p>${W(120, 'text')}</p>${b}</main>`);
  assert.match(main('<ul><li>تبييض الأسنان</li><li>تصميم الابتسامة بواسطة الكمبيوتر</li><li>زراعة الأسنان</li></ul>').text, /تبييض[\s\S]*الكمبيوتر[\s\S]*زراعة/); assert.equal(main(Array.from({ length: 6 }, (_, i) => `<div><img src="/${i}.jpg" alt=""><span>© Clinic</span></div>`).join('')).images, 6);
  assert.equal(main('<ul><li><a href="https://a.example/1">Study</a></li><li><a href="https://b.example/2">© 2024 Study Group</a></li></ul>').links.sources, 2); assert.match(main('<div><h5>Designed by dentists</h5><p>Every smile is planned on the screen first.</p></div>').text, /Designed by dentists[\s\S]*on the screen/);
  const ar = 'نص عربي طويل عن علاج الاسنان في العيادة '; const page = `<h1>عيادة</h1>${Array.from({ length: 12 }, (_, i) => `<p>${i} ${ar.repeat(3)}</p>`).join('')}`; const tab = R(`<main>${page}<div class="tab" style="display:none"><table><tr><td>GentleMax Pro Plus</td><td>90 JOD</td></tr></table></div></main>`); assert.ok(/GentleMax/.test(tab.text) && tab.hasPrice, 'a closed tab with English names');
  assert.ok(R(`<div style="visibility:hidden">${page}</div><div class="note">We use cookies on this website to make it better for everybody.</div>`).words > 200, 'a page that shows itself when it has loaded');
  const both = R(`<main>${Array.from({ length: 6 }, (_, i) => `<div><p class="en">${i} The clinic treats acne, scars and other conditions of the skin.</p><p class="ar" style="display:none">${i} ${ar.repeat(2)}</p></div>`).join('')}<p>${W(60, 'text')}</p></main>`); assert.ok(!/عربي/.test(both.text), 'the page a second time in the other language, line by line');
  const open = R(`<div class="hero"><h1>Dental implants</h1><p>${W(40, 'opening')} from 300 JOD</p></div><main><p>${W(200, 'text')}</p></main>`); assert.equal(count(open, 'opening'), 40); assert.ok(open.hasPrice);
  for (const [html, text] of [['<p>HbA<sub>1c</sub> and TiO<sub>2</sub></p>', 'HbA1c and TiO2'], ['<h3><span>خدمات</span><span>العيادة</span></h3>', 'خدمات العيادة'], ['<div><span>S</span><span>Sarah wrote</span></div>', 'S Sarah wrote'], ['<div><span>4</span><h4>Dr. Omar</h4></div>', '4 / Dr. Omar']]) assert.equal(main(html).blocks.slice(2).map((b) => b.text).join(' / '), text, html);
  assert.equal(main('<p>All our services are listed here.</p><h2><span>our</span><span>services</span></h2>').blocks.at(-1).text, 'our services', 'the page itself knows both words'); assert.equal(main('<p>a consultant said</p><h2><span>Consulta</span><span>nt</span></h2>').blocks.at(-1).text, 'Consultant');
  assert.equal(R(`<main><h1>Dental implants</h1><h2>Dental implants</h2><p>${W(90, 'text')}</p></main>`).headings.length, 1); assert.equal(R(`<main><h1>x</h1><p>A &amp; B&#8217;s &#x62F;&#x644;&#x64A;&#x644;</p></main>`).blocks.at(-1).text, 'A & B’s دليل');
  const table = pageToDraft(D('<main><h1>x</h1><table><tr><td><p>الخدمة</p></td><td><p>السعر</p></td></tr><tr><td><p>تنظيف</p></td><td><p>15 دينار</p></td></tr></table></main>')); assert.match(table, /\| الخدمة \| السعر \|\n\| تنظيف \| 15 دينار \|/);
});

// The third list of the tester, 25 Dec 2026, on small websites above all.
test('page: the foot of a small website, the article before and after, a tool bar, and a page that stands there twice', () => {
  const page = `<h1>x</h1><p>${W(60, 'text')}</p>`; const foot = (n, inner = '<div class="copyright">© 2026 Clinic</div>') => `<div class="footer"><p>${W(n, 'foot')}</p>${inner}</div>`;
  for (const [b, name] of [[foot(10), 'ten words and the line with © in a box of its own'], [foot(24, ''), 'no ©'], [foot(70), 'longer than the page'], [`<div class="theme-footer"><p>${W(70, 'foot')}</p></div>`, 'a name of the theme'], [`<section><footer><p>${W(9, 'foot')}</p><div class="copyright">© 2026 Clinic</div></footer></section>`, 'a tag in a section']]) assert.deepEqual([count(R(`<div>${page}</div>${b}`), 'text'), count(R(`<div>${page}</div>${b}`), 'foot')], [60, 0], name);
  for (const c of ['card-footer', 'has-footer', 'blockquote-footer']) assert.equal(count(R(`<div class="intro"><p>${W(20, 'intro')}</p></div><div class="${c}">${`<p>${W(60, 'text')}</p>`}</div>`), 'text'), 60, `${c}: the foot of a card, or a layout that has a foot`); assert.match(R(`<main>${page}<div class="card"><p>Offer</p><div class="card-footer">Whitening 90 JOD</div></div></main>`).text, /Whitening 90 JOD/);
  const near = (c) => `<main>${page}</main><div class="${c}"><a href="/a">${W(8, 'other')}</a><a href="/b"><h2>${W(8, 'next')}</h2></a></div>`; for (const c of ['post-navigation', 'nav-links', 'post-nav', 'item-pagination item-pagination--prev-next', 'nav-below', 'prev-next']) assert.equal(count(R(`<div>${near(c)}</div>`), 'other') + count(R(`<div>${near(c)}</div>`), 'next'), 0, c);
  assert.equal(count(R(`<div>${page}<div class="elementor-widget elementor-pagination-type-bullets"><a href="/a">${W(8, 'card')}</a><a href="/b">${W(8, 'card')}</a></div></div>`), 'card'), 16, 'cards of a carousel');
  const cards = (last) => `<div class="services">${Array.from({ length: 9 }, (_, i) => `<a href="/${i}"><h4>${i === 8 ? last : `Service ${i}`}</h4></a>`).join('')}</div>`; for (const last of ['Contact Lenses', 'تواصل معنا']) assert.equal(R(`<div>${page}${cards(last)}</div>`).headings.length, 9, last);
  const bar = `<div class="toolbar"><a href="/en">English</a><form><p>${W(30, 'login')}</p></form><p>${W(9, 'bar')}</p></div>`; assert.deepEqual([count(R(`${bar}<div>${page}</div>`), 'bar'), count(R(`${bar}<div>${page}</div>`), 'text')], [0, 60]);
  const hero = `<h1>Clinic</h1><p>${W(12, 'hero')}</p><h3>Implants</h3><p>${W(9, 'one')}</p>`; const twice = R(`<div><div class="for-computers">${hero}</div><div class="for-phones">${hero}</div><p>${W(60, 'text')}</p></div>`); assert.deepEqual([count(twice, 'hero'), count(twice, 'one'), twice.blocks.filter((b) => b.type === 'h').length], [12, 9, 2], 'made twice for computers and phones');
  const plans = R(`<main>${page}<h3>Plan A</h3><ul><li>Check-up</li><li>Cleaning</li></ul><h3>Plan B</h3><ul><li>Check-up</li><li>Cleaning</li></ul></main>`); assert.equal(plans.blocks.filter((b) => b.text === 'Cleaning').length, 2, 'two offers with the same line');
  assert.match(R(`<main>${page}<button><b>Zirconium Crown</b> from $220</button></main>`).text, /Zirconium Crown from \$220/); assert.match(R(`<main>${page}<ul><li><span>Reviews (number and average)</span><span>20</span></li></ul></main>`).text, /average\) 20/);
  assert.equal(R(`<main>${page}</main><div class="modal fade" id="locationModal"><h4>Choose your location</h4><a href="#"><img src="/jo.png" alt="">Jordan</a><a href="#"><img src="/ae.png" alt="">Dubai</a></div>`).headings.length, 0, 'a small window that opens by itself');
});

test('page: labels are no paragraphs, a quote is one quote, Arabic digits are numbers, a chat link is no source', () => {
  const card = (i) => `<div class="card"><div>د. أحمد ${i}</div><div>طب أسنان</div><div>25 دينار</div><div><a href="/b${i}">احجز الآن</a></div></div>`; const p = R(`<main><h1>x</h1><p>${W(60, 'text')}</p>${Array.from({ length: 12 }, (_, i) => card(i)).join('')}</main>`); assert.equal(p.paragraphs, 1, 'twelve cards with four labels each'); assert.ok(p.firstParagraph.startsWith('text'));
  const q = R(`<main><h1>x</h1><p>${W(60, 'text')}</p><blockquote class="wp-block-quote"><p>ننصح بفحص الأسنان كل ستة أشهر</p><cite>د. أحمد</cite></blockquote></main>`); assert.equal(q.quotes, 1); assert.equal(q.blocks.at(-1).text, 'ننصح بفحص الأسنان كل ستة أشهر د. أحمد');
  for (const t of ['السعر 25 دينار', 'السعر ٢٥ دينار', 'السعر 25.00 د.ا', 'السعر 25\u200F دينار']) { const r = readDraft({ text: `# x\n\n${t}` }); assert.deepEqual([r.hasPrice, r.numbers], [true, 1], JSON.stringify(t)); } assert.ok(isQuestion('تكلفة الزراعة في عمان؟\u200F'));
  assert.equal(readDraft({ text: '# x\n\nاحجز عبر [واتساب](https://wa.me/1) أو [فيسبوك](https://facebook.com/x) أو [الموقع](https://www.google.com/maps/place/x).' }).sources, 0); assert.equal(readDraft({ text: '# x\n\n![صورة](https://cdn.example/a.jpg) [المنظمة](https://www.who.example/x)' }).sources, 1);
  assert.equal(R(`<main><h1>x</h1><p>${W(60, 'text')} <a href="https://cdn.x.example/a.pdf">ملفنا</a> <a href="https://b.example/a.jpg">صورة</a> <a href="https://c.example/"><img src="/i.png" alt=""></a> <a href="https://d.example/study">study</a></p></main>`).links.sources, 1);
});

test('page: a page that is imported keeps its pictures, links and tables', () => {
  const doc = D(`<main><h1>اسعار</h1><p>${W(60, 'text')}</p><img src="/a.jpg" alt="فني [1]"><p>المرجع: <a href="https://www.who.example/x (1)">المنظمة</a> و<a href="https://moh.example/y">الوزارة</a>، <a href="/book">احجز</a></p><a href="https://card.example/z"><div><h3>بطاقة</h3></div></a><table><tr><th>الخدمة</th><th>السعر</th></tr><tr><td>تنظيف</td><td>15 دينار</td></tr></table></main>`); const p = readPage(doc, 'https://x.example/a/'); const t = pageToDraft(doc, 'https://x.example/a/'); const d = readDraft({ text: t, url: 'https://x.example/a/' });
  assert.deepEqual([d.images, d.imagesWithAlt, d.tables, d.words, d.headings.length, d.links.external, d.links.internal, d.sources], [p.images, 1, p.tables, p.words, p.headings.length, p.links.external, p.links.internal, p.sources], t);
  assert.match(t, /!\[فني \(1\)\]\(https:\/\/x\.example\/a\.jpg\)/); assert.match(t, /و\[الوزارة\]\(https:\/\/moh\.example\/y\)/); assert.match(t, /### \[بطاقة\]\(https:\/\/card\.example\/z\)/); assert.match(t, /\| الخدمة \| السعر \|\n\|---\|---\|\n\| تنظيف \| 15 دينار \|/);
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

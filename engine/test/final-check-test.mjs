// What two checkers of the last five short reports showed on 25 Dec 2026: findings that were true but told in a way an owner would misread, advice that
// did not fit the page, and numbers without their total. Made-up websites, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser } from 'linkedom';
import { mapPins } from '../src/facts.js';
import { finalize } from '../src/scoring.js';
import { summarize } from '../src/engine.js';
import { O, page, ld, auditOf, of, level } from './made-up-site.mjs';

const doc = (h) => new DOMParser().parseFromString(`<!doctype html><html><head></head><body>${h}</body></html>`, 'text/html');
const LETTERS = 'abcdefghijklmnopqrstuvwxyz'; const AR = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي';
const en = (n, seed = '') => Array.from({ length: n }, (_, i) => `${seed}${LETTERS[i % 26]}${LETTERS[Math.floor(i / 26) % 26]}word`).join(' ');
const ar = (n, seed = '') => Array.from({ length: n }, (_, i) => `${seed}كلمة${AR[i % 28]}${AR[Math.floor(i / 28) % 28]}`).join(' ');
const tag = (u) => `<link rel="canonical" href="${u}">`; const URLS = ['/', '/a/', '/b/', '/c/']; const TITLES = ['عيادة النور في عمّان', 'زراعة الأسنان', 'تقويم الأسنان', 'تبييض الأسنان'];
/** Four Arabic pages, each with a text of its own; f says what is different on a page. */
const four = (f = () => ({})) => Object.fromEntries(URLS.map((u, i) => { const o = f(u, i) || {}; return [u, page({ title: TITLES[i], ...o, body: `<p>${ar(80, AR[i])}</p>${o.body || ''}` })]; }));

test('two canonical tags that contradict each other: both addresses are named, and the page is not told as a copy of the home page', async () => {
  const demo = 'https://theme.example/demo/'; const R = await auditOf(four(() => ({ head: tag(O + '/') + tag(demo) }))); const x = of(R, 'canonical_missing');
  assert.deepEqual([x.variant, x.sev, x.count, x.of], ['astray', 'medium', 4, 4]); assert.match(x.fixEn, /delete one tag \(https:\/\/theme\.example\/demo\/\), and let the other one name the address of the page itself/, 'the one of the other website is named'); assert.deepEqual(x.examples.slice(0, 3), [O + '/a/', O + '/b/', O + '/c/'], 'the home page comes last: there the other tag is already right'); assert.match(x.en, /clinic\.example\/ · https:\/\/theme\.example\/demo\//); assert.equal(of(R, 'canonical_other'), undefined);
  const right = await auditOf(four((u) => ({ head: tag(O + u) + tag(demo) }))); assert.deepEqual([of(right, 'canonical_missing').variant, of(right, 'canonical_missing').sev], ['two', 'low'], 'one of the two is right'); assert.match(of(right, 'canonical_missing').fixEn, /Delete the one that does not name the page itself \(https:\/\/theme\.example\/demo\/\)/);
  assert.equal(of(await auditOf(four((u) => ({ head: tag(O + u) + tag(O + u) }))), 'canonical_missing'), undefined, 'the same tag twice says one thing');
  // The template left href="#" beside the right tag: that names no other address. /a and /a.html are one page then, as the right tag says.
  const open = await auditOf({ ...four((u) => ({ head: tag(O + (u === '/a/' ? '/a.html' : u)) + tag('#') })), '/a.html': page({ title: TITLES[1], head: tag(O + '/a.html') + tag('#'), body: `<p>${ar(80, AR[1])}</p><a href="/a/">x</a>` }) }); assert.equal(of(open, 'canonical_missing'), undefined); assert.equal(of(open, 'address_twice'), undefined); assert.equal(of(open, 'canonical_other'), undefined);
  assert.equal(of(R, 'few_pages').vars.x, 4, 'with two tags Google decides by itself: all four pages can be shown');
});

test('hidden links are called hidden, and only what was found is named', async () => {
  const veil = (h, what) => `<div style="position:absolute;left:-9999px"><a href="https://${h}/${what}">${what}</a></div>`; const seen = (h, what) => `<p>انظر <a href="https://${h}/buy-${what}-online">buy ${what} online</a></p>`;
  const hidden = of(await auditOf(four((u, i) => ({ body: i === 1 ? veil('one.example.com', 'lyrica') : i === 2 ? veil('two.example.com', 'clonazepam') : '' }))), 'hacked');
  assert.deepEqual([hidden.variant, hidden.count, hidden.of, hidden.examples], ['links', 2, 4, [O + '/a/', O + '/b/']]); assert.match(hidden.en, /hidden links to pages about medicines on other websites \(one\.example\.com · two\.example\.com\)/); assert.ok(!/قمار/.test(hidden.ar)); assert.match(hidden.ar, /روابط مخفية تؤدي إلى صفحات عن أدوية في مواقع أخرى/); assert.match(hidden.fixEn, /You do not see these links/); assert.match(hidden.fixAr, /نسخة احتياطية أولاً، ثم حذف الروابط المخفية/, 'not "then delete it": that would be the backup');
  const open = of(await auditOf(four((u, i) => ({ body: i === 1 ? seen('one.example.com', 'viagra') : '' }))), 'hacked'); assert.equal(open.variant, undefined, 'a link that everybody sees'); assert.ok(!/hidden/.test(open.en + open.fixEn));
  const bets = of(await auditOf(four((u, i) => ({ body: i === 1 ? veil('one.example.com', 'online-casino') : '' }))), 'hacked'); assert.match(bets.en, /about gambling or adult content/); const both = of(await auditOf(four((u, i) => ({ body: i === 1 ? veil('one.example.com', 'online-casino') : i === 2 ? veil('two.example.com', 'viagra') : '' }))), 'hacked'); assert.match(both.ar, /عن أدوية وقمار/);
});

test('titles that repeat: the examples are two pages of the largest group, not the home page alone, together with the title', async () => {
  const R = await auditOf({ ...four((u, i) => ({ title: i === 1 ? 'Services' : i ? 'خدمات العيادة' : 'Services', body: i ? '' : '<a href="/d/">د</a>' })), '/d/': page({ title: 'خدمات العيادة', body: `<p>${ar(80, 'دد')}</p>` }) }); const x = of(R, 'title_duplicate');
  assert.deepEqual([x.count, x.of, x.same], [5, 5, 'خدمات العيادة']); assert.deepEqual(x.examples.slice(0, 3).sort(), [O + '/b/', O + '/c/', O + '/d/']); assert.equal(x.examples[4], O + '/', 'the home page comes last'); assert.equal(of(await auditOf(four()), 'title_duplicate'), undefined);
  const D = of(await auditOf(Object.fromEntries(URLS.map((u, i) => [u, page({ title: TITLES[i], body: `<p>${ar(80, AR[i])}</p>` }).replace(/<meta name="description"[^>]*>/, i === 3 ? '' : '<meta name="description" content="أفضل عيادة في عمّان">')]))), 'desc_duplicate'); assert.deepEqual([D.count, D.same], [3, 'أفضل عيادة في عمّان']);
});

test('the place in the code: when the own map says its two numbers in letters, the repair names them', async () => {
  const said = Buffer.from('31°57\'27.3"N 35°52\'36.0"E').toString('base64'); const map = `<iframe src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3385.1!2d35.874!3d31.957!2m3!1f0!3m3!1m2!1s0x0!2z${said}!5e0"></iframe>`;
  const [pin] = mapPins(doc(map)); assert.deepEqual([pin[0].toFixed(5), pin[1].toFixed(5), pin[2] <= 1], ['31.95758', '35.87667', true]); assert.equal(mapPins(doc(map.replace(said, 'Tm9vciBDbGluaWM')))[0][0], 31.957, 'a name in letters is no place: the middle of the view stays');
  const geo = ld({ '@type': 'Dentist', name: 'النور', geo: { '@type': 'GeoCoordinates', latitude: 31.99, longitude: 35.84 } }); const x = of(await auditOf({ '/': page({ head: geo, body: map }) }), 'map_point'); assert.equal(x.variant, 'known'); assert.match(x.fixEn, /31\.957583, 35\.876667$/); assert.match(x.fixAr, /31\.957583, 35\.876667$/);
  const view = of(await auditOf({ '/': page({ head: geo, body: map.replace('!2z' + said, '') }) }), 'map_point'); assert.equal(view.variant, undefined); assert.match(view.fixEn, /press and hold/, 'a phone has no right mouse button');
});

test('an Arabic part in English counts by its share of that part, and a language button is only spoken of when there is one', async () => {
  const E = (o) => page({ lang: 'en', ...o }).replace(/[\u0600-\u06ff]+/g, 'Page'); const site = (more, nav = '') => ({ ...Object.fromEntries(URLS.map((u, i) => [u, E({ title: `Service ${LETTERS[i]} in Amman`, body: `<p>${en(90, LETTERS[i])}</p>${nav}` })])), ...more });
  const R = await auditOf(site({ '/ar/': page({ title: 'Clinic AR', lang: 'ar', body: `<p>${en(90, 'q')}</p>` }) }, '<a href="/ar/">Arabic</a>')); const x = of(R, 'untranslated'); assert.deepEqual([x.count, x.share, x.of], [1, 1, undefined], 'one page of five, but all of the Arabic part'); assert.equal(x.variant, 'all'); assert.match(x.ar, /^القسم العربي من الموقع نصه بالإنجليزية$/);
  const none = of(await auditOf(site({})), 'no_arabic'); assert.equal(none.variant, undefined); assert.ok(!/button/.test(none.fixEn)); for (const nav of ['<button>AR</button>', '<a href="#" data-lang="ar">عربي</a>', '<span role="button">EN | AR</span>']) { const b = of(await auditOf(Object.fromEntries(URLS.map((u, i) => [u, E({ title: `Service ${LETTERS[i]} in Amman`, body: `<p>${en(90, LETTERS[i])}</p>` }).replace('</nav>', nav + '</nav>')]))), 'no_arabic'); assert.equal((b || {}).variant, 'button', nav); assert.match(b.ar, /زر للغة العربية/); }
});

test('an Arabic part that is not translated yet is told once: its pages are no second pages with the same title or description', async () => {
  const E = (o) => page({ lang: 'en', ...o }).replace(/[\u0600-\u06ff]+/g, 'Page'); const links = URLS.map((u) => `<a href="/ar${u}">AR</a>`).join(' ');
  const pair = (u, i, more = {}) => { const o = { title: `Service ${LETTERS[i]} in Amman`, body: `<p>${en(90, LETTERS[i])}</p>${links}`, ...more }; return [[u, E(o)], ['/ar' + u, E(o).replace('lang="en"', 'lang="ar"')]]; };
  const R = await auditOf(Object.fromEntries(URLS.flatMap((u, i) => pair(u, i))), { maxPages: 40 }); assert.equal(of(R, 'untranslated').count, URLS.length); assert.deepEqual([of(R, 'title_duplicate'), of(R, 'desc_duplicate')], [undefined, undefined], 'every pair is an original and its copy');
  // A short page of that part (under 40 words) is not named as untranslated, and is no second page either. Without the finding it still counts.
  const few = (u, i) => pair(u, i, i === 0 ? { body: `<p>${en(20, 'z')}</p>${links}` } : {}); const T = await auditOf(Object.fromEntries(URLS.flatMap(few)), { maxPages: 40 }); assert.deepEqual([of(T, 'untranslated').count, of(T, 'title_duplicate')], [URLS.length - 1, undefined]);
  const only = await auditOf(Object.fromEntries(URLS.flatMap((u, i) => (i === 0 ? few(u, i) : [pair(u, i)[0]]))), { maxPages: 40 }); assert.deepEqual([of(only, 'untranslated'), of(only, 'title_duplicate').count], [undefined, 2], 'nothing is told about the Arabic part, so the two pages with one title are');
  // Two English pages with one title are still told, and only they are counted.
  const S = await auditOf(Object.fromEntries(URLS.flatMap((u, i) => pair(u, i, i < 2 ? { title: 'Our services in Amman' } : {}))), { maxPages: 40 }); const t = of(S, 'title_duplicate'); assert.deepEqual([t.count, t.same, t.examples.map((x) => new URL(x).pathname).sort()], [2, 'Our services in Amman', URLS.slice(0, 2).sort()]);
});

test('sample pages of a theme: known by the text of the charter, more serious when they are many, not told as copies as well', async () => {
  const charter = '<p>In the first place we have granted to God, and by this our present charter confirmed for us and our heirs forever that the English Church shall be free.</p>'; const posts = (n) => ({ '/': page({ body: `<p>${ar(80, 'ا')}</p>` + Array.from({ length: n }, (_, i) => `<a href="/p${i}/">${i}</a>`).join(' ') }), ...Object.fromEntries(Array.from({ length: n }, (_, i) => [`/p${i}/`, page({ title: `مقال ${AR[i]}`, body: charter.repeat(6) })])) });
  const R = await auditOf(posts(4)); assert.deepEqual([level(R, 'leftovers'), of(R, 'leftovers').count], ['medium', 4]); assert.equal(of(R, 'copied_pages'), undefined); assert.match(of(R, 'leftovers').fixEn, /Delete the pages that came with the template/); assert.equal(of(R, 'leftovers').least, true, 'we know the usual samples, not all of them'); assert.equal(level(await auditOf(posts(1)), 'leftovers'), 'low');
});

test('the title of the home page: naming Jordan is told as such', async () => {
  const foot = '<p>شارع مكة 12، عمّان، الأردن</p>'; const run = (title) => auditOf(Object.fromEntries(URLS.map((u, i) => [u, page({ title: i ? TITLES[i] : title, body: `<p>${ar(80, AR[i])}</p>${foot}` })]))).then((R) => of(R, 'home_no_city'));
  const x = await run('أفضل مركز لتجميل الأسنان في الأردن'); assert.equal(x.variant, 'country'); assert.equal(x.quote, 'أفضل مركز لتجميل الأسنان في الأردن', 'the line that is meant stands in the report'); assert.match(x.ar, /يذكر الأردن ولا يذكر عمّان$/); assert.equal(await run('مركز لتجميل الأسنان في عمّان، الأردن'), undefined); assert.notEqual((await run('مركز النور لتجميل الأسنان')).variant, 'country');
  const two = await auditOf({ '/': page({ lang: 'en', title: 'Noor Dental Clinic in Jordan', body: `<p>${en(90, 'h')}</p><p>Mecca Street 12, Amman, Jordan</p><a href="/ar/x/">عربي</a>` }), '/a/': page({ title: TITLES[1], body: `<p>${ar(80, 'ا')}</p>${foot}` }), '/b/': page({ title: TITLES[2], body: `<p>${ar(80, 'ب')}</p>${foot}` }), '/c/': page({ title: TITLES[3], body: `<p>${ar(80, 'ت')}</p>${foot}` }) }); assert.match(of(two, 'home_no_city').ar, /^عنوان الصفحة الرئيسية بالإنجليزية في نتائج البحث/, 'two languages: which home page'); assert.match(of(two, 'home_no_city').en, /title of the English home page/); assert.ok(!/بالعربية|Arabic/.test(x.ar + x.en), 'one language needs no such word');
});

test('schema code with a slip: the slip is named', async () => {
  const run = (t) => auditOf(four((u, i) => ({ head: i ? '' : `<script type="application/ld+json">${t}</script>` }))).then((R) => of(R, 'schema_errors'));
  const comma = await run('{"@context":"https://schema.org","@type":"Dentist","name":"النور","sameAs":["https://instagram.com/x",]}'); assert.match(comma.en, /a comma too many/); assert.match(comma.ar, /فاصلة زائدة/); assert.equal(comma.count, 1);
  assert.match((await run('{"@type":"Dentist","name":"النور","description":"سطر\nآخر"}')).en, /a line break inside a text/); assert.match((await run('{"@type":"Dentist","name":')).en, /invalid JSON-LD/); assert.equal(await run('{"@type":"Dentist","name":"النور"}'), undefined);
});

test('numbers in the head: a page of the sitemap once, a page that shows an error is no page', async () => {
  const map = { h: `<?xml version="1.0"?><urlset>${['', '/', '/a/', '/a', '/b/', '/c/', '/gone/'].map((p) => `<url><loc>${O}${p}</loc></url>`).join('')}</urlset>`, headers: { 'content-type': 'application/xml' } }; const R = await auditOf({ ...four(), '/sitemap.xml': map });
  assert.equal(R.sitemap.urls, 5); assert.equal(R.crawl.opened, 4); assert.equal(summarize(R).pages, 4, 'the screen of the app says the same number as the report'); assert.equal(of(R, 'pages_error').of, undefined, 'counted among other pages than those that opened');
});

test('pictures: the one with a security code is not told as a picture without a text (the only false alarm of the third blind check)', async () => {
  const code = '<img class="mw-captcha-img" src="/api/captcha?w=100&h=60&uid=1">'; assert.equal(of(await auditOf(four((u, i) => ({ body: i === 1 ? code : '' }))), 'img_alt'), undefined); assert.match(of(await auditOf(four((u, i) => ({ body: i === 1 ? code + '<img src="/clinic.jpg">' : '' }))), 'img_alt').en, /at least 1$/);
  const two = of(await auditOf({ '/a/': page({ title: 'أ', body: '<p>Lorem ipsum dolor sit amet</p>' }), '/b/': page({ title: 'ب', body: '<p>هاتف 123-456-7890</p>' }) }), 'leftovers'); assert.equal(two.vars.x, 'Lorem ipsum · 123-456-7890', 'different samples are both named');
});

test('what an owner would have read wrongly: which pages, which title, what to repair together', async () => {
  // Only the Arabic pages have no title: said so, otherwise it seems to contradict the title of the English home page.
  const E = (o) => page({ lang: 'en', ...o }).replace(/<body>[^]*<main>/, '<body><nav><a href="/">Home</a> <a href="/a/">Team</a> <a href="/ar/">عربي</a> <a href="/ar/x/">الفريق</a></nav><main>'); const bare = (seed) => page({ title: '', body: `<p>${ar(80, seed)}</p>` }).replace(/<title><\/title>/, '');
  const site = { '/': E({ title: 'Noor Eye Clinic in Jordan', body: `<p>${en(90, 'h')} Mecca Street, Amman, Jordan</p>` }), '/a/': E({ title: 'Our Team in Amman', body: `<p>${en(90, 'i')} Amman</p>` }), '/ar/': bare('ا'), '/ar/x/': bare('ب') }; const R = await auditOf({ ...site, '/b/': { h: '', status: 404 }, '/c/': { h: '', status: 404 } });
  assert.deepEqual([of(R, 'title_missing').variant, of(R, 'title_missing').count], ['arabic', 2]); assert.match(of(R, 'title_missing').ar, /^كل الصفحات العربية بدون عنوان/); assert.equal(of(await auditOf({ ...site, '/ar/': page({ title: 'عيادة النور في عمّان', body: `<p>${ar(80, 'ا')}</p>` }) }), 'title_missing').variant, undefined, 'one Arabic page has a title');
  // "Delete it if it came with the template" stands beside equal titles only when one of the pages did.
  const same = (more = '') => auditOf(four((u, i) => ({ title: i ? 'خدمات العيادة' : TITLES[0], body: i === 2 ? more : '' }))).then((x) => of(x, 'title_duplicate')); assert.ok(!/template/.test((await same()).fixEn)); const mixed = await same('<p>Lorem ipsum dolor sit amet</p>'); assert.equal(mixed.variant, 'sample'); assert.match(mixed.fixAr, /الباقية من القالب فالأفضل حذفها/);
  // A repaired comma alone would publish the wrong place.
  const map = '<iframe src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3385.1!2d35.874!3d31.957!2m3!1f0!3m3!1m2!1s0x0!2z' + Buffer.from('31°57\'27.3"N 35°52\'36.0"E').toString('base64') + '!5e0"></iframe>'; const code = '<script type="application/ld+json">{"@type":"Dentist","name":"النور","geo":{"@type":"GeoCoordinates","latitude":31.99,"longitude":35.84},"sameAs":["https://instagram.com/x",]}</script>'; const meta = '<meta name="geo.position" content="31.99;35.84">';
  const both = await auditOf({ '/': page({ head: code + meta, body: map }) }); assert.ok(of(both, 'map_point'), 'the place also stands in a tag of its own'); assert.match(of(both, 'schema_errors').fixEn, /Correct the place \(geo\) in the same step/); assert.ok(!/geo/.test(of(await auditOf({ '/': page({ head: code }) }), 'schema_errors').fixEn));
  // Pages that show an error are never told to be deleted: the address can be the parent of real pages.
  const gone = await auditOf({ ...four((u, i) => (i ? {} : { body: '<a href="/department/teeth/">الأسنان</a>' })), '/department/teeth/': page({ title: 'قسم الأسنان', body: `<p>${ar(80, 'قس')}</p>` }), '/sitemap.xml': { h: `<?xml version="1.0"?><urlset><url><loc>${O}/department/</loc></url></urlset>`, headers: { 'content-type': 'application/xml' } } }); assert.ok(!/delet/i.test(of(gone, 'pages_error').fixEn));
});

test('what to repair first: between nearly equal points the title comes before the plumbing', () => {
  const i = (id, cat, sev, share = 1, scope = 'page') => ({ id, cat, sev, scope, share, count: 1, effort: 1 }); const R = finalize({ issues: [i('links', 'tech', 'medium', 1, 'site'), i('title', 'onpage', 'medium', 0.6), i('small', 'onpage', 'medium', 0.05), i('big', 'tech', 'high', 0.1)], psi: null, geo: { pages: 0 } });
  assert.deepEqual(R.quickWins, ['big', 'title', 'links', 'small']);
});

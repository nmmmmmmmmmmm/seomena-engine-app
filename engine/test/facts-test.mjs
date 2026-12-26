// engine/src/facts.js and the rules that use it: what people found by hand on clinic websites on 25 Dec 2026 and the engine had missed. Made-up pages, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser } from 'linkedom';
import { citiesIn, cityOf, saysWhere, namesJordan, kmBetween, markupPoints, mapPins, mapsOn, pointIsOff, oddPoint, counterFigures, isFileName, templateHole } from '../src/facts.js';
import { O, words, page, ld, auditOf, of, level } from './made-up-site.mjs';

const doc = (h) => new DOMParser().parseFromString(`<!doctype html><html><head></head><body>${h}</body></html>`, 'text/html');
const english = (n) => Array.from({ length: n }, (_, i) => 'treatment' + 'abcdefghij'[i % 10] + 'klmnopqrst'[Math.floor(i / 10) % 10]).join(' ');

test('the city: named in both languages, not Oman, not table salt, and only when one city stands out', () => {
  assert.deepEqual(citiesIn('عيادة في عمّان، وفي عمان الغربية. Clinic in Amman, Jordan'), { Amman: 3 }); assert.deepEqual(citiesIn('فرع سلطنة عمان، salt water, ammanford'), {}); assert.deepEqual(citiesIn('بعمان وبإربد والعقبة'), { Amman: 1, Irbid: 1, Aqaba: 1 });
  assert.deepEqual(cityOf([{ Amman: 2 }, { Amman: 1, Irbid: 1 }]), { en: 'Amman', ar: 'عمّان' }); assert.equal(cityOf([{ Amman: 2, Irbid: 2 }]), null, 'two cities'); assert.equal(cityOf([{ Amman: 1 }]), null, 'once is not enough'); assert.equal(cityOf([]), null);
  assert.deepEqual(['Dentist in Khalda | Dr. X', 'مركز علاج طبيعي مرج الحمام', 'عيادة الدوار الخامس', 'Dental clinic Amman'].map(saysWhere), [true, true, true, true]); assert.deepEqual(['Dr. X | Eye care in Jordan', 'الرئيسية | مركز الدكتور أحمد'].map(saysWhere), [false, false]);
});

test('the point on the map: the code against the map of the website', () => {
  const near = [31.9783, 35.843]; const far = [31.9632, 35.9304]; assert.ok(Math.abs(kmBetween(near, far) - 8.4) < 0.1); assert.equal(pointIsOff([near], [[31.979, 35.844, 1]]), null); assert.ok(Math.abs(pointIsOff([far, far], [[...near, 1]]) - 8.4) < 0.1);
  assert.equal(pointIsOff([far], []), null, 'no map to compare with'); assert.equal(pointIsOff([far, near], [[...near, 1]]), null, 'two branches'); assert.equal(pointIsOff([far], [[...near, 12]]), null, 'the map shows a wide area');
  const at = (h) => mapPins(doc(h)).map((q) => q.slice(0, 3)); const map = (u) => at(`<iframe src="${u}"></iframe>`); assert.deepEqual(map('https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3385.1!2d35.843!3d31.9783!2m3!1f0'), [[31.9783, 35.843, 3.3851]]); assert.deepEqual(map('https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d433868.0!2d35.61!3d31.83!2m3'), [], 'half the country');
  assert.deepEqual(at('<a href="https://www.google.com/maps/place/X/@31.97,35.85,17z/data=!3m1!4b1!4m6!3m5!8m2!3d31.9783!4d35.843">x</a><a href="https://maps.google.com/?q=31.9783,35.843">y</a><a href="https://clinic.example/?q=31.1,35.1">z</a>'), [[31.9783, 35.843, 1], [31.9783, 35.843, 1]]);
  assert.deepEqual(markupPoints([{ '@type': 'GeoCoordinates', latitude: '31.963158', longitude: '35.930359' }, { latitude: 0, longitude: 0 }, { latitude: 'x', longitude: 2 }], doc('<meta name="geo.position" content="31.9;35.9"><meta name="ICBM" content="31.9, 35.9">')), [[31.963158, 35.930359], [31.9, 35.9], [31.9, 35.9]]);
});

test('counters: the code says 0 and an attribute keeps the real figure; bars, sliders, stars and finished counters are not counted', () => {
  const f = (h) => counterFigures(doc(h)); assert.deepEqual(f('<span class="elementor-counter-number" data-to-value="1200" data-from-value="0">0</span>'), ['1200']); assert.deepEqual(f('<div class="count-number" data-to="1,223"></div>'), ['1223']); assert.deepEqual(f('<span class="pxl-counter--value effect-slide" data-end-value="21">1</span>'), ['21']); assert.deepEqual(f('<h3 class="odometer" data-count="15">00</h3>'), ['15']);
  for (const h of ['<span class="elementor-counter-number" data-to-value="1200">1200</span>', '<div class="progress-bar" data-value="80"></div>', '<li data-target="2"></li>', '<span class="star" data-value="5"></span>', '<button data-value="3">0791234567</button>', '<div class="swiper-slide" data-number="4"></div>', '<span class="counter" data-to="0">0</span>', '<div data-target="#menu"></div>']) assert.deepEqual(f(h), [], h);
});

test('alt texts that are file names, and template code in the markup', () => {
  for (const x of ['IMG_4890', 'DSC01234', '155723615448206425 (1).png', 'Knee-Surgery-300x300.png', 'https://x.example/a.jpg', 'WhatsApp Image 2024-01-02 at 10.11', '1737373737', 'asdf', 'Before and after.jpg']) assert.equal(isFileName(x), true, x);
  for (const x of ['', 'زراعة الأسنان', 'Dr. Lina Haddad', 'SPF 30', 'Image of a dental implant', 'test for allergies', 'HIFU', '3D scan', 'Photo of the clinic']) assert.equal(isFileName(x), false, x);
  assert.deepEqual(['{"headline":"{title|escape}"}', '{"name":"%%title%%"}', '{"datePublished":"{publishedOn}"}'].map(templateHole), ['{title|escape}', '%%title%%', '{publishedOn}']);
  assert.deepEqual(['{"target":"https://x.example/?s={search_term_string}"}', '{"query-input":"required name=search_term_string"}', '{"target":"{search_term_string}"}', '{"text":"a {b} c"}', ''].map(templateHole), ['', '', '', '', '']);
});

test('the title of the home page names the city, an Arabic page has an Arabic title', async () => {
  const body = '<p>عيادتنا في عمّان، شارع مكة. نستقبلكم في عمان كل يوم.</p>'; const at = async (title, h = '') => of(await auditOf({ '/': page({ title, body: body + h }) }), 'home_no_city');
  const bad = await at('عيادة النور لطب الأسنان'); assert.deepEqual([bad.sev, bad.vars.x, bad.vars.y], ['low', 'Amman', 'عمّان']); assert.match(bad.ar, /^اسم مدينتكم \(عمّان\) غائب عن عنوان الصفحة الرئيسية/); assert.equal(await at('عيادة النور لطب الأسنان في عمان'), undefined); assert.equal(await at('عيادة النور', '<h1>طبيب أسنان في خلدا</h1>'), undefined);
  assert.equal(await at('متجر النور', '<a href="/cart">السلة</a>'), undefined, 'an online shop'); assert.ok(await at('Physio Clinic', '<a href="/products">Gift cards</a>'), 'a clinic that also sells something'); const long = `<p>${words(120)}</p>`; const T = (title) => ({ '/': page({ title: 'عيادة النور في عمّان | النور', body: long }), '/a/': page({ title, body: long }), '/b/': page({ title: 'تقويم الأسنان | النور', body: long }), '/c/': page({ title: 'تبييض الأسنان | النور', body: long }) });
  const said = async (title) => of(await auditOf(T(title)), 'title_language'); assert.equal((await said('Clinic Tour | النور')).vars.x, 'Clinic Tour | النور'); assert.ok(await said('Contact | النور')); assert.ok(await said('Testimonials')); for (const ok of ['زراعة الأسنان | النور', 'HIFU | النور', 'Botox بوتوكس | النور']) assert.equal(await said(ok), undefined, ok);
});

test('no page in Arabic: only when nothing points to one', async () => {
  const text = `<p>Our clinic in Amman. ${english(120)}</p><p>Mecca Street, Amman</p>`; const site = (x = {}) => ({ '/': page({ lang: 'en', title: 'Dental clinic in Amman', body: text, ...x }), '/a/': page({ lang: 'en', title: 'Implants', body: text }), '/b/': page({ lang: 'en', title: 'Braces', body: text }), '/c/': page({ lang: 'en', title: 'Whitening', body: text }) });
  const plain = (h) => Object.fromEntries(Object.entries(h).map(([k, v]) => [k, typeof v === 'string' ? v.replace(/<nav>[\s\S]*?<\/nav>/, '<nav><a href="/a/">Implants</a> <a href="/b/">Braces</a> <a href="/c/">Whitening</a></nav>').replace(/<main>[\s\S]*?<p>/, '<main><p>').replace(/<footer>[\s\S]*?<\/footer>/, '').replace(/content="وصف خاص /, 'content="') : v]));
  const R = await auditOf(plain(site())); assert.ok(R.pages.every((p) => p.ar < 0.1), 'the made-up pages are in English: ' + R.pages.map((p) => p.ar)); assert.equal(level(R, 'no_arabic'), 'high');
  assert.equal(of(await auditOf(plain(site({ body: text + '<a href="/ar/">العربية</a>' }))), 'no_arabic') === undefined, false, 'a button that leads to an error page is no Arabic version');
  assert.equal(of(await auditOf({ ...plain(site({ body: text + '<a href="/ar/">العربية</a>' })), '/ar/': page({ title: 'عيادة أسنان في عمّان', body: words(100) }) }), 'no_arabic'), undefined);
  const tag = '<link rel="alternate" hreflang="ar" href="https://clinic.example/ar/">'; assert.equal(of(await auditOf({ ...plain(site({ head: tag })), '/ar/': page({ title: 'عيادة أسنان في عمّان', body: words(100) }) }), 'no_arabic'), undefined, 'a language tag names one');
  assert.ok(of(await auditOf(plain(site({ head: tag }))), 'no_arabic'), 'a language tag that names a page which does not open');
});

test('reviews in the code: the number decides the form of the word, in both languages', async () => {
  const at = async (n) => { const i = of(await auditOf({ '/': page({ head: `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'Dentist', name: 'عيادة', aggregateRating: { '@type': 'AggregateRating', ratingValue: '4.9', reviewCount: n } })}</script>` }) }), 'self_rating'); return [i.en.match(/\((.*)\)/)[1], i.ar.match(/\((.*)\)/)[1]]; };
  assert.deepEqual(await at(1), ['4.9 from 1 review', '4.9 من تقييم واحد']); assert.deepEqual(await at(2), ['4.9 from 2 reviews', '4.9 من تقييمين']); assert.equal((await at(7))[1], '4.9 من 7 تقييمات'); assert.equal((await at(364))[1], '4.9 من 364 تقييماً'); assert.equal((await at(100))[1], '4.9 من 100 تقييم'); assert.equal((await at(105))[1], '4.9 من 105 تقييمات');
});

test('what checkers of the first reports found: numbers of pages, empty tags, an Arabic part in English, sample posts', async () => {
  const text = (n, w) => `<p>${words(n, w)}</p>`; const en = `<p>${english(90)}</p>`;
  // /a/ and /a.html are one page: it counts once among the pages that name the home page as the original.
  const home = O + '/'; const C = await auditOf({ '/': page({ canonical: home, body: text(80) }), '/a/': page({ title: 'زراعة', canonical: home, body: text(80, 'زرع') + '<a href="/a.html">x</a>' }), '/a.html': page({ title: 'زراعة', canonical: home, body: text(80, 'زرع') }), '/b/': page({ title: 'تقويم', canonical: home, body: text(80, 'قوم') }), '/c/': page({ title: 'تبييض', canonical: home, body: text(80, 'بيض') }) });
  assert.equal(of(C, 'canonical_other').count, 3);
  const empty = '<link rel="canonical">'; const E = await auditOf({ '/': page({ head: empty }), '/a/': page({ title: 'أ', head: empty }), '/b/': page({ title: 'ب', head: empty }), '/c/': page({ title: 'ج', head: empty }) }); assert.deepEqual([of(E, 'canonical_missing').variant, of(E, 'canonical_missing').count], ['empty', 4]); assert.equal(of(await auditOf({ '/': page({ head: empty }) }), 'canonical_missing').variant, undefined, 'the others have none at all');
  const U = await auditOf({ '/': page({ body: '<a href="/ar/">العربية</a>' }), '/ar/': page({ title: 'Home AR', lang: 'ar', body: en + en + en }) }); assert.deepEqual([level(U, 'untranslated'), of(U, 'untranslated').examples], ['medium', [O + '/ar/']]); assert.ok(!(of(U, 'lang_mismatch') || { examples: [] }).examples.includes(O + '/ar/'), 'the tag is right, the text is not'); const spanish = await auditOf({ '/': page({ body: '<a href="/ar/">Argentina</a>' }), '/ar/': page({ title: 'Clínica dental', lang: 'es-AR', body: en + en + en }) }); assert.equal(of(spanish, 'untranslated'), undefined, 'Argentina');
  const post = (i) => page({ title: 'Your blog post', head: '', body: text(20, 'مقال' + i) }); const S = await auditOf({ '/': page({ body: '<a href="/p1/">1</a><a href="/p2/">2</a><a href="/p3/">3</a>' }), '/p1/': post(1), '/p2/': post(2), '/p3/': post(3) }); assert.equal(of(S, 'title_duplicate'), undefined); assert.equal(of(S, 'leftovers').count, 3);
  // Five pages of the sitemap show an error, two of them are also linked: told once in points, with the full number.
  const map = { h: `<?xml version="1.0"?><urlset>${['/', '/a/', '/b/', '/c/', ...Array.from({ length: 12 }, (_, i) => `/ok${i}/`), '/x1/', '/x2/', '/x3/', '/x4/', '/x5/'].map((p) => `<url><loc>${O}${p}</loc></url>`).join('')}</urlset>`, headers: { 'content-type': 'application/xml' } };
  const P = await auditOf({ '/': page({ body: '<a href="/x1/">1</a><a href="/x2/">2</a>' }), ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`/ok${i}/`, page({ title: `خدمة ${i} في العيادة` })])), '/sitemap.xml': map }, { maxPages: 40 });
  assert.deepEqual([of(P, 'pages_error').count, of(P, 'broken_links').count], [5, 2]); assert.match(of(P, 'pages_error').en, /show an error instead of their content/);
  const pills = (h) => `<div style="position:absolute;left:-9999px"><a href="https://${h}/viagra">buy viagra online</a></div>`; const H = await auditOf({ '/': page({ body: text(60) + pills('one.example.com') }), '/a/': page({ title: 'زراعة', body: text(60, 'زرع') + pills('two.example.com') }) }); assert.match(of(H, 'hacked').vars.x, /one\.example\.com · two\.example\.com/);
});

// 25 Dec 2026: two blogs without an article, a booking page with nothing to book, three pages of a gallery and of services that hold only their heading.
test('pages that are almost empty; a form, pictures, an address to write to or a place that waits for a script is something', async () => {
  const bare = (body, title = 'المدونة') => page({ title, body }).replace(/<h1>.*?<\/h1>/, `<h1>${title}</h1>`); const full = Object.fromEntries(['a', 'b', 'c'].map((x) => [`/${x}/`, page({ title: `خدمة ${x}`, body: `<p>${words(80)}</p>` })])); const run = async (body, o = {}) => of(await auditOf({ ...full, '/': page({ body: '<a href="/x/">x</a>' }), '/x/': { h: bare(body, o.title), status: 200, headers: { 'content-type': 'text/html' } } }), 'empty_pages');
  for (const body of ['', '<p>No posts yet, check back soon.</p>', '<a href="/book/">احجز موعدك</a>', '<img src="/line.png" alt=""><p>Next Previous</p>']) { const i = await run(body); assert.ok(i, body); assert.deepEqual([i.sev, i.count, i.examples], ['medium', 1, [O + '/x/']]); }
  for (const body of ['<form><input name="q"></form>', '<img src="/1.jpg"><img src="/2.jpg">', '<p>أرسلوا السيرة الذاتية إلى hr@clinic.example</p>', '<p>065001234</p>', '<a href="https://zoom.example/j/1">Join</a>', '<div class="posts-skeleton"></div>', '<div class="swiper"></div>', '<iframe src="https://maps.example/"></iframe>', '<sb-feed></sb-feed>', '<!--$?--><template id="B:0"></template>', '<div style="background-image:url(/a.jpg)"></div>', `<p>${words(14)}</p>`]) assert.equal(await run(body), undefined, body);
  assert.equal(await run('', { title: 'اتصل بنا' }), undefined, 'a contact page'); const R = await auditOf({ ...full, '/x/': bare('') }); assert.equal(of(R, 'empty_pages'), undefined, 'no page leads there');
  const both = await auditOf({ ...full, '/': page({ body: '<a href="/x/">x</a>' }), '/x/': bare('') }); assert.ok(!(of(both, 'thin_content') || { examples: [] }).examples.includes(O + '/x/'), 'told once');
});

test('pages with the same text under different titles; lists, second addresses and branches with a text of their own are none', async () => {
  const text = words(160); const other = words(160, 'الجراحة'); const run = (r) => auditOf(r).then((R) => of(R, 'copied_pages'));
  const hit = await run({ '/a/': page({ title: 'علاج التعب', body: `<p>${text}</p>` }), '/b/': page({ title: 'فحص السرطان', body: `<p>${text}</p>` }), '/c/': page({ title: 'تخفيف التوتر', body: `<p>${other}</p>` }) }); assert.deepEqual([hit.sev, hit.count, hit.vars.x, hit.examples.length], ['medium', 2, 2, 1]); assert.match(hit.examples[0], /\/b\/ {2}= {2}.*\/a\/$/);
  assert.equal(await run({ '/a/': page({ title: 'فرع خلدا', body: `<p>${text}</p>` }), '/b/': page({ title: 'فرع عبدون', body: `<p>${words(110)} ${words(50, 'الفرع')}</p>` }) }), undefined);
  assert.equal(await run({ '/a/': page({ title: 'علاج التعب', body: `<p>${text}</p>` }), '/a.html': page({ title: 'علاج التعب', body: `<p>${text}</p>` }) }), undefined, 'one page at two addresses is told as such');
});

test('call links on a few pages only, preview pictures, alt texts and counters on a website', async () => {
  const more = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`/s${i}/`, page({ title: `خدمة رقم ${i} في العيادة` })])); const links = Object.keys(more).map((u) => `<a href="${u}">${u}</a>`).join(' ');
  const R = await auditOf({ ...more, '/': page({ body: links + '<a href="tel:+96265001234">اتصل</a>' }) }); const i = of(R, 'few_call_links'); assert.deepEqual([i.sev, i.vars.x], ['info', 1]); assert.equal(i.vars.y, R.pages.length); assert.equal(of(R, 'no_tel'), undefined);
  const og = '<meta property="og:title" content="x">'; const pic = '<meta property="og:image" content="https://clinic.example/a.jpg">'; const S = await auditOf({ '/': page({ head: og + pic }), '/a/': page({ title: 'زراعة', head: og }) }); assert.deepEqual([of(S, 'og_missing').variant, of(S, 'og_missing').count], ['picture', 3]); assert.equal(of(await auditOf({}), 'og_missing').variant, undefined);
  const A = await auditOf({ '/a/': page({ title: 'زراعة', body: '<img src="/1.jpg" alt="IMG_4890" width="5" height="5"><img src="/2.jpg" width="5" height="5">' }) }); assert.deepEqual([of(A, 'img_alt').variant, of(A, 'img_alt').vars.x], ['names', 2]);
  const C = await auditOf({ '/': page({ body: '<span class="counter" data-to="1200">0</span> مريض' }) }); assert.deepEqual([level(C, 'script_figures'), of(C, 'script_figures').vars.x], ['low', '1200']);
  const M = await auditOf({ '/a/': page({ title: 'زراعة', head: ld({ '@type': 'MedicalWebPage', headline: '{title|escape}' }) }) }); assert.deepEqual([of(M, 'leftovers').vars.x, of(M, 'leftovers').variant], ['{title|escape}', 'markup']);
  const map = '<iframe src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3385.1!2d35.843!3d31.9783!2m3"></iframe>'; const G = await auditOf({ '/': page({ head: ld({ '@type': 'Dentist', name: 'النور', geo: { '@type': 'GeoCoordinates', latitude: 31.963158, longitude: 35.930359 } }), body: map }) }); assert.deepEqual([level(G, 'map_point'), of(G, 'map_point').vars.x], ['low', '8.4']);
});

test('26 Dec 2026: counters in a block that is switched off on every device are not figures a visitor misses', () => {
  const f = (h) => counterFigures(doc(h)); const c = '<span class="elementor-counter-number" data-to-value="30" data-from-value="0">0</span>';
  assert.deepEqual(f(`<section class="elementor-section elementor-hidden-desktop elementor-hidden-tablet elementor-hidden-mobile"><div class="elementor-widget">${c}</div></section>`), []);
  assert.deepEqual(f(`<section class="elementor-section elementor-hidden-mobile"><div class="elementor-widget">${c}</div></section>`), ['30'], 'hidden on phones only: a visitor at a computer sees it');
  assert.deepEqual(f(`<section class="elementor-section"><div class="elementor-widget">${c}</div></section>`), ['30']);
});

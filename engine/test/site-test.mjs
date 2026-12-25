// How the engine reads real websites (December 2026): websites it cannot read, addresses with "?", pages that need JavaScript, canonical
// tags, robots.txt, redirects written into the page, and the counts behind the findings. Every case was found on a real clinic website in
// Amman or by the tester of the accuracy project. No network: the websites are made up.
import { groupOf, createTurns } from '../src/turns.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { notTheSite, forwardOf, finalize, isUtilityPage } from '../src/engine.js';
import { renderReport } from '../src/report.js';
import { O, words, page, ld, html, auditOf, of, level } from './made-up-site.mjs';

const xml = (list) => ({ h: `<?xml version="1.0"?><urlset>${list.map((p) => `<url><loc>${/^https?:/.test(p) ? p : O + p}</loc></url>`).join('')}</urlset>`, headers: { 'content-type': 'application/xml' } });
const robots = (t) => ({ h: t, headers: { 'content-type': 'text/plain' } });
const text = (n, w) => `<p>${words(n, w)}</p>`;
const english = (n) => `<p>${Array.from({ length: n }, (_, i) => 'care' + 'abcdefghijklmnopqrstuvwxyz'[i % 26] + 'abcdefghijklmnopqrstuvwxyz'[Math.floor(i / 26)]).join(' ')}</p>`;

test('a website that cannot be read: the reason in plain words, no findings and no score', async () => {
  const blocked = '<html><head><title>Just a moment...</title></head><body><script>window._cf_chl_opt={}</script></body></html>';
  for (const [home, why] of [[html('<h1>Forbidden</h1>', 403), /refused our checker \(answer 403\)/], [html('<h1>Error</h1>', 500), /answers with an error \(500\)/], [html(blocked), /a check for robots/], [html(blocked, 503), /refused our checker/],
    [html('<title>Account Suspended</title><h1>Contact your hosting provider</h1>'), /account suspended/], [html('   '), /home page is empty/], [{ h: '{"ok":true}', headers: { 'content-type': 'application/json' } }, /not a web page/]])
    await assert.rejects(auditOf({ '/': home }), (e) => why.test(e.message) && /Nothing was checked, so there is no score\.$/.test(e.message), String(why));
  assert.match(notTheSite({ status: 401, isHtml: true, body: 'x', auth: 'Basic realm="x"' }), /asks for a password/); assert.match(notTheSite({ status: 503, isHtml: true, body: '<title>الموقع تحت الصيانة</title><h1>نعود قريباً</h1>' }), /closed for maintenance/);
  // A short page of the owner, and a page that is one big picture, are websites.
  for (const own of ['<h1>عيادة النور</h1><p>0791234567</p>', '<img src="/home.jpg">']) assert.equal(notTheSite({ status: 200, isHtml: true, body: own }), null);
  assert.equal(notTheSite({ status: 200, isHtml: true, body: `<title>Access denied: what to do</title><p>${words(200)}</p>` }), null, 'an article about it is no refusal');
});

test('an address that leads to something else than a website: said as it is, no score', async () => {
  const at = (h, u = O + '/') => notTheSite({ status: 200, isHtml: true, body: h, finalUrl: u }) || '';
  assert.match(at('<h1>عيادة النور</h1>', 'https://www.facebook.com/nour'), /a page on facebook\.com, not to a website of its own/); assert.match(notTheSite({ status: 400, isHtml: true, body: 'x', finalUrl: 'https://www.instagram.com/nour/' }), /instagram\.com/); assert.match(at('<h1>x</h1>', 'https://www.google.com/maps/place/nour'), /google\.com/);
  assert.equal(at('<h1>عيادة النور</h1><p>زراعة الأسنان</p>', 'https://sites.google.com/view/nour'), ''); assert.equal(at('<h1>عيادة النور</h1>', 'https://notfacebook.com/'), '');
  for (const t of ['Welcome to nginx!', 'Apache2 Ubuntu Default Page: It works', 'Index of /', 'IIS Windows Server', 'Default Web Site Page']) assert.match(at(`<title>${t}</title><h1>${t}</h1><p>${words(300)}</p>`), /the server shows its own first page/, t);
  assert.match(at('<title>nour.example is for sale</title><p>This domain is for sale. Make an offer.</p>'), /domain seller/); assert.equal(at('<title>شقق للبيع في عمّان</title><h1>This villa is for sale</h1>'), '');
  for (const t of ['<title>Nour</title><h1>Coming Soon</h1>', '<title>عيادة النور | قريباً</title><p>انتظرونا</p>', '<title>x</title><h1>الموقع قيد الإنشاء</h1>']) assert.match(at(t), /not open yet/, t);
  assert.equal(at('<title>عيادة النور</title><h2>Coming soon</h2><p>فرع جديد</p><a href="/a/">1</a><a href="/b/">2</a><a href="/c/">3</a>'), '', 'a website that announces a new branch');
  assert.match(at('<html><head><title>عيادة النور</title></head><frameset rows="100%,*"><frame src="https://nour.wixsite.example/home"><frame></frameset></html>'), /only shows https:\/\/nour\.wixsite\.example\/home in a frame/); assert.match(at('<body><iframe src="https://sites.google.com/view/nour"></iframe></body>'), /in a frame/);
  assert.equal(at('<body><noscript><iframe src="https://www.googletagmanager.com/ns.html?id=1"></iframe></noscript><div id="root"></div><script src="/app.js"></script></body>'), '', 'a program, not a frame'); assert.equal(at('<h1>عيادة النور</h1><iframe src="https://maps.google.com/maps?q=nour"></iframe>'), '');
  // A circle of redirects, as the fetch of Node reports it.
  const real = globalThis.fetch; globalThis.fetch = async () => { throw Object.assign(new TypeError('fetch failed'), { cause: new Error('redirect count exceeded') }); }; const { runAudit } = await import('../src/engine.js');
  try { await assert.rejects(runAudit({ url: O + '/', psi: false, delay: 0 }, { runtime: 'node', parse: null }), /around in a circle/); } finally { globalThis.fetch = real; }
});

test('pages nobody needs to find: known by the end of the address or by the title, not by a word in a topic', () => {
  for (const u of ['/contact/', '/contact-us', '/en/contact.html', '/privacy-policy/', '/terms-and-conditions', '/cart/', '/my-account/', '/thank-you-2/', '/اتصل-بنا/', '/سياسة-الخصوصية/', '/index.php?page=contact', '/?page=terms']) assert.equal(isUtilityPage(O + u), true, u);
  for (const u of ['/contact-lenses/', '/services/terms-of-pregnancy', '/شروط-زراعة-الأسنان/', '/policy-holders-insurance/x', '/register-of-doctors/list', '/index.php?page=implants', '/about/']) assert.equal(isUtilityPage(O + u), false, u);
  assert.equal(isUtilityPage(O + '/x', 'اتصل بنا | عيادة النور'), true); assert.equal(isUtilityPage(O + '/x', 'شروط زراعة الأسنان - عيادة النور'), false); assert.equal(isUtilityPage(O + '/x', 'Contact lenses'), false);
});

test('a page that sends the visitor on is followed: meta refresh and a script on an empty page', async () => {
  const meta = await auditOf({ '/': '<html><head><meta http-equiv="refresh" content="0; url=/ar/"></head><body></body></html>', '/ar/': page({ title: 'عيادة النور في عمّان', body: text(80) }) }); assert.equal(meta.site.final, O + '/ar/'); assert.ok(meta.pages[0].words >= 80);
  const script = await auditOf({ '/': '<html><body><script>window.location.href = "/en/index.html"</script></body></html>', '/en/index.html': page({ title: 'Nour dental clinic in Amman', lang: 'en', body: english(80) }) }); assert.equal(script.site.final, O + '/en/index.html');
  assert.equal(forwardOf(`<p>${words(40)}</p><script>location.href="/thanks"</script>`, O + '/'), null, 'a script in a page with text belongs to a button or a form');
  assert.equal(forwardOf('<meta http-equiv="refresh" content="300; url=/">', O + '/a'), null, 'a page that reloads itself later'); assert.equal(forwardOf('<meta http-equiv=refresh content="0;URL=\'https://clinic.example/ar\'">', O + '/'), O + '/ar');
  for (const [h, to] of [['<meta http-equiv="refresh" content="0;/ar/">', '/ar/'], ['<meta http-equiv="refresh" content="3;url=/ar/"><p>يرجى الانتظار</p>', '/ar/'], ['<script>window.location.replace(window.location.origin + "/ar/")</script>', '/ar/'], ['<script>if (location.pathname === "/") location.pathname = "/ar/";</script>', '/ar/'], ['<script>location.href = `/en`;</script>', '/en']]) assert.equal(forwardOf(h, O + '/'), O + to, h);
  assert.equal(forwardOf(`<div id="root"></div><script>if (!window.Promise) { window.location.href = '/unsupported.html'; }</script><script type="module" src="/i.js"></script>`, O + '/'), null, 'the script of an app'); assert.equal(forwardOf(`<meta http-equiv="refresh" content="5;url=/next">${text(60)}`, O + '/'), null, 'a slide show');
  await assert.rejects(auditOf({ '/': '<html><head><meta http-equiv="refresh" content="0;url=https://www.facebook.com/nour"></head><body></body></html>' }), /a page on facebook\.com/);
  assert.equal(forwardOf('<noscript><meta http-equiv="refresh" content="0; url=/nojs"></noscript>', O + '/'), null); assert.equal(forwardOf('<!-- <meta http-equiv="refresh" content="0; url=/old"> -->', O + '/'), null);
});

test('addresses with a "?": pages of their own are read, sorting and search are not', async () => {
  const body = '<a href="/page.php?id=2">2</a> <a href="/page.php?id=3">3</a> <a href="/?lang=en">EN</a> <a href="/a/?sort=price">x</a> <a href="/?s=teeth">y</a> <a href="/a/?replytocom=5">z</a>';
  const R = await auditOf({ '/': page({ body }), '/page.php?id=2': page({ title: 'زراعة الأسنان بالتفصيل', body: text(60, 'زرع') }), '/page.php?id=3': page({ title: 'تقويم الأسنان بالتفصيل', body: text(60, 'قوم') }), '/?lang=en': page({ title: 'Nour clinic in Amman', lang: 'en', body: english(60) }) });
  const read = R.pages.map((p) => p.url.replace(O, '')); for (const p of ['/page.php?id=2', '/page.php?id=3', '/?lang=en']) assert.ok(read.includes(p), p); assert.ok(!read.some((p) => /sort|[?&]s=|replytocom/.test(p)));
  assert.equal(R.pages.find((p) => p.url.endsWith('id=3')).title, 'تقويم الأسنان بالتفصيل'); assert.equal(of(R, 'title_duplicate'), undefined);
});

test('a website that needs JavaScript: said as it is, no "No WhatsApp link" and no score', async () => {
  const shell = (t) => `<!doctype html><html lang="ar"><head><meta name="viewport" content="width=device-width"><title>${t}</title></head><body><div id="root"></div><script src="/app.js"></script></body></html>`;
  const R = await auditOf({ '/': shell('عيادة النور'), '/sitemap.xml': xml(['/', '/x/', '/y/']), '/x/': shell('زراعة'), '/y/': shell('تقويم') }); assert.equal(R.pages.length, 3);
  assert.deepEqual([level(R, 'js_only'), of(R, 'js_only').count], ['high', 3]); assert.deepEqual(['no_whatsapp', 'no_tel', 'no_map', 'no_entity_schema', 'geo_no_author', 'no_faq', 'few_pages', 'h1_missing', 'thin_content'].filter((id) => of(R, id)), []);
  assert.deepEqual([R.coverage.known, R.scores.overall, R.scores.onpage], [false, null, null]); assert.ok(!/^[A-F]$/.test(String(R.grade)));
  const en = renderReport(R, { lang: 'en' }); assert.match(en, /empty until JavaScript runs/); assert.ok(!/Excellent|No WhatsApp/i.test(en));
  // One such page among readable ones is a finding about that page.
  const one = await auditOf({ '/': page({ body: '<a href="/x/">x</a>' + text(60) }), '/x/': shell('حجز') }); assert.deepEqual([level(one, 'js_only'), of(one, 'js_only').count, one.coverage.known], ['medium', 1, true]); assert.ok(one.scores.overall > 0);
});

test('a website that lets us read only a few pages: nothing is said to be missing', async () => {
  const no = html('no', 403); const R = await auditOf({ '/': page({ body: text(60) }), '/a/': no, '/b/': no, '/c/': no }); assert.deepEqual([R.coverage.refused, R.coverage.known], [3, false]); assert.equal(R.scores.overall, null);
  assert.deepEqual(['no_whatsapp', 'no_tel', 'no_map', 'no_entity_schema', 'geo_no_author', 'no_blog'].filter((id) => of(R, id)), []); assert.equal(level(R, 'pages_unchecked'), 'info');
  const most = await auditOf({ '/a/': no }); assert.equal(most.coverage.known, true); assert.ok(of(most, 'no_whatsapp') && most.scores.overall > 0);
});

test('canonical: pages that name another page as the original, and copies that rightly do', async () => {
  const other = await auditOf({ '/': page({ body: text(80), canonical: O + '/' }), '/a/': page({ title: 'زراعة الأسنان', body: text(80, 'زرع'), canonical: O + '/' }), '/b/': page({ title: 'تقويم الأسنان', body: text(80, 'قوم'), canonical: O + '/' }), '/c/': page({ title: 'تبييض الأسنان', body: text(80, 'بيض'), canonical: O + '/' }) });
  assert.deepEqual([level(other, 'canonical_other'), of(other, 'canonical_other').count], ['high', 3]); assert.equal(of(other, 'canonical_other').variant, 'home'); assert.match(of(other, 'canonical_other').en, /show the home page in their place$/); assert.match(of(other, 'canonical_other').ar, /عرض الصفحة الرئيسية بدلاً منها$/); assert.equal(of(other, 'canonical_missing'), undefined);
  // The same text at a second address, a list on page 2, the address with /index.html: a canonical to the main address is right.
  const right = await auditOf({ '/': page({ body: text(80) + '<a href="/a/?print=1">print</a> <a href="/a/print/">print</a> <a href="/index.html">home</a>', canonical: O + '/' }), '/index.html': page({ body: text(80), canonical: O + '/' }), '/a/': page({ title: 'زراعة الأسنان', body: text(80, 'زرع'), canonical: O + '/a/' }), '/a/print/': page({ title: 'زراعة الأسنان', body: text(80, 'زرع'), canonical: O + '/a/' }) }); assert.equal(of(right, 'canonical_other'), undefined);
  // Written in the HTTP header instead of the page.
  const head = await auditOf({ '/a/': html(page({ title: 'زراعة الأسنان', body: text(80, 'زرع') }), 200, { link: `<${O}/a/>; rel="canonical"` }) }); assert.ok(!of(head, 'canonical_missing').examples.includes(O + '/a/'));
});

test('articles: lists of posts in the addresses of Shopify, Wix and Laravel are none; questions and names are told from words that look like them', async () => {
  const post = (t) => page({ title: t, body: text(260, 'خبر') }); const list = (t) => page({ title: t, body: '<div><h2><a href="/blogs/news/one">واحد</a></h2></div>' + text(200, 'قائم') });
  const R = await auditOf({ '/': page({ body: '<a href="/blogs/news">المدونة</a>' }), '/blogs/news': list('المدونة'), '/blogs/news/one': post('العناية بعد الخلع'), '/blogs/news/tagged/care': list('وسم العناية'), '/blog?category=care': list('قسم العناية'), '/blog/archive/2026': list('أرشيف'), '/sitemap.xml': xml(['/', '/blogs/news', '/blogs/news/one', '/blogs/news/tagged/care', '/blog?category=care', '/blog/archive/2026']) });
  assert.deepEqual([of(R, 'no_author').count, of(R, 'no_author').examples], [1, [O + '/blogs/news/one']]);
  const faq = async (body) => !of(await auditOf({ '/': page({ body }) }), 'no_faq'); assert.equal(await faq('<h2>Who we are</h2><h2>What we do</h2><h2>Why choose us</h2>'), false); assert.equal(await faq('<h2>ما يميزنا</h2><h2>ما نقدمه لكم</h2><h2>ما يقوله مرضانا</h2>'), false);
  const four = ['هل زراعة الأسنان مؤلمة؟', 'كم تستغرق العملية؟', 'متى أعود إلى العمل؟']; assert.equal(await faq(`<ul>${four.map((q) => `<li>${q} نعم، ونشرح ذلك في الزيارة.</li>`).join('')}</ul>`), true); assert.equal(await faq(four.map((q) => `<p>س: ${q}</p><p>ج: نعم.</p>`).join('')), true); assert.equal(await faq('<h2>أسئلة يسألها مرضانا</h2>'), true); assert.equal(await faq('<a href="/faq/">الأسئلة الشائعة</a>'), true, 'a page of its own that was not read');
  const who = async (h) => !of(await auditOf({ '/': page({ title: 'Dental care Amman', lang: 'en', body: h + english(200) }), '/a/': page({ title: 'x', lang: 'en' }), '/b/': page({ title: 'y', lang: 'en' }), '/c/': page({ title: 'z', lang: 'en' }) }), 'geo_no_author'); assert.deepEqual([await who('<h2>Professional dental care</h2><h2>Dream smile</h2>'), await who('<h2>Dr. Lina Haddad</h2>')], [false, true]);
});

test('what a template leaves behind: sample text, sample numbers and code, but not in an example or a normal bracket', async () => {
  const told = async (body, title = 'زراعة') => (of(await auditOf({ '/a/': page({ title, body }) }), 'leftovers') || { vars: {} }).vars.x;
  for (const [b, x] of [['<p>Lorem ipsum dolor sit amet</p>', 'Lorem ipsum'], ['<p>[instagram-feed]</p>', '[instagram-feed]'], ['<p>[booknetic-booking-button caption=”Book”]</p>', '[booknetic-booking-button caption=”Book”]'], ['<p>Call 123-456-7890</p>', '123-456-7890'], ['<h2>%%title%% %%sep%%</h2>', '%%title%%'], ['<h2>Your blog post</h2>', 'Your blog post']]) assert.equal(await told(b), x);
  assert.equal(await told('<p>x</p>', 'Your blog post'), 'Your blog post'); for (const b of ['<pre>[contact-form-7 id="1"]</pre>', '<p>سعر [شامل الفحص] 25 ديناراً [x-ray]</p>', '<p>0791234567 [1] [follow-up]</p>', '<h2>{{ service.title }}</h2>', '<script>var t = "{{name}}"; // lorem ipsum</script>']) assert.equal(await told(b), undefined, b);
});

test('a star rating a business gives itself in the code: told when visitors cannot see it', async () => {
  const own = (v) => ld({ '@type': 'Dentist', name: 'النور', address: 'خلدا', aggregateRating: { '@type': 'AggregateRating', ratingValue: v, reviewCount: 143 } }); const seen = async (body) => { const i = of(await auditOf({ '/': page({ head: own('4.7'), body }) }), 'self_rating'); return i && [i.sev, i.variant, i.vars.x]; };
  assert.deepEqual(await seen('<p>نص</p>'), ['low', undefined, '4.7 from 143 reviews']); assert.deepEqual(await seen('<p>تقييمنا على جوجل 4.7 من 5</p>'), ['info', 'seen', '4.7 from 143 reviews']); assert.deepEqual((await seen('<script src="https://elfsightcdn.com/platform.js"></script><div class="elfsight-app-1"></div>'))[1], 'seen', 'a box of another company shows the rating');
  assert.equal(of(await auditOf({ '/': page({ head: ld({ '@type': 'Product', name: 'فرشاة', aggregateRating: { ratingValue: 4.5, reviewCount: 3 } }) }) }), 'self_rating'), undefined, 'a product may have one');
});

test('pictures and files that are gone are told with the page that needs them; a refusal is not', async () => {
  const body = '<a href="/prices.pdf">الأسعار</a><img src="/room.jpg?v=1" alt="غرفة"><img src="/ok.jpg" alt="x"><img src="/shy.jpg" alt="y"><img src="https://other.example/x.jpg" alt="z">'; const jpg = { h: 'x', headers: { 'content-type': 'image/jpeg' } };
  const R = await auditOf({ '/a/': page({ title: 'زراعة', body, head: '<meta property="og:image" content="/share.png">' }), '/ok.jpg': jpg, '/shy.jpg': html('no', 403) }); const f = of(R, 'broken_files'); assert.deepEqual([f.sev, f.vars.x], ['low', 3]); assert.equal(f.examples[0], `${O}/prices.pdf  ←  ${O}/a/`); assert.equal(R.files.checked, 5);
  assert.equal(of(await auditOf({ '/a/': page({ title: 'زراعة', body: '<img src="/closed/x.jpg" alt="x">' }), '/robots.txt': robots('User-agent: *\nDisallow: /closed/') }), 'broken_files'), undefined, 'robots.txt is followed');
});

test('language tags Google cannot use: a page that does not name itself, two languages at one address', async () => {
  const tags = (ar, en) => `<link rel="alternate" hreflang="ar" href="${O}${ar}"><link rel="alternate" hreflang="en" href="${O}${en}">`; const wrong = async (f) => { const i = of(await auditOf(Object.fromEntries(['/', '/a/', '/b/', '/c/'].map((p) => [p, page({ title: 'صفحة ' + p, head: f(p) })]))), 'no_hreflang'); return i && i.variant; };
  assert.equal(await wrong(() => tags('/', '/en/')), 'wrong', 'the tags of the home page on every page'); assert.equal(await wrong((p) => tags(p, p)), 'wrong', 'one address for two languages'); assert.equal(await wrong((p) => tags(p, '/en' + p)), undefined); assert.equal(await wrong((p) => (p === '/a/' ? tags('/', '/en/') : '')), undefined, 'one page of four is no pattern');
});

test('second addresses of a page do not count again in the other findings; words inside Arabic sentences are no page names', async () => {
  const plain = (t, w) => page({ title: t, body: text(70, w) }).replace(/<h1>.*?<\/h1>/, ''); const about = plain('من نحن', 'خبر'); const R = await auditOf({ '/': page({ body: '<a href="/about">1</a> <a href="/about.html">2</a>' }), '/about': about, '/about.html': about }); assert.equal(of(R, 'address_twice').count, 1); assert.equal(of(R, 'h1_missing').count, 1);
  const soon = notTheSite({ status: 200, isHtml: true, body: '<title>عيادة قريبة منك</title><h1>عيادة قريباً من الدوار السابع</h1><p>زراعة الأسنان</p>', finalUrl: O + '/' }); assert.equal(soon, null, '«قريباً من» is a place, not "coming soon"');
  const blog = async (a) => !of(await auditOf({ '/': page({ body: a }) }), 'no_blog'); assert.deepEqual([await blog('<a href="/x">مدونة العيادة</a>'), await blog('<a href="/x">اقرأ مقالاتنا</a>'), await blog('<a href="/x">Our blog</a>'), await blog('<a href="/x">احجز موعدك</a>')], [true, true, true, false]);
});

// 25 Dec 2026: 17 of 28 clinic websites in Amman have more pages than one check reads. Read in the order of the sitemap, the check saw next to nothing of the second
// language on six of them, and on one 28 articles but none of the empty service pages.
test('more pages than one check reads: the languages and the kinds of pages take turns, main pages first', async () => {
  const at = (u, file) => groupOf(`https://x.example${u}`, file); const key = (u, file) => at(u, file).key;
  assert.deepEqual([key('/about/'), key('/ar/'), key('/ar/خدماتنا/'), key('/en/services/implants'), key('/ar-jo/services/implants/')], ['-|pages', 'ar|pages', 'ar|pages', 'en|folder services', 'ar|folder services']);
  assert.deepEqual([key('/blog/a/'), key('/blog/'), key('/ar/المدونة/x/'), key('/2026/05/a/'), key('/category/news/'), key('/blog/page/2/'), key('/page/about/')], ['-|series blog', '-|pages', 'ar|series المدونة', '-|series 2026', '-|lists', '-|lists', '-|folder page']);
  assert.deepEqual([key('/any-title/', 'https://x.example/post-sitemap.xml'), key('/any-title/', 'https://x.example/page-sitemap.xml'), key('/any-title/', 'https://x.example/product_cat-sitemap.xml'), key('/any-title/', 'https://x.example/postal-sitemap.xml')], ['-|series articles', '-|pages', '-|lists', '-|pages'], 'WordPress keeps articles at the first level and names them in a file of their own');
  assert.ok(at('/about/').weight > at('/services/x/').weight && at('/services/x/').weight > at('/blog/x/').weight && at('/blog/x/').weight > at('/tag/x/').weight); assert.equal(at('/ru/about/').weight, at('/ar/about/').weight / 2); assert.equal(key('not an address'), '-|pages');
  const T = createTurns(); const add = (n, f, first) => { for (let i = 1; i <= n; i++) T.add(`https://x.example${f(i)}`, first); }; add(60, (i) => `/post/article-${i}/`); add(20, (i) => `/page-${i}/`); add(20, (i) => `/ar/page-${i}/`); add(1, () => '/contact/', true); assert.equal(T.size, 101);
  const got = Array.from({ length: 29 }, () => T.next().slice('https://x.example'.length)); assert.equal(got[0], '/contact/'); const n = (re) => got.filter((x) => re.test(x)).length; assert.deepEqual([n(/^\/page-/), n(/^\/ar\//), n(/^\/post\//)], [12, 12, 4]); assert.ok(got.indexOf('/page-1/') < got.indexOf('/page-2/'), 'within a group the order stays'); assert.equal(T.size, 72); while (T.size) T.next(); assert.equal(T.next(), null);
  const old = createTurns({ turns: false }); for (const u of ['/a/', '/ar/b/', '/tag/c/']) old.add(`https://x.example${u}`); assert.equal(old.next(), 'https://x.example/a/'); assert.equal(old.next(), 'https://x.example/ar/b/', 'an old recording is played in the order it was made in');
  const text = `<p>${words(120)}</p>`; const routes = Object.fromEntries([['/', page({ body: `${text}<a href="/one/">واحد</a><a href="/contact/">اتصل بنا</a>` })], ['/one/', page({ title: 'واحد', body: `${text}<a href="/two/">اثنان</a>` })], ['/two/', page({ title: 'اثنان', body: `${text}<a href="/post/a1/">مقال</a>` })], ['/contact/', page({ title: 'اتصل بنا', body: `${text}<a href="tel:+96265000000">اتصل</a>` })],
    ...Array.from({ length: 30 }, (_, i) => [`/post/a${i}/`, page({ title: `مقال ${i}`, body: text })]), ...Array.from({ length: 10 }, (_, i) => [`/en/p${i}/`, page({ lang: 'en', title: `Page ${i}`, body: `<p>${'treatment of the knee in our clinic '.repeat(20)}</p>` })])]);
  routes['/sitemap.xml'] = { h: `<urlset>${[...Object.keys(routes)].sort((a, b) => /post/.test(b) - /post/.test(a)).map((u) => `<url><loc>${O}${u}</loc></url>`).join('')}</urlset>`, status: 200, headers: { 'content-type': 'application/xml' } };
  const R = await auditOf(routes, { maxPages: 16 }); const read = R.pages.map((p) => p.url.slice(O.length)); assert.equal(read[0], '/'); assert.ok(read.includes('/contact/') && read.includes('/two/')); assert.ok(read.filter((u) => /^\/en\//.test(u)).length >= 5 && read.filter((u) => /^\/post\//.test(u)).length <= 6, read.join(' ')); assert.equal(R.crawl.complete, false); assert.equal(R.crawl.turns, true);
  assert.deepEqual(['/', '/one/', '/two/'].map((u) => R.pages.find((p) => p.url === O + u).depth), [0, 1, 2], 'clicks from the home page, whatever was read first'); assert.equal(R.pages.find((p) => /\/en\/p/.test(p.url)).depth, null, 'only in the sitemap');
  const chain = Object.fromEntries(['/', '/n1/', '/n2/', '/n3/', '/n4/', '/n5/'].map((u, i, all) => [u, page({ title: `صفحة ${i}`, body: `${text}${all[i + 1] ? `<a href="${all[i + 1]}">التالي</a>` : ''}` })])); assert.equal(of(await auditOf(chain), 'deep_pages').count, 2); assert.equal(of(await auditOf(chain, { maxPages: 8 }), 'deep_pages'), undefined, 'a shorter way may lead over a page we did not read');
});

test('the contact page is read first, and without it nothing is called missing', async () => {
  const many = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`/s${i}/`, page({ title: `خدمة رقم ${i}` })])); const home = page({ body: Object.keys(many).map((p) => `<a href="${p}">x</a>`).join('') + '<a href="/contact-us/">اتصل بنا</a>' });
  const read = await auditOf({ '/': home, ...many, '/contact-us/': page({ title: 'اتصل بنا', body: '<a href="tel:065001234">x</a> <a href="https://wa.me/962790000000">w</a>' }) }, { maxPages: 5 }); assert.ok(read.pages.some((p) => p.url.endsWith('/contact-us/'))); assert.deepEqual(['no_tel', 'no_whatsapp', 'no_map'].map((id) => !!of(read, id)), [false, false, true]);
  const shut = await auditOf({ '/': home, ...many, '/contact-us/': html('no', 403) }); assert.deepEqual(['no_tel', 'no_whatsapp', 'no_map'].filter((id) => of(shut, id)), []);
});

test('robots.txt: closed on purpose, closed to this checker only, one bad moment, and counts that are not cut off', async () => {
  const closed = { '/': page({ body: ['results', 'bills', 'profile', 'visits'].map((x) => `<a href="/patients/${x}">x</a>`).join('') + '<a href="/?lightbox=a1">p</a>' }) }; assert.equal(of(await auditOf({ ...closed, '/robots.txt': robots('User-agent: *\nDisallow: /patients/\nDisallow: *?lightbox=') }), 'robots_blocks_pages'), undefined);
  const ours = await auditOf({ '/robots.txt': robots('User-agent: Googlebot\nAllow: /\n\nUser-agent: *\nDisallow: /') }); assert.deepEqual([ours.crawl.closedToUs, ours.coverage.known, ours.scores.overall], [3, false, null]); assert.ok(of(ours, 'pages_unchecked') && !of(ours, 'no_tel'));
  let n = 0; const moment = await auditOf({ '/robots.txt': () => (++n === 1 ? html('x', 502) : robots('User-agent: *\nAllow: /')) }); assert.equal(of(moment, 'robots_error'), undefined);
  const list = Array.from({ length: 70 }, (_, i) => `/item-${i}`); const shop = await auditOf({ '/robots.txt': robots('User-agent: *\nDisallow: /item-\nSitemap: https://clinic.example/sitemap.xml'), '/sitemap.xml': xml(['/', ...list]) }); assert.equal(of(shop, 'robots_blocks_pages').vars.x, 70);
  const script = (v) => `<script src="/closed/a.js?v=${v}"></script>`; const files = await auditOf({ '/': page({ head: script(1) }), '/a/': page({ title: 'أ', head: script(2) }), '/robots.txt': robots('User-agent: *\nDisallow: /closed/') }); assert.equal(of(files, 'resources_blocked').vars.x, 1, 'one file, two time stamps');
  const asked = new Set(); await auditOf({ '/': page({ body: '<a href="/patients/logout">x</a>' }), '/patients/logout': (m) => { asked.add(m); return html('x'); }, '/robots.txt': robots('User-agent: *\nDisallow: /patients/') }); assert.equal(asked.size, 0, 'the link check follows robots.txt too');
});

test('sitemaps: not needed when all pages are linked, empty, made for another address, or full of old addresses', async () => {
  assert.equal(level(await auditOf({}), 'sitemap_missing'), 'info'); const away = await auditOf({ '/sitemap.xml': { ...xml([]), h: '<?xml version="1.0"?><urlset><url><loc>https://staging.clinic.example/</loc></url></urlset>' } }); assert.deepEqual([level(away, 'sitemap_missing'), of(away, 'sitemap_missing').variant, of(away, 'sitemap_missing').vars.x], ['low', 'away', 'staging.clinic.example']);
  assert.equal(of(await auditOf({ '/sitemap.xml': xml([]) }), 'sitemap_missing').variant, 'empty'); const old = await auditOf({ '/old-a': { to: '/a/' }, '/old-b': { to: '/b/' }, '/sitemap.xml': xml(['/', '/old-a', '/old-b']) }); assert.equal(of(old, 'orphan_pages'), undefined, 'both lead to pages of the menu');
  const system = await auditOf({ '/author/admin/': page({ title: 'admin' }), '/thank-you/': page({ title: 'شكراً لتواصلك' }), '/sitemap.xml': xml(['/', '/author/admin/', '/thank-you/']) }); assert.equal(of(system, 'orphan_pages'), undefined);
});

test('links and hosts: https in the second step, a website on a subdomain, a switch that needs the last page, page 2 of a list', async () => {
  const H = 'http://clinic.example'; const two = await auditOf({}, { hosts: { [H + '/']: { h: '', status: 302, headers: { location: H + '/ar' } }, [H + '/ar']: { h: '', status: 301, headers: { location: O + '/' } } } }); assert.equal(of(two, 'http_no_redirect'), undefined); const never = await auditOf({}, { hosts: { [H + '/']: html(page()) } }); assert.ok(of(never, 'http_no_redirect'));
  const switcher = await auditOf({ '/': page({ body: '<a href="/SetLanguage/ar">ع</a> <a href="/SetCountry/jordan">الأردن</a>' }), '/SetLanguage/ar': html('x', 500), '/SetCountry/jordan': html('x', 500) }); assert.deepEqual([of(switcher, 'pages_error'), of(switcher, 'broken_links')], [undefined, undefined]);
  const hops = await auditOf({ '/': page({ body: '<a href="/x1/">1</a> <a href="/x2/">2</a>' }), '/x1/': { to: '/a/' }, '/x2/': { to: '/b/' } }); assert.equal(of(hops, 'redirect_links').examples.length, 2, 'the links are named'); assert.equal(of(await auditOf({ '/news/?pg=2': page({ title: 'أخبار' }), '/news/': page({ title: 'أخبار', body: '<a href="/news/?pg=2">2</a>' }), '/': page({ body: '<a href="/news/">x</a>' }) }), 'title_duplicate'), undefined);
  const dead = await auditOf({ '/': page({ body: '<a href="/offers">x</a>' }), '/sitemap.xml': xml(['/', '/offers/']) }); assert.deepEqual([of(dead, 'pages_error'), of(dead, 'broken_links').count], [undefined, 1], 'one dead page, told once');
});

test('canonical: a tag with the www address that redirects back is a small slip', async () => {
  const w = 'https://www.clinic.example/'; const hosts = { [w]: { h: '', status: 301, headers: { location: O + '/' } } };
  const R = await auditOf({ '/': page({ canonical: w }), '/a/': page({ title: 'زراعة', canonical: w + 'a/' }) }, { hosts }); assert.deepEqual([level(R, 'canonical_redirect'), of(R, 'canonical_redirect').count], ['low', 2]); assert.match(of(R, 'canonical_redirect').en, /www\.clinic\.example, which redirects to clinic\.example/); assert.equal(of(R, 'canonical_cross'), undefined);
});

test('canonical: a copy for tests, http, an address that is gone, two tags, and one frame around all pages', async () => {
  const four = (canon, more = {}) => Object.fromEntries([['/', 'عيادة النور', 'نور'], ['/a/', 'زراعة الأسنان', 'زرع'], ['/b/', 'تقويم الأسنان', 'قوم'], ['/c/', 'تبييض الأسنان', 'بيض']].map(([p, t, w]) => [p, page({ title: t, body: text(60, w), canonical: canon(p), ...more })]));
  const test1 = await auditOf(four((p) => 'https://staging.clinic.example' + p)); assert.deepEqual([level(test1, 'canonical_cross'), of(test1, 'canonical_cross').variant, of(test1, 'canonical_cross').count], ['high', 'sub', 4]); assert.match(of(test1, 'canonical_cross').en, /stand at staging\.clinic\.example, not at clinic\.example/); assert.equal(of(test1, 'canonical_redirect'), undefined);
  assert.equal(level(await auditOf(four((p) => 'https://web.clinic.example' + p)), 'canonical_cross'), 'medium', 'every page, another part of the address'); assert.equal(of(await auditOf(four((p) => (p === '/a/' ? 'https://ar.clinic.example/a/' : O + p))), 'canonical_cross'), undefined, 'one page');
  const plain = await auditOf(four((p) => 'http://clinic.example' + p)); assert.deepEqual([level(plain, 'canonical_redirect'), of(plain, 'canonical_redirect').vars.x], ['low', 'http://clinic.example']);
  const gone = await auditOf(four((p) => O + '/old' + p)); assert.deepEqual([level(gone, 'canonical_other'), of(gone, 'canonical_other').variant, of(gone, 'canonical_other').count], ['medium', 'dead', 4]); assert.match(of(gone, 'canonical_other').en, /does not open \(https:\/\/clinic\.example\/old\/\)/);
  const two = await auditOf(four((p) => O + p, { head: '<link rel="canonical" href="https://old-domain.example/x">' })); assert.deepEqual([level(two, 'canonical_missing'), of(two, 'canonical_missing').variant], ['low', 'two']); const same = await auditOf(four((p) => O + p, { head: '' })); assert.equal(of(same, 'canonical_missing'), undefined);
  // header.php of a hand-written website: one title, one tag for all pages, and more text around a page than on it.
  const around = text(200, 'اطار'); const frame = await auditOf(Object.fromEntries([['/', 'نور'], ['/a/', 'زرع'], ['/b/', 'قوم'], ['/c/', 'بيض']].map(([p, w]) => [p, page({ body: around + text(30, w), canonical: O + '/' })]))); assert.deepEqual([level(frame, 'canonical_other'), of(frame, 'canonical_other').count, level(frame, 'title_duplicate')], ['high', 3, 'high']);
  assert.equal(of(frame, 'address_twice'), undefined);
  const both = await auditOf(Object.fromEntries(['/', '/a/', '/b/', '/c/', '/en/', '/en/a/', '/en/b/', '/en/c/'].map((p, i) => [p, page({ title: i < 4 ? 'عيادة النور' : 'Nour Clinic', lang: i < 4 ? 'ar' : 'en', body: (i ? '' : '<a href="/en/">EN</a>') + (i === 4 ? '<a href="/en/a/">1</a><a href="/en/b/">2</a><a href="/en/c/">3</a>' : '') + text(40, 'كلم' + 'ابتثجحخد'[i]) })]))); assert.equal(level(both, 'title_duplicate'), 'high', 'one title for each language');
});

test('one page at two addresses: not a renamed page, not photos and videos with one title, not a translation that is missing, not what the canonical tag settles', async () => {
  const renamed = await auditOf({ '/': page({ body: '<a href="/old/">x</a> <a href="/new/">y</a>' }), '/old/': { to: '/new/' }, '/new/': page({ title: 'زراعة الأسنان بالتفصيل', body: text(80, 'زرع') }) }); assert.equal(of(renamed, 'address_twice'), undefined); assert.equal(renamed.pages.filter((p) => p.title === 'زراعة الأسنان بالتفصيل').length, 1);
  const pics = (k) => Array.from({ length: 6 }, (_, i) => `<img src="/${k}/${i}.jpg" alt="" width="9" height="9">`).join(''); const bar = text(90, 'عنوان'); const shot = (k) => page({ body: bar + pics(k) });
  const photos = await auditOf({ '/': page({ body: bar + text(60, 'نور') }), '/a/': shot('a'), '/b/': shot('b'), '/c/': shot('c') }); assert.equal(of(photos, 'address_twice'), undefined); const twice = await auditOf({ '/': page({ body: bar + text(60, 'نور') }), '/a/': shot('a'), '/b/': shot('a'), '/c/': page({ title: 'من نحن', body: bar + text(60, 'نحن') }) }); assert.equal(of(twice, 'address_twice').count, 1, 'the same photos at two addresses');
  const en = english(90); const library = await auditOf({ '/': page({ body: '<a href="/library/">1</a> <a href="/library-ar/">2</a>' }), '/library/': page({ title: 'Library', lang: 'en', body: en }), '/library-ar/': page({ title: 'Library', lang: 'en', body: en }) }); assert.equal(of(library, 'address_twice'), undefined);
  const home = page({ body: '<a href="/?lang=ar">العربية</a>' + text(80), canonical: O + '/' }); const button = await auditOf({ '/': home, '/?lang=ar': home }); assert.deepEqual([of(button, 'address_twice'), of(button, 'title_duplicate')], [undefined, undefined]);
});

test('one page at two addresses: told once, not as copied titles or unlinked pages', async () => {
  const about = page({ title: 'عن العيادة والطبيب', body: text(90, 'خبر') });
  const R = await auditOf({ '/': page({ body: '<a href="/about">من نحن</a>' }), '/about': about, '/about.html': about, '/sitemap.xml': xml(['/', '/a/', '/b/', '/c/', '/about.html']) });
  assert.deepEqual([level(R, 'address_twice'), of(R, 'address_twice').count], ['low', 1]); assert.match(of(R, 'address_twice').examples[0], /about.* = .*about/); assert.equal(of(R, 'title_duplicate'), undefined); assert.equal(of(R, 'desc_duplicate'), undefined); assert.equal(of(R, 'orphan_pages'), undefined);
  // Two pages of the same kind with other words are two pages.
  const two = await auditOf({ '/a/': page({ title: 'فرع عمّان', body: text(90, 'عبد') }), '/b/': page({ title: 'فرع عمّان', body: text(90, 'خلد') }) }); assert.equal(of(two, 'address_twice'), undefined); assert.equal(level(two, 'title_duplicate'), 'medium');
});

test('robots.txt that closes pages the website shows: by how many, and not for shop or login pages', async () => {
  const list = xml(['/', '/a/', '/b/', '/c/']);
  const listed = await auditOf({ '/robots.txt': robots('User-agent: *\nDisallow: /a/\nSitemap: https://clinic.example/sitemap.xml'), '/sitemap.xml': list }); assert.deepEqual([level(listed, 'robots_blocks_pages'), of(listed, 'robots_blocks_pages').count], ['high', 1]);
  const most = await auditOf({ '/robots.txt': robots('User-agent: *\nDisallow: /a/\nDisallow: /b/\nDisallow: /c/\nSitemap: https://clinic.example/sitemap.xml'), '/sitemap.xml': list }); assert.equal(level(most, 'robots_blocks_pages'), 'critical');
  const one = { '/': page({ body: '<a href="/book/">x</a>' }).replace(/<nav>.*?<\/nav>/, '') }; assert.equal(level(await auditOf({ ...one, '/robots.txt': robots('User-agent: *\nAllow: /$\nDisallow: /') }), 'robots_blocks_pages'), 'critical', 'everything but the home page is closed'); assert.equal(of(await auditOf({ ...one, '/robots.txt': robots('User-agent: *\nDisallow: /book/') }), 'robots_blocks_pages'), undefined, 'one closed page can be on purpose');
  const shop = await auditOf({ '/': page({ body: '<a href="/cart/">x</a> <a href="/my-account/">y</a> <a href="/privacy-policy/">z</a> <a href="/a/?add-to-cart=3">w</a>' }), '/robots.txt': robots('User-agent: *\nDisallow: /cart/\nDisallow: /my-account/\nDisallow: /privacy-policy/\nDisallow: /*add-to-cart') }); assert.equal(of(shop, 'robots_blocks_pages'), undefined);
});

test('noindex: every tag and header counts, for Google only, and legal pages and tag lists may be closed', async () => {
  const closed = async (h) => { const R = await auditOf({ '/a/': h }); return !!of(R, 'noindex'); }; const p = (head) => page({ title: 'زراعة الأسنان', head });
  assert.equal(await closed(p('<meta name="robots" content="index,follow"><meta name="robots" content="noindex">')), true, 'a second tag'); assert.equal(await closed(p('<META NAME="ROBOTS" CONTENT="NONE">')), true); assert.equal(await closed(p('<meta name="googlebot" content="noindex">')), true);
  assert.equal(await closed(html(p(''), 200, { 'x-robots-tag': 'noindex' })), true); assert.equal(await closed(html(p(''), 200, { 'x-robots-tag': 'googlebot: noindex' })), true); assert.equal(await closed(html(p(''), 200, { 'x-robots-tag': 'otherbot: noindex, nofollow' })), false); assert.equal(await closed(html(p(''), 200, { 'x-robots-tag': 'max-snippet: 50, max-image-preview: large' })), false);
  assert.equal(await closed(p('<meta name="robots" content="noindexed-pages-are-fine">')), false);
  const no = '<meta name="robots" content="noindex">'; const usual = { '/': page({ body: '<a href="/privacy-policy/">1</a> <a href="/terms/">2</a> <a href="/tag/teeth/">3</a> <a href="/category/news/">4</a> <a href="/author/dr/">5</a>' }) }; for (const x of ['/privacy-policy/', '/terms/', '/tag/teeth/', '/category/news/', '/author/dr/']) usual[x] = page({ title: 'صفحة ' + x, head: no });
  const legal = await auditOf({ ...usual, '/sitemap.xml': xml(['/', '/a/', '/b/', '/c/', '/privacy-policy/', '/tag/teeth/']) }); assert.deepEqual([level(legal, 'noindex'), of(legal, 'noindex').count], ['info', 5]);
  const services = await auditOf({ '/a/': p(no), '/b/': page({ title: 'تقويم', head: no }), '/c/': page({ title: 'تبييض', head: no }) }); assert.deepEqual([level(services, 'noindex'), of(services, 'noindex').variant], ['critical', 'main'], 'three of four main pages');
});

test('noindex: a page of the main menu is a mistake, one linked from the home page a question worth points', async () => {
  const no = page({ title: 'تصحيح النظر بالليزك', head: '<meta name="robots" content="noindex">' }); const inMenu = await auditOf({ '/a/': no }); assert.deepEqual([level(inMenu, 'noindex'), of(inMenu, 'noindex').variant], ['high', 'menu']);
  const near = await auditOf({ '/': page({ body: '<a href="/lasik/">الليزك</a>' }), '/lasik/': no }); assert.deepEqual([level(near, 'noindex'), of(near, 'noindex').variant], ['medium', 'home']);
  const deep = await auditOf({ '/a/': page({ title: 'زراعة', body: '<a href="/lasik/">x</a>' }), '/lasik/': no }); assert.equal(level(deep, 'noindex'), 'info');
});

test('robots.txt that names a sitemap which is not there: the address is told', async () => {
  const R = await auditOf({ '/robots.txt': robots('User-agent: *\nSitemap: https://clinic.example/old.xml') }); assert.equal(of(R, 'sitemap_missing').variant, 'named'); assert.match(of(R, 'sitemap_missing').en, /does not open \(https:\/\/clinic\.example\/old\.xml\)/);
  const other = await auditOf({ '/robots.txt': robots('User-agent: *\nSitemap: https://clinic.example/old.xml'), '/sitemap.xml': xml(['/', '/a/']) }); assert.equal(of(other, 'sitemap_missing'), undefined); assert.equal(of(other, 'sitemap_not_in_robots').variant, 'wrong');
  const shy = await auditOf({ '/robots.txt': robots('User-agent: *\nSitemap: https://clinic.example/map.xml'), '/map.xml': html('no', 403) }); assert.equal(of(shy, 'sitemap_missing').variant, undefined, 'a refusal proves nothing');
});

test('a website JavaScript builds from an outline: nothing is called missing', async () => {
  const outline = (t, more = '') => `<!doctype html><html lang="en"><head><title>${t}</title><script type="module" src="/assets/index-B5Qml.js"></script></head><body><div id="root"><main><nav><a href="/">Home</a> <a href="/about">About</a> <a href="/blog/1">Blog</a> <a href="/contact">Contact</a></nav><h1>${t}</h1><p>Expert dental care in Amman.</p>${more}</main></div></body></html>`;
  const site = { '/': outline('Dental clinic in Amman'), '/about': outline('About the clinic'), '/contact': outline('Contact the clinic'), '/blog/1': outline('Sensitive teeth', english(260)) }; const R = await auditOf(site);
  assert.deepEqual([level(R, 'js_only'), of(R, 'js_only').variant, R.coverage.known, R.scores.overall], ['medium', 'outline', false, null]); assert.deepEqual(['no_whatsapp', 'no_tel', 'no_map', 'no_faq', 'no_entity_schema', 'thin_content', 'geo_no_date'].filter((id) => of(R, id)), []);
  // The same program behind pages the server sends complete (Next.js, Nuxt): judged like any other website.
  const full = Object.fromEntries(Object.entries(site).map(([k, v]) => [k, v.replace('</main>', english(300) + '</main>')])); const F = await auditOf(full); assert.equal(of(F, 'js_only'), undefined); assert.ok(F.scores.overall > 0 && of(F, 'no_whatsapp'));
});

test('business markup: several blocks for one business, and a block with a slip', async () => {
  const one = ld({ '@type': ['Dentist', 'Organization'], '@id': '#o', name: 'AbuNour Dental Center', openingHours: ['Mo-Su 09:00-17:00'] }); const two = ld({ '@type': 'Dentist', name: 'Abunour  dental center', address: 'Zahran St', telephone: '+96265001234' });
  const R = await auditOf({ '/': page({ head: one }), '/a/': page({ title: 'زراعة', head: two }) }); assert.match(of(R, 'schema_incomplete').en, /missing: geo$/);
  const slip = '<script type="application/ld+json">{"@type":"MedicalClinic","name":"عيادة النور","address":"خلدا","telephone":"+96265001234","openingHours":"Sa-Th 09:00-19:00","geo":{"latitude":31,"longitude":35},"sameAs":["https://facebook.com/x",],}</script>'; const S = await auditOf({ '/': page({ head: slip }) });
  assert.equal(level(S, 'schema_errors'), 'low'); assert.deepEqual(['no_entity_schema', 'org_not_local', 'schema_incomplete', 'no_sameas'].filter((id) => of(S, id)), [], 'the error is told once');
});

test('business markup: the doctor and the clinic as two entries of one place; another branch stays another one', async () => {
  const at = { '@type': 'PostalAddress', streetAddress: 'Mecca Street 12, Complex 5', addressLocality: 'Amman' }; const geo = { '@type': 'GeoCoordinates', latitude: 31.96, longitude: 35.93 }; const hours = { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Sunday', opens: '09:00', closes: '17:00' };
  const doctor = { '@type': 'Physician', name: 'Dr. Lina Haddad', url: O, telephone: '+962-79-000-0001', address: at, geo, sameAs: ['https://facebook.com/x'] }; const clinic = { '@type': 'MedicalClinic', name: 'Haddad Skin Clinic', url: O, telephone: '00962 79 000 0001', address: { ...at, streetAddress: 'Mecca St.' }, geo, openingHoursSpecification: hours };
  const both = (b) => auditOf({ '/': page({ head: ld(doctor) + ld(b) }) }); assert.equal(of(await both(clinic), 'schema_incomplete'), undefined, 'the same phone number');
  assert.equal(of(await both({ ...clinic, telephone: '+962 6 500 0002', address: at }), 'schema_incomplete'), undefined, 'the same street'); assert.match(of(await both({ ...clinic, telephone: '+962 6 500 0002' }), 'schema_incomplete').en, /missing: openingHours$/);
});

test('business markup: an organisation in a review, a school or a membership is not the business; microdata beside other markup is', async () => {
  const review = ld({ '@type': 'Review', author: { '@type': 'Organization', name: 'Patients group' }, reviewBody: 'x' }); const doctor = ld({ '@type': 'Person', name: 'د. ليلى', alumniOf: { '@type': 'EducationalOrganization', name: 'University of Jordan' } });
  assert.equal(level(await auditOf({ '/a/': page({ title: 'زراعة', head: review + doctor }) }), 'no_entity_schema'), 'low'); const micro = await auditOf({ '/': page({ head: ld({ '@type': 'WebSite', name: 'x' }), body: '<div itemscope itemtype="https://schema.org/Dentist"><span itemprop="name">النور</span></div>' }) }); assert.equal(of(micro, 'no_entity_schema'), undefined); assert.equal(of(micro, 'org_not_local'), undefined);
});

test('unlinked pages: a blog overview that JavaScript fills says nothing about its articles, a leftover shop page is still told', async () => {
  const map = xml(['/', '/a/', '/b/', '/c/', '/blog-list', '/post-one', '/post-two', '/wooden-chair']); const nav = page({ body: '<a href="/blog-list">المدونة</a>' }); const pages = { '/': nav, '/blog-list': page({ title: 'المدونة' }), '/post-one': page({ title: 'ألم الظهر', body: text(200, 'ظهر') }), '/post-two': page({ title: 'ألم الركبة', body: text(200, 'ركب') }), '/wooden-chair': page({ title: 'Wooden chair', body: '<p>كرسي خشبي</p>' }), '/sitemap.xml': map };
  assert.deepEqual(of(await auditOf(pages), 'orphan_pages').examples, [O + '/wooden-chair']); const listed = await auditOf({ ...pages, '/blog-list': page({ title: 'المدونة', body: '<a href="/post-one">1</a>' }) }); assert.deepEqual(of(listed, 'orphan_pages').examples, [O + '/post-two', O + '/wooden-chair']);
});

test('a hacked website: one hidden link to a pill shop, a casino page, never a specialist or a page about a medicine', async () => {
  const real = ["<marquee style='position: absolute; width: 0px;'><a href=\"https://www.creative.example/lyrica-online/\">get lyrica online</a></marquee>", '<div style="position:absolute;left:-8985px;">clonazepam pharmacy <a href="https://www.psychcare.example/care-with-clonazepam-online/">https://www.psychcare.example/care-with-clonazepam-online/</a></div>', '<div name="difgjkqrth" style="height: 0px;width: 0px;overflow:hidden;"><a title="isotretinoin" href="https://www.keloid.example/accutane-isotretinoin/">https://www.keloid.example/accutane-isotretinoin/</a></div>'];
  for (const x of real) { const R = await auditOf({ '/a/': page({ title: 'تقويم الأسنان', body: `<p>${words(60)}</p>${x}` }) }); assert.deepEqual([level(R, 'hacked'), of(R, 'hacked').examples, of(R, 'geo_hidden_links')], ['critical', [O + '/a/'], undefined], x); assert.match(of(R, 'hacked').en, /\((creative|psychcare|keloid)\.example\)/); assert.ok(R.scores.overall <= 40); }
  const plain = await auditOf({ '/a/': page({ title: 'تقويم', body: '<a href="https://bet.example/">best online casino</a>' }) }); assert.equal(level(plain, 'hacked'), 'critical'); assert.equal(level(await auditOf({ '/a/': page({ title: 'Online casino bonus 2026' }) }), 'hacked'), 'critical'); assert.equal(level(await auditOf({ '/a/': page({ title: '激安ブランドバッグ コピー' }) }), 'hacked'), 'critical');
  const fine = ['<div style="display:none"><h3>المصادر</h3><a href="https://www.drugs.com/xanax.html">Xanax</a> <a href="https://www.nhs.uk/medicines/diazepam/">Diazepam</a> <a href="https://medlineplus.gov/druginfo/meds/a684001.html">Alprazolam</a></div>', '<p>The only board certified specialist in Jordan. <a href="https://board.example/specialist/">Specialist register</a></p>', '<p>Isotretinoin for acne: <a href="https://drugs.example/isotretinoin.html">read about isotretinoin</a></p>', '<a style="position:absolute;left:-9999px" href="#content">Skip to content</a>', '<div style="position:absolute;left:-9999px"><a href="https://facebook.com/x">Facebook</a></div>', '<nav style="left:-320px"><a href="https://booking.example/clinic">Book online</a><a href="/a/">أ</a></nav>'];
  for (const x of fine) { const R = await auditOf({ '/a/': page({ title: 'علاج حب الشباب', body: `<p>${words(60)}</p>${x}` }) }); assert.deepEqual([of(R, 'hacked'), of(R, 'geo_hidden_links')], [undefined, undefined], x); }
  // Another hidden link to a stranger's website is spam too, but no proof of a hack.
  assert.equal(level(await auditOf({ '/a/': page({ title: 'تقويم', body: `<p>${words(60)}</p><div style="position:absolute;top:-5000px"><a href="https://themes.example/">free themes</a></div>` }) }), 'geo_hidden_links'), 'high'); assert.equal(level(await auditOf({ '/a/': page({ title: 'تقويم', head: '<style>.qx{position:absolute;left:-7000px}</style>', body: `<p>${words(60)}</p><p class="qx"><a href="https://themes.example/">free themes</a></p>` }) }), 'geo_hidden_links'), 'high');
});

test('phone numbers come from what visitors read, not from scripts', async () => {
  const R = await auditOf({ '/': page({ body: '<p>اتصل على 0791234567 أو 065001234</p><script>var a=[1764390532,1761463510,1762233481,1762512671,"0796661234"];</script>' }) }); assert.equal(R.stats.phones.length, 2); assert.equal(of(R, 'phones_many'), undefined);
});

test('articles: a page of the main menu or a WordPress page is none, although a plug-in says so', async () => {
  const art = (t, more = {}) => page({ title: t, head: ld({ '@type': 'Article', headline: t }), body: text(320, 'علم'), ...more }); const none = (R) => ['no_author', 'geo_no_date'].filter((id) => of(R, id)).length;
  assert.equal(none(await auditOf({ '/a/': art('فعاليات المركز') })), 0, 'linked in the menu'); assert.equal(none(await auditOf({ '/': page({ body: '<a href="/x/">x</a>' }), '/x/': art('تأمين').replace('<body>', '<body class="page-template page page-id-37">') })), 0); assert.equal(none(await auditOf({ '/': page({ body: '<a href="/x/">x</a>' }), '/x/': art('كيف أعتني بأسناني') })), 2);
  const list = page({ title: 'أبحاث', head: ld({ '@type': 'CollectionPage', about: { '@type': 'MedicalScholarlyArticle', headline: 'x' } }), body: text(320, 'علم') }); assert.equal(none(await auditOf({ '/': page({ body: '<a href="/x/">x</a>' }), '/x/': list })), 0);
});

test('links are read from the <base> address, and http links of an https website are hops', async () => {
  const based = await auditOf({ '/': `<!doctype html><html lang="ar"><head><base href="${O}/site/"><title>عيادة النور في عمّان</title></head><body><a href="one.html">1</a> <a href="two.html">2</a> <a href="/a/">a</a>${text(60)}</body></html>`, '/site/one.html': page({ title: 'واحد من الخدمات' }), '/site/two.html': page({ title: 'اثنان من الخدمات' }) }); assert.ok(based.pages.some((p) => p.url === O + '/site/one.html' && p.status === 200)); assert.equal(of(based, 'broken_links'), undefined);
  const plain = O.replace('https', 'http'); const R = await auditOf({ '/': page({ body: `<a href="${plain}/a/">1</a> <a href="${plain}/b/">2</a>` }) }); assert.deepEqual([level(R, 'redirect_links'), of(R, 'redirect_links').count], ['low', 2]);
});

test('insecure files: not when the browser is told to ask over https, and not for the copy without JavaScript', async () => {
  const bad = '<script src="http://cdn.example/x.js"></script>'; assert.equal(level(await auditOf({ '/a/': page({ title: 'زراعة', body: bad }) }), 'mixed_content'), 'medium');
  const csp = 'upgrade-insecure-requests'; assert.equal(of(await auditOf({ '/a/': page({ title: 'زراعة', body: bad, head: `<meta http-equiv="Content-Security-Policy" content="${csp}">` }) }), 'mixed_content'), undefined); assert.equal(of(await auditOf({ '/a/': html(page({ title: 'زراعة', body: bad }), 200, { 'content-security-policy': csp }) }), 'mixed_content'), undefined);
  assert.equal(level(await auditOf({ '/a/': page({ title: 'زراعة', head: '<style>@import url("http://fonts.example/a.css");</style>' }) }), 'mixed_content'), 'medium');
  assert.equal(of(await auditOf({ '/a/': page({ title: 'زراعة', body: '<noscript><img src="http://pixel.example/1.gif"></noscript>' }) }), 'mixed_content'), undefined);
});

test('images without alt: a logo on every page is one image', async () => {
  const logo = '<img src="/logo.png">'; const R = await auditOf({ '/': page({ body: logo }), '/a/': page({ title: 'زراعة', body: logo + '<img src="/x.jpg">' }), '/b/': page({ title: 'تقويم', body: logo }), '/c/': page({ title: 'تبييض', body: logo + '<img data-src="/y.jpg" src="data:,">' }) });
  assert.match(of(R, 'img_alt').en, /at least 3$/); assert.match(of(R, 'img_alt').ar, /3 على الأقل$/); assert.equal(R.stats.imagesNoAlt, 3); assert.equal(of(R, 'img_alt').count, 4, 'four pages');
});

test('contact: a button that only shares the page is no WhatsApp contact', async () => {
  const share = await auditOf({ '/': page({ body: '<a href="https://api.whatsapp.com/send?text=clinic">شارك</a> <a href="https://wa.me/?text=x">شارك</a>' }) }); assert.ok(of(share, 'no_whatsapp'));
  for (const a of ['https://wa.me/962791234567', 'https://api.whatsapp.com/send?phone=962791234567&text=hi', 'https://wa.link/ab12cd', 'whatsapp://send?phone=962791234567']) assert.equal(of(await auditOf({ '/': page({ body: `<a href="${a}">واتساب</a>` }) }), 'no_whatsapp'), undefined, a);
});

test('sitemap: the usual address when robots.txt names one that is gone, short addresses and packed files', async () => {
  const gone = await auditOf({ '/robots.txt': robots('User-agent: *\nAllow: /\nSitemap: https://clinic.example/old-map.xml'), '/sitemap.xml': xml(['/', '/a/']) }); assert.equal(gone.sitemap.found, true); assert.equal(level(gone, 'sitemap_not_in_robots'), 'low'); assert.equal(of(gone, 'sitemap_missing'), undefined);
  const short = await auditOf({ '/robots.txt': robots('User-agent: *\nSitemap: /map.xml'), '/map.xml': xml(['/', '/a/']) }); assert.equal(short.sitemap.found, true); assert.equal(of(short, 'sitemap_not_in_robots'), undefined);
  const packed = await auditOf({ '/robots.txt': robots('Sitemap: https://clinic.example/sitemap.xml.gz'), '/sitemap.xml.gz': { h: gzipSync(xml(['/', '/a/', '/b/']).h), headers: { 'content-type': 'application/x-gzip' } } }); assert.deepEqual([packed.sitemap.found, packed.sitemap.urls], [true, 3]);
});

test('business markup: the most complete block counts, and the parts may stand apart', async () => {
  const full = { '@type': 'Dentist', '@id': '#c', name: 'عيادة النور', telephone: '+96265001234', address: { '@type': 'PostalAddress', addressLocality: 'عمّان' }, openingHours: 'Mo-Th 09:00-17:00', geo: { '@type': 'GeoCoordinates', latitude: 31.9, longitude: 35.9 }, sameAs: ['https://facebook.com/x'] };
  const R = await auditOf({ '/': page({ head: ld({ '@type': 'Review', itemReviewed: { '@type': 'MedicalBusiness', name: 'عيادة النور' } }) }), '/a/': page({ title: 'زراعة', head: ld(full) }) }); assert.equal(of(R, 'schema_incomplete'), undefined); assert.deepEqual([R.entity.address, R.entity.hours], [true, true]);
  const apart = await auditOf({ '/': page({ head: ld({ '@graph': [{ '@type': 'MedicalClinic', '@id': '#c', name: 'النور' }, { '@type': 'MedicalClinic', '@id': '#c', address: 'خلدا', telephone: '+96265001234' }] }) }) }); assert.deepEqual([apart.entity.named, apart.entity.address, apart.entity.telephone], [true, true, true]);
  const place = await auditOf({ '/': page({ head: ld({ '@type': 'Physician', name: 'د. ليلى', location: { '@type': 'Place', address: 'عبدون', telephone: '+96265001234' } }) }) }); assert.equal(place.entity.address, true); assert.equal(level(place, 'schema_incomplete'), 'info', 'only hours and map position are missing');
});

test('articles: "Article" on every page proves nothing, a list of articles is no article', async () => {
  const art = (t, type = 'Article') => page({ title: t, head: ld({ '@type': type, headline: t }), body: text(320, 'علم') }); const about = (R) => ['no_author', 'geo_no_date', 'geo_no_sources'].map((id) => (of(R, id) || { count: 0 }).count);
  const plugin = await auditOf({ '/': art('عيادة النور في عمّان'), '/a/': art('زراعة الأسنان'), '/b/': art('تقويم الأسنان') }); assert.deepEqual(about(plugin), [0, 0, 0]);
  const post = await auditOf({ '/a/': art('كيف أعتني بأسناني', 'BlogPosting') }); assert.deepEqual(about(post), [1, 1, 1]); assert.equal(level(post, 'no_author'), 'low');
  const cards = Array.from({ length: 6 }, (_, i) => `<h2><a href="/blog/p${i}/">مقال ${i}</a></h2><p>${words(60, 'سطر')}</p>`).join(''); const posts = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`/blog/p${i}/`, page({ title: `مقال ${i} عن الأسنان`, body: text(320, 'فقر') })]));
  const blog = await auditOf({ '/': page({ body: '<a href="/blog/">المدونة</a>' }), '/blog/': page({ title: 'المدونة', body: cards }), ...posts }); assert.deepEqual(about(blog), [6, 6, 6], 'the six posts, not the list'); assert.equal(of(blog, 'no_blog'), undefined);
});

test('who is behind the website: one finding for the website, and a doctor named in a title is an answer', async () => {
  const bare = { '/': page({ title: 'زراعة الأسنان في عمّان', body: text(200) }), '/a/': page({ title: 'تقويم الأسنان', body: text(200, 'قوم') }), '/b/': page({ title: 'تبييض', body: text(200, 'بيض') }), '/c/': page({ title: 'جسور', body: text(200, 'جسر') }) };
  const R = await auditOf(bare); assert.deepEqual([level(R, 'geo_no_author'), of(R, 'geo_no_author').scope], ['low', 'site']);
  for (const own of [page({ title: 'عيادة الدكتورة ليلى', body: text(200) }), page({ title: 'زراعة', body: '<h2>د. سامي الخطيب</h2>' + text(200) }), page({ title: 'زراعة', body: '<a href="/our-team/">الفريق الطبي</a>' + text(200) })]) assert.equal(of(await auditOf({ ...bare, '/': own, '/our-team/': page({ title: 'الفريق' }) }), 'geo_no_author'), undefined);
});

test('two languages: pairs are found in ?lang= addresses, and tags in the sitemap count', async () => {
  const ar = page({ body: '<a href="/?lang=en">EN</a>' + text(120) }); const en = page({ title: 'Nour dental clinic Amman', lang: 'en', body: english(200) }); assert.equal(level(await auditOf({ '/': ar, '/?lang=en': en }), 'no_hreflang'), 'low');
  const map = { ...xml(['/']), h: `<?xml version="1.0"?><urlset xmlns:xhtml="http://www.w3.org/1999/xhtml"><url><loc>${O}/</loc><xhtml:link rel="alternate" hreflang="en" href="${O}/?lang=en"/></url></urlset>` }; assert.equal(of(await auditOf({ '/': ar, '/?lang=en': en, '/sitemap.xml': map }), 'no_hreflang'), undefined);
});

test('two languages: a pair is also what the language button of each page says, one that only leads to the home page is none', async () => {
  const ar = (t, to, more) => page({ title: t, body: `<a href="${to}">English</a>${text(120, more)}` }); const en = (t, to) => page({ title: t, lang: 'en', body: `<a href="${to}">عربي</a>${english(200)}` });
  assert.equal(level(await auditOf({ '/a/': ar('زراعة الأسنان', '/dental-implants/', 'زرع'), '/dental-implants/': en('Dental implants', '/a/') }), 'no_hreflang'), 'low'); assert.equal(of(await auditOf({ '/a/': ar('زراعة الأسنان', '/dental-implants/', 'زرع'), '/dental-implants/': en('Dental implants', '/') }), 'no_hreflang'), undefined);
  const own = { '@type': 'Dentist', name: 'النور', address: 'خلدا', telephone: '065001234' }; assert.equal(level(await auditOf({ '/': page({ head: ld({ ...own, sameAs: [O + '/'] }) }) }), 'no_sameas'), 'info', 'a link to the website itself is no profile');
});

test('phones: a page drawn for a wide screen is as bad as a page without the tag', async () => {
  const vp = (v) => page({ title: 'زراعة' }).replace(/<meta name="viewport"[^>]*>/, v ? `<meta name="viewport" content="${v}">` : ''); const run = async (v) => of(await auditOf({ '/a/': vp(v) }), 'no_viewport');
  assert.equal((await run('')).sev, 'high'); assert.equal((await run('width=1200')).variant, 'fixed'); assert.equal(await run('width=device-width, initial-scale=1'), undefined); assert.equal(await run('initial-scale=1.0'), undefined); assert.equal(await run('width=device-width, minimum-scale=1'), undefined);
});

test('a website whose pages mostly do not open: critical, and told once', async () => {
  const body = Array.from({ length: 8 }, (_, i) => `<a href="/gone${i}/">${i}</a>`).join(' '); const R = await auditOf({ '/': page({ body }) }); assert.deepEqual([level(R, 'pages_error'), of(R, 'pages_error').variant, of(R, 'broken_links')], ['critical', 'most', undefined]); assert.ok(R.scores.overall <= 40);
});

test('the grade follows the findings: no website with a critical finding is told it is fine', () => {
  const run = (issues) => { const R = { issues, geo: { pages: 1, avg: 1 }, coverage: { known: true } }; finalize(R); return R; }; const issue = (sev, share) => ({ id: 'x' + sev, cat: 'tech', sev, scope: share ? 'page' : 'site', share });
  assert.equal(run([]).scores.overall, 100); assert.ok(run([issue('critical')]).scores.overall <= 40); assert.ok(run([issue('high')]).scores.overall < run([issue('medium')]).scores.overall); assert.ok(run([issue('high', 0.1)]).scores.overall > run([issue('high', 1)]).scores.overall);
});

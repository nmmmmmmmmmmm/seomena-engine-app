// How the engine reads real websites (December 2026): websites it cannot read, addresses with "?", pages that need JavaScript, canonical
// tags, robots.txt, redirects written into the page, and the counts behind the findings. Every case was found on a real clinic website in
// Amman or by the tester of the accuracy project. No network: the websites are made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { notTheSite, forwardOf, finalize } from '../src/engine.js';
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
  // A short page of the owner, and a page that is one big picture, are websites.
  for (const own of ['<h1>عيادة النور</h1><p>0791234567</p>', '<img src="/home.jpg">']) assert.equal(notTheSite({ status: 200, isHtml: true, body: own }), null);
  assert.equal(notTheSite({ status: 200, isHtml: true, body: `<title>Access denied: what to do</title><p>${words(200)}</p>` }), null, 'an article about it is no refusal');
});

test('a page that sends the visitor on is followed: meta refresh and a script on an empty page', async () => {
  const meta = await auditOf({ '/': '<html><head><meta http-equiv="refresh" content="0; url=/ar/"></head><body></body></html>', '/ar/': page({ title: 'عيادة النور في عمّان', body: text(80) }) }); assert.equal(meta.site.final, O + '/ar/'); assert.ok(meta.pages[0].words >= 80);
  const script = await auditOf({ '/': '<html><body><script>window.location.href = "/en/index.html"</script></body></html>', '/en/index.html': page({ title: 'Nour dental clinic in Amman', lang: 'en', body: english(80) }) }); assert.equal(script.site.final, O + '/en/index.html');
  assert.equal(forwardOf(`<p>${words(40)}</p><script>location.href="/thanks"</script>`, O + '/'), null, 'a script in a page with text belongs to a button or a form');
  assert.equal(forwardOf('<meta http-equiv="refresh" content="300; url=/">', O + '/a'), null, 'a page that reloads itself later'); assert.equal(forwardOf('<meta http-equiv=refresh content="0;URL=\'https://clinic.example/ar\'">', O + '/'), O + '/ar');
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
  assert.deepEqual([level(other, 'canonical_other'), of(other, 'canonical_other').count], ['high', 3]); assert.match(of(other, 'canonical_other').en, /\(https:\/\/clinic\.example\/\)/); assert.equal(of(other, 'canonical_missing'), undefined);
  // The same text at a second address, a list on page 2, the address with /index.html: a canonical to the main address is right.
  const right = await auditOf({ '/': page({ body: text(80) + '<a href="/a/?print=1">print</a> <a href="/a/print/">print</a> <a href="/index.html">home</a>', canonical: O + '/' }), '/index.html': page({ body: text(80), canonical: O + '/' }), '/a/': page({ title: 'زراعة الأسنان', body: text(80, 'زرع'), canonical: O + '/a/' }), '/a/print/': page({ title: 'زراعة الأسنان', body: text(80, 'زرع'), canonical: O + '/a/' }) }); assert.equal(of(right, 'canonical_other'), undefined);
  // Written in the HTTP header instead of the page.
  const head = await auditOf({ '/a/': html(page({ title: 'زراعة الأسنان', body: text(80, 'زرع') }), 200, { link: `<${O}/a/>; rel="canonical"` }) }); assert.ok(!of(head, 'canonical_missing').examples.includes(O + '/a/'));
});

test('canonical: a tag with the www address that redirects back is a small slip', async () => {
  const w = 'https://www.clinic.example/'; const hosts = { [w]: { h: '', status: 301, headers: { location: O + '/' } } };
  const R = await auditOf({ '/': page({ canonical: w }), '/a/': page({ title: 'زراعة', canonical: w + 'a/' }) }, { hosts }); assert.deepEqual([level(R, 'canonical_redirect'), of(R, 'canonical_redirect').count], ['low', 2]); assert.match(of(R, 'canonical_redirect').en, /www\.clinic\.example, which redirects to clinic\.example/); assert.equal(of(R, 'canonical_cross'), undefined);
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
  assert.match(of(R, 'img_alt').en, /\(3\)/); assert.equal(R.stats.imagesNoAlt, 3); assert.equal(of(R, 'img_alt').count, 4, 'four pages');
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

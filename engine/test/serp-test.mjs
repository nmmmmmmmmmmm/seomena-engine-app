// SERP analysis tests (engine/src/serp.js): parsing, page kinds, difficulty, intent, weak spots and clusters. No network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromSerper, kindOf, analyzeSerp, difficulty, kdLabel, clusterSerps, urlKey, shared, serpIntent, addressOf } from '../src/serp.js';

const serp = (q, links, extra = {}) => fromSerper({ organic: links.map((l, i) => ({ title: typeof l === 'string' ? `${q} ${i + 1}` : l.title, link: typeof l === 'string' ? l : l.link, position: i + 1 })), ...extra });
const tenLocal = (q) => serp(q, ['https://ac1.jo/', 'https://ac2.jo/services/ac', 'https://ac3.jo/', { title: `${q} منشور`, link: 'https://www.facebook.com/ac.page/posts/1' }, 'https://ac5.jo/', 'https://ac6.jo/', 'https://ac7.jo/', 'https://ac8.jo/', 'https://ac9.jo/', 'https://ac10.jo/'], { places: [{}, {}, {}], peopleAlsoAsk: [{ question: 'كم سعر صيانة المكيف؟' }] });

test('fromSerper keeps the organic top 10 in rank order and reads the SERP features', () => {
  const s = fromSerper({ organic: [{ title: 'b', link: 'https://b.jo/', position: 2 }, { title: 'a', link: 'https://a.jo/', position: 1, sitelinks: [{}] }, { title: 'x', link: 'ftp://x', position: 3 }],
    answerBox: { snippet: 's' }, peopleAlsoAsk: [{ question: 'q1' }, { question: 'q2' }], relatedSearches: [{ query: 'r' }], places: [{}, {}] });
  assert.deepEqual(s.organic.map((o) => o.title), ['a', 'b']);
  assert.equal(s.features.answerBox, true); assert.equal(s.features.paa, 2); assert.equal(s.features.places, 2); assert.equal(s.features.sitelinks, true); assert.equal(s.features.knowledgeGraph, false);
  assert.deepEqual(s.questions, ['q1', 'q2']); assert.deepEqual(s.related, ['r']);
});

test('page kinds: social, video, listing, reference, list, article, homepage, page', () => {
  const k = (url, title = 'صيانة مكيفات') => kindOf({ url, title });
  assert.equal(k('https://www.facebook.com/x/posts/1'), 'social');
  assert.equal(k('https://m.youtube.com/watch?v=1'), 'video');
  assert.equal(k('https://jo.opensooq.com/ar/find?term=x'), 'listing');
  assert.equal(k('https://ar.wikipedia.org/wiki/مكيف'), 'reference');
  assert.equal(k('https://mawdoo3.com/x'), 'reference');
  assert.equal(k('https://a.jo/x', 'أفضل 10 شركات صيانة مكيفات في عمان'), 'list');
  assert.equal(k('https://a.jo/x', 'كيف تنظف المكيف بنفسك'), 'article');
  assert.equal(k('https://a.jo/blog/ac-tips'), 'article');
  assert.equal(k('https://a.jo/'), 'homepage');
  assert.equal(k('https://a.jo/ar/'), 'homepage');
  assert.equal(k('https://a.jo/services/ac'), 'page');
});

test('difficulty: unknown without domain strength, banded, and rising with stronger sites', () => {
  const q = 'صيانة مكيفات في عمان';
  const none = analyzeSerp(tenLocal(q), { keyword: q });
  assert.equal(none.difficulty.kd, null); assert.match(none.difficulty.note, /Open PageRank/);
  const weakOpr = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`ac${i + 1}.jo`, 2]));
  const strongOpr = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`ac${i + 1}.jo`, 7]));
  const weak = analyzeSerp(tenLocal(q), { keyword: q, opr: weakOpr }).difficulty;
  const strong = analyzeSerp(tenLocal(q), { keyword: q, opr: strongOpr }).difficulty;
  assert.ok(weak.kd < 30, `weak top 10 is easy (${weak.kd})`); assert.ok(strong.kd >= 70, `strong top 10 is hard (${strong.kd})`);
  assert.ok(strong.kd > weak.kd);
  // facebook.com is a 10 as a domain, but a post counts as a weak page.
  const fb = analyzeSerp(tenLocal(q), { keyword: q, opr: { ...weakOpr, 'facebook.com': 10 } }).difficulty;
  assert.equal(fb.kd, weak.kd);
  assert.deepEqual(['very easy', 'easy', 'possible', 'difficult', 'hard', 'very hard', 'unknown'], [5, 20, 40, 60, 80, 90, null].map(kdLabel));
  assert.equal(difficulty([{ rank: 1, opr: 5, kind: 'page', titleMatch: 'full' }]).kd, null, 'fewer than 3 results');
  assert.equal(weak.basis, 'open pagerank');
});

test('difficulty with an assumed strength: said so, never mixed with real values, and it still tells easy from hard', () => {
  const top = (urls) => ({ organic: urls.map((url, i) => ({ rank: i + 1, title: 'x', url, sitelinks: false })), features: {}, questions: [], related: [] });
  const clinics = Array.from({ length: 10 }, (_, i) => `https://clinic${i}.jo/`); const portals = ['altibbi.com', 'webteb.com', 'mawdoo3.com', 'mayoclinic.org', 'webmd.com', 'healthline.com', 'vezeeta.com', 'wikipedia.org', 'britannica.com', 'sotor.com'].map((h) => `https://${h}/a`);
  const easy = analyzeSerp(top(clinics), { keyword: 'q', assume: true }).difficulty; const hard = analyzeSerp(top(portals), { keyword: 'q', assume: true }).difficulty; assert.equal(easy.basis, 'kind of site'); assert.ok(easy.kd < 25 && hard.kd > 50, `${easy.kd} ${hard.kd}`);
  assert.equal(analyzeSerp(top(clinics), { keyword: 'q' }).difficulty.kd, null); assert.equal(analyzeSerp(top(clinics), { keyword: 'q', assume: true }).top[0].opr, null, 'an assumed value is not shown as a measured one');
  const real = Object.fromEntries(clinics.map((u) => [new URL(u).hostname, 7])); assert.equal(analyzeSerp(top(clinics), { keyword: 'q', opr: real, assume: true }).difficulty.basis, 'open pagerank');
});

test('analysis: weak spots, title gap, your rank, features and formats', () => {
  const q = 'صيانة مكيفات في عمان';
  const s = serp(q, [{ title: 'شركة التبريد الحديث', link: 'https://ac1.jo/' }, { title: 'خدماتنا', link: 'https://ac2.jo/services/ac' }, { title: 'الرئيسية', link: 'https://www.seo-mena.com/' },
    { title: 'منشور', link: 'https://www.facebook.com/ac.page/posts/1' }, { title: 'أفضل 10 شركات صيانة مكيفات في عمان', link: 'https://list.jo/best' }, { title: 'مكيفات', link: 'https://ac6.jo/' }], { places: [{}, {}] });
  const A = analyzeSerp(s, { keyword: q, opr: { 'ac1.jo': 4, 'ac2.jo': 2.5, 'seo-mena.com': 1, 'list.jo': 3, 'ac6.jo': 3.5 }, you: 'https://seo-mena.com/' });
  assert.equal(A.youRank, 3);
  assert.deepEqual(A.weakSpots.map((w) => w.rank), [2, 3, 4]);
  assert.match(A.titleGap, /Only 1 of 6 titles/);
  assert.ok(A.features.includes('Local pack (2)'));
  assert.equal(A.top.find((t) => t.rank === 5).kind, 'list');
  assert.equal(A.intent.primary, 'local');
  assert.ok(A.formats.reduce((a, f) => a + f.n, 0) === 6);
});

test('intent from the keyword and the results', () => {
  const rows = (s, k) => analyzeSerp(s, { keyword: k }).top;
  const how = 'كيف انظف المكيف';
  const sh = serp(how, ['https://a.jo/blog/1', 'https://mawdoo3.com/x', 'https://ar.wikipedia.org/wiki/x', 'https://b.jo/blog/2'], { answerBox: {}, peopleAlsoAsk: [{}, {}, {}] });
  assert.equal(serpIntent(how, sh, rows(sh, how)).primary, 'informational');
  const price = 'اسعار مكيفات انفرتر';
  const sp = serp(price, ['https://a.jo/', 'https://b.jo/', 'https://c.jo/'], { shopping: [{}] });
  assert.equal(serpIntent(price, sp, rows(sp, price)).primary, 'commercial');
  assert.equal(serpIntent('xyz', serp('xyz', ['https://a.jo/']), rows(serp('xyz', ['https://a.jo/']), 'xyz')).primary, 'unclear');
});

test('difficulty: health authorities are strong, and a site Open PageRank does not know is a small one', () => {
  const serpOf = (hosts) => ({ organic: hosts.map((h, i) => ({ rank: i + 1, title: 'x', url: `https://${h}/a`, sitelinks: false })), features: {}, questions: [], related: [] }); const kd = (hosts, opr = {}) => analyzeSerp(serpOf(hosts), { keyword: 'knee pain', opr, assume: true }).difficulty;
  assert.ok(kd(['who.int', 'nhs.uk', 'nih.gov', 'hopkinsmedicine.org', 'medlineplus.gov', 'cdc.gov', 'medicalnewstoday.com', 'my.clevelandclinic.org', 'harvard.edu', 'moh.gov.jo']).kd >= 50);
  const small = ['a1.jo', 'a2.jo', 'a3.jo', 'a4.jo']; const big = ['altibbi.com', 'webteb.com', 'mawdoo3.com', 'vezeeta.com', 'mayoclinic.org', 'webmd.com']; const known = (n) => Object.fromEntries(big.slice(0, n).map((h) => [h, 6]));
  assert.ok(Math.abs(kd([...small, ...big], known(6)).kd - kd([...small, ...big], known(5)).kd) <= 5, 'one missing value does not turn the result around'); assert.ok(kd([...small, ...big], known(6)).kd < 50, 'four small clinics on top can be beaten');
});

test('room on the first page: directories, portals, hospitals and strong websites hold their places, small businesses and posts do not', () => {
  const serpOf = (hosts) => ({ organic: hosts.map((h, i) => ({ rank: i + 1, title: 'x', url: `https://${h}/a`, sitelinks: false })), features: {}, questions: [], related: [] }); const room = (hosts, opr = {}) => analyzeSerp(serpOf(hosts), { keyword: 'طبيب اطفال', opr }).room;
  const full = room(['jordan.vezeeta.com', 'www.tebcan.com', 'altibbi.com', 'rofancare.com', 'city-hospital.example', 'ihospitalapp.com', 'ju.edu.jo', 'clinicsjo.com']); assert.deepEqual(full, { open: 0, of: 8, social: 0, share: 0 }, 'nothing but big houses');
  const free = room(['one-clinic.example', 'www.instagram.com', 'two-clinic.example', 'www.facebook.com', 'youtube.com']); assert.deepEqual(free, { open: 5, of: 5, social: 3, share: 1 }, 'the pages on social networks are counted and named');
  const low = room(['vezeeta.com', 'tebcan.com', 'altibbi.com', 'one-clinic.example']); const high = room(['one-clinic.example', 'vezeeta.com', 'tebcan.com', 'altibbi.com']); assert.equal(low.open, 1); assert.equal(high.open, 1); assert.ok(high.share > 2 * low.share, 'a place counts more the higher it stands');
  assert.equal(room(['one-clinic.example', 'chain.example', 'b.example'], { 'chain.example': 6 }).open, 2, 'a strong link graph holds its place'); assert.equal(room(['www.facebook.com', 'a.example', 'b.example'], { 'facebook.com': 10 }).open, 3, 'a post stays a weak page on a strong website'); assert.equal(room(['a.example', 'b.example']), null, 'too few results');
});

// 25 Dec 2026: without an Open PageRank key Amazon, Booking and brands counted as places that a small shop can take.
test('room on the first page: marketplaces, travel portals, brands and societies hold their places without an Open PageRank key; a name that only looks like one does not', () => {
  const serpOf = (list) => ({ organic: list.map((h, i) => ({ rank: i + 1, title: 'x', url: `https://${h.includes('/') ? h : `${h}/a`}`, sitelinks: false })), features: {}, questions: [], related: [] }); const open = (...list) => { const r = analyzeSerp(serpOf(list), { keyword: 'x y', assume: true }); return `${r.room.open} of ${r.room.of}`; };
  assert.equal(open('www.amazon.ae', 'www.noon.com', 'jo.opensooq.com', 'www.aliexpress.com', 'www.ebay.co.uk', 'www.carrefourjordan.com', 'www.temu.com', 'www.shein.com', 'www.hp.com', 'www.apple.com'), '0 of 10'); assert.equal(open('www.booking.com', 'www.expedia.co.uk', 'www.agoda.com', 'www.trivago.ae', 'ar.hotels.com', 'www.airbnb.com.tr'), '0 of 6');
  assert.equal(open('one.example', 'two.example', 'three.example', 'jo.opensooq.com', 'www.facebook.com', 'www.lg.com/jo_ar/ac', 'www.samsung.com/levant_ar/ac', 'www.gree.com.sa/ac'), '4 of 8'); assert.equal(open('shop.example/ar-jo/abaya', 'clinic.example/jo/implants', 'clinic2.example/qa/how-long'), '3 of 3', 'a small business has folders for a country too, and /qa/ are questions and answers');
  assert.equal(open('amman-hospitality.example', 'dalila-beauty.example', 'noon.cafe'), '3 of 3', 'a brand has the ending of a country'); assert.equal(open('city-hospital.example', 'jordan-dalil.example', 'dalilalteb.example', 'society.org.jo'), '0 of 4');
  const kinds = analyzeSerp(serpOf(['www.amazon.com.sa', 'society.org.jo', 'www.privatejo.com']), { keyword: 'x' }).top.map((r) => r.kind); assert.deepEqual(kinds, ['big', 'reference', 'listing']);
  const strong = analyzeSerp(serpOf(['www.amazon.ae', 'www.noon.com', 'www.aliexpress.com']), { keyword: 'x', assume: true }).difficulty; assert.ok(strong.kd >= 50); assert.equal(strong.basis, 'kind of site'); assert.equal(analyzeSerp(serpOf(['www.facebook.com', 'www.instagram.com', 'www.reddit.com']), { keyword: 'x', assume: true }).difficulty.basis, 'kind of site', 'no strength was asked for, so none is measured');
});

test('your own place: found with www., ar., en. or m. in front, and on a platform only by the name of the page', () => {
  const at = (you, list = ['www.vezeeta.com/a', 'www.facebook.com/SomeoneElse', 'ar.clinic.example/implants', 'www.facebook.com/OurClinic/photos', 'x.example/a']) => analyzeSerp({ organic: list.map((h, i) => ({ rank: i + 1, title: 'x', url: `https://${h}`, sitelinks: false })), features: {}, questions: [], related: [] }, { keyword: 'x', you }).youRank;
  for (const you of ['https://clinic.example/', 'clinic.example', 'https://ar.clinic.example/', 'https://en.clinic.example/', 'www.clinic.example', 'https://m.clinic.example/']) assert.equal(at(you), 3, you);
  assert.equal(at('https://www.facebook.com/'), null, 'not every page on Facebook'); assert.equal(at('https://facebook.com/OurClinic'), 4); assert.equal(at('https://facebook.com/Our'), null); assert.equal(at(''), null);
  assert.equal(at('https://www.airbnb.com/rooms/111', ['www.airbnb.com/amman-jordan/stays', 'x.example/', 'www.airbnb.com/rooms/111']), 3); assert.equal(at('https://www.amazon.ae/stores/ours', ['www.amazon.ae/s?k=laptop']), null);
  const people = ['www.facebook.com/profile.php?id=222', 'www.facebook.com/profile.php?id=111']; assert.equal(at('https://www.facebook.com/profile.php?id=111', people), 2); assert.equal(at('https://www.facebook.com/profile.php?id=333', people), null);
});

test('clusters by shared top-10 URLs, with comparable URLs', () => {
  assert.equal(urlKey('https://www.a.jo/خدمات/?utm=1#x'), urlKey('https://a.jo/%D8%AE%D8%AF%D9%85%D8%A7%D8%AA'));
  const base = Array.from({ length: 10 }, (_, i) => `https://s${i}.jo/p`);
  const price = [...base.slice(0, 5), ...Array.from({ length: 5 }, (_, i) => `https://p${i}.jo/`)];
  const other = [base[0], ...Array.from({ length: 9 }, (_, i) => `https://o${i}.jo/`)];
  assert.equal(shared(base, price), 5);
  const C = clusterSerps([{ keyword: 'صيانة مكيفات', urls: base }, { keyword: 'اسعار صيانة مكيفات', urls: price }, { keyword: 'وظائف فني تكييف', urls: other }]);
  assert.equal(C.length, 2);
  assert.deepEqual(C[0].keywords.map((k) => [k.keyword, k.shared]), [['صيانة مكيفات', 10], ['اسعار صيانة مكيفات', 5]]);
  assert.equal(C[1].seed, 'وظائف فني تكييف');
  assert.equal(clusterSerps([{ keyword: 'a', urls: base }, { keyword: 'b', urls: price }], { minShared: 6 }).length, 2, 'a higher threshold splits them');
});

test('the business in the results: a website is its host, a page on a platform is that page and nobody else', () => {
  const is = (you, url) => analyzeSerp({ organic: [1, 2, 3].map((k) => ({ rank: k, title: 't', url: k === 2 ? url : `https://other${k}.example/`, snippet: '' })), features: {}, questions: [], related: [] }, { keyword: 'x', you }).youRank === 2;
  const fb = 'https://www.facebook.com'; const id = `${fb}/profile.php?id=61500000000000`; const natheal = (n) => `https://www.nathealth.net/ar/Details?PARENT_HCP_ID=${n}&HCP_ID=${n}&city=Amman`;
  for (const [you, url] of [[`${fb}/ClinicName`, `${fb}/ClinicName/?locale=ar_AR`], ['facebook.com/ClinicName/', `${fb}/ClinicName/posts/abc/123`], ['https://m.facebook.com/ClinicName?ref=x', 'https://ar-ar.facebook.com/ClinicName/'], ['https://web.facebook.com/ClinicName', `${fb}/ClinicName/`], ['https://fb.com/ClinicName', `${fb}/ClinicName/`], [`${fb}/ClinicName/photos`, `${fb}/ClinicName/`],
    [id, `${fb}/p/Clinic-Name-61500000000000/?locale=ar_AR`], [id, `${fb}/people/Clinic-Name/61500000000000/`], [`${fb}/people/Clinic-Name/61500000000000/`, `${fb}/p/Clinic-Name-61500000000000/`], [`${id}&sk=about`, id],
    ['https://www.instagram.com/clinic.jo?igsh=MWx4', 'https://www.instagram.com/clinic.jo/reel/C30/'], ['https://www.linkedin.com/company/clinic', 'https://jo.linkedin.com/company/clinic'], ['https://www.tiktok.com/@clinic?lang=ar', 'https://www.tiktok.com/@clinic/video/1'], ['https://twitter.com/clinic_jo', 'https://x.com/clinic_jo/status/1'], ['https://www.youtube.com/@Clinic', 'https://www.youtube.com/@clinic/videos'],
    ['https://sites.google.com/view/clinicname/home', 'https://sites.google.com/view/clinicname/services'], ['https://user.wixsite.com/clinic', 'https://user.wixsite.com/clinic/about'], ['https://www.medxjordan.com/ar/clinic/clinic-name/', 'https://www.medxjordan.com/en/clinic/clinic-name/'], [natheal(10001), natheal(10001)],
    ['https://www.booking.com/hotel/jo/camp.ar.html?aid=1', 'https://www.booking.com/hotel/jo/camp.en-gb.html'], ['https://www.talabat.com/jordan/restaurant/123/name?aid=5', 'https://www.talabat.com/ar/jordan/restaurant/123/name'], ['https://altibbi.com/اطباء/دكتور-س-12', 'https://altibbi.com/اطباء/دكتور-س-12'],
    ['https://www.gree.jo/', 'https://www.gree.jo/products/ac'], ['toyota.jo', 'https://www.toyota.jo/'], ['https://hotels.jo', 'https://hotels.jo/amman'], ['https://zara.com.jo', 'https://zara.com.jo/x'], ['https://dalil-dental.example', 'https://dalil-dental.example/ar'], ['https://ar.clinic.example', 'https://clinic.example/en/x'], ['https://clinic.example/ar/', 'https://ar.clinic.example/x']]) assert.ok(is(you, url), `${you} is ${url}`);
  for (const [you, url] of [[`${fb}/ClinicName`, `${fb}/ClinicNameTwo/`], [id, `${fb}/profile.php?id=99999999999`], [`${fb}/`, `${fb}/ClinicName`], ['https://www.instagram.com/clinic.jo/', 'https://www.instagram.com/clinic.jo2/'], ['https://sites.google.com/view/clinicname', 'https://sites.google.com/view/other'], [natheal(10001), natheal(20002)], ['https://altibbi.com/اطباء/دكتور-س-12', 'https://altibbi.com/اطباء'], ['https://altibbi.com/', 'https://altibbi.com/x'],
    ['https://linktr.ee/clinicname', 'https://linktr.ee/other'], ['https://www.amazon.sa/s?me=A1XYZ', 'https://www.amazon.sa/s?k=perfume'], ['https://www.amazon.ae', 'https://www.amazon.ae/dp/1'], ['https://www.airbnb.com/rooms/111', 'https://www.airbnb.com/amman/stays'], ['https://clinic.example', 'https://myclinic.example/'], [`${fb}/share/1AbC/`, `${fb}/share/9XyZ/`]]) assert.ok(!is(you, url), `${you} is not ${url}`);
  for (const u of [id, `${fb}/ClinicName/photos`, 'https://sites.google.com/view/clinicname/home', natheal(5), 'https://clinic.example/ar/about', 'https://user.wixsite.com/clinic/x']) assert.equal(addressOf(addressOf(u).url).url, addressOf(u).url, 'kept twice is the same address');
  assert.equal(addressOf('no address'), null); assert.ok(addressOf(`${fb}/share/1AbC/`).share); assert.equal(kindOf({ url: 'https://sites.google.com/view/clinicname/services', title: 'Services' }), 'page', 'a free website made with Google Sites is not Google');
});

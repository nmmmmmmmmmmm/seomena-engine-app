// Off the website: findings from facts a person typed, a directory page, a results page and an AI visibility run. All businesses are invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkOffsite, namesIt, phoneOf } from '../src/offsite.js';
import { phonesInText } from '../src/phone.js';

const SITE = { host: 'www.example-clinic.test', phones: ['65510555', '790000001'], names: ['عيادة الياسمين لطب الأسنان', 'Yasmin Dental Clinic'] };
const DAY = '2026-12-24';
const GOOD = { found: 'yes', claimed: 'yes', name: 'Yasmin Dental Clinic', category: 'Dental clinic', phone: '+962 6 551 0555', website: 'https://example-clinic.test/ar/', hours: 'yes', photos: 'yes', date: DAY };
const run = (data, site = {}, ai = null) => { const r = checkOffsite(data, { ...SITE, ...site }, ai); return { ...r, get: (id) => r.items.find((i) => i.id === id) || null }; };
const profile = (over) => run({ profile: { ...GOOD, ...over } });

test('nothing was looked at: every line is "not measured", none says something is missing', () => {
  const r = run({});
  assert.equal(r.measured, false); assert.equal(r.fix + r.ok + r.info, 0); assert.ok(r.unknown >= 6);
  for (const i of r.items) { assert.equal(i.state, 'unknown'); assert.equal(i.date, null); assert.ok(!/\b(no|not|missing|without)\b/i.test(i.en), i.en); assert.equal(i.fixEn, ''); }
});

test('a complete profile gives no finding to fix, and every line has a date, a place it comes from and both languages', () => {
  const r = run({ profile: GOOD, reviews: { count: 200, rating: 4.7, replies: 'yes', date: DAY }, rivals: [{ name: 'A', rating: 4.8, count: 150 }, { name: 'B', rating: 4.5, count: 90 }] });
  assert.equal(r.fix, 0, r.items.filter((i) => i.state === 'fix').map((i) => i.en).join('; '));
  for (const i of r.items) { assert.ok(i.en && /[\u0600-\u06FF]/.test(i.ar), i.id); if (i.state !== 'unknown') { assert.equal(i.date, DAY); assert.ok(i.byEn && i.byAr, i.id); } }
  assert.equal(r.items.filter((i) => i.state === 'ok' && i.part === 'profile').length, 7);
});

test('the profile: what is wrong is named, with Google\'s rule behind it', () => {
  assert.equal(run({ profile: { found: 'no', date: DAY } }).get('gbp_missing').weight, 3);
  assert.equal(profile({ claimed: 'no' }).get('gbp_claimed').state, 'fix');
  assert.equal(profile({ phone: '079 000 0009' }).get('gbp_phone').state, 'fix');
  assert.equal(profile({ hours: 'no' }).get('gbp_hours').state, 'fix');
  assert.equal(profile({ website: 'no' }).get('gbp_website').en, 'The profile has no website link');
  assert.match(profile({ website: 'https://www.instagram.com/yasmin' }).get('gbp_website').en, /social media/);
  assert.match(profile({ website: 'https://other.test' }).get('gbp_website').en, /other\.test/);
  for (const id of ['gbp_name', 'gbp_phone', 'gbp_website', 'gbp_category']) assert.match(profile({ name: 'Other Place', phone: '1234567', website: 'no', category: 'Doctor' }).get(id).source, /answer\/3038177/);
});

test('no false alarms: number formats, www, subdomains, exact categories', () => {
  for (const phone of ['06 551 0555', '00962 6 5510555', '٠٦٥٥١٠٥٥٥', '+962 79 000 0001', '0790000001']) assert.equal(profile({ phone }).get('gbp_phone').state, 'ok', phone);
  for (const website of ['http://www.example-clinic.test', 'example-clinic.test/en', 'https://book.example-clinic.test/']) assert.equal(profile({ website }).get('gbp_website').state, 'ok', website);
  for (const category of ['Dental clinic', 'Medical Center', 'Hospital', 'مركز طبي', 'عيادة أسنان', 'Dermatologist']) assert.equal(profile({ category }).get('gbp_category').state, 'ok', category);
  for (const category of ['Doctor', 'عيادة', 'طبيب']) assert.equal(profile({ category }).get('gbp_category').state, 'fix', category);
  const noPhone = checkOffsite({ profile: GOOD }, { ...SITE, phones: [] }).items.find((i) => i.id === 'gbp_phone'); assert.equal(noPhone.state, 'info', 'no number on the website is not a mistake of the profile');
});

test('the name: the real name in either language or a short form is fine, another name or added services are not', () => {
  for (const name of ['عيادة الياسمين لطب الأسنان', 'عياده الياسمين لطب الاسنان - عمان', 'Yasmin Dental', 'YASMIN DENTAL CLINIC Amman']) assert.equal(profile({ name }).get('gbp_name').state, 'ok', name);
  assert.match(profile({ name: 'Yasmin Dental Clinic implants whitening veneers Amman' }).get('gbp_name').en, /longer than the business name/);
  assert.match(profile({ name: 'Nour Center' }).get('gbp_name').en, /another name/);
  const arabicOnly = checkOffsite({ profile: { ...GOOD, name: 'عيادة الياسمين' } }, { ...SITE, names: ['Yasmin Dental Clinic'] }).items.find((i) => i.id === 'gbp_name');
  assert.equal(arabicOnly.state, 'info', 'an Arabic name cannot be compared with an English one');
});

test('the same people under another form of the name: titles, plurals, both languages, one word or two', () => {
  const state = (name, names) => checkOffsite({ profile: { ...GOOD, name } }, { ...SITE, names }).items.find((i) => i.id === 'gbp_name').state; const BOTH = ['عيادة الياسمين لطب الأسنان', 'Yasmin Dental Clinic'];
  for (const [name, names] of [['د. لينا حداد', ['عيادة الدكتورة لينا حداد']], ['Dr. Lina Haddad', ['Lina Haddad Dental Clinic']], ['عيادات الياسمين لطب الأسنان', BOTH], ['Yasmin Dental Center', BOTH], ['Yasmin Dental Clinic عيادة الياسمين لطب الأسنان', BOTH], ['عيادة الياسمين للأسنان', BOTH], ['Alyasmin Dental Clinic', ['Al Yasmin Dental Clinic']], ['مركز الدكتور أحمد الخطيب', ['مركز د. أحمد الخطيب للعلاج الطبيعي']]]) assert.equal(state(name, names), 'ok', name);
  for (const [name, names] of [['Nour Center', BOTH], ['د. سامي حداد', ['عيادة الدكتورة لينا حداد']], ['عيادة النورس', ['عيادة النور']]]) assert.equal(state(name, names), 'fix', name);
  const box = (title, names) => run({ pack: { date: DAY, rows: [{ q: 'q', names: ['عيادة أخرى', title] }] } }, { names }).get('map_box').state;
  for (const [t, n] of [['Dr. Lina Haddad', ['Lina Haddad Dental Clinic']], ['عيادات الياسمين', BOTH], ['Yasmin Dental Center', BOTH]]) assert.equal(box(t, n), 'ok', t); for (const [t, n] of [['Haddad Pharmacy', ['Lina Haddad Dental Clinic']], ['عيادة الأسنان', BOTH], ['Dental Center', BOTH]]) assert.equal(box(t, n), 'info', t);
});

test('phone numbers: every way to write a number of the region, and no date', () => {
  for (const [a, b] of [['+965 2222 3333', '2222 3333'], ['+974 4444 5555', '44445555'], ['+973 1700 1122', '1700 1122'], ['+968 2400 1122', '2400 1122'], ['+971 4 333 4444', '04 333 4444'], ['+971501234567', '050 123 4567'], ['+966 11 234 5678', '011 234 5678'], ['+201001234567', '0100 123 4567'], ['+961 1 234 567', '01 234 567'], ['00962 (0)6 551 0555', '٠٦ ٥٥١ ٠٥٥٥']]) assert.equal(phoneOf(a), phoneOf(b), a);
  for (const t of ['(06) 551 0555', '06/5510555', '06 - 5510555', '+962 (6) 551 0555', '+962 (0) 6 551 0555', '06.551.0555', 'هاتف: ٠٦٥٥١٠٥٥٥']) assert.deepEqual(phonesInText(`اتصل ${t} الآن`), ['65510555'], t);
  assert.deepEqual(phonesInText('Published 06/12/2026 9:30, licence 0612345, from 2026-12-06 to 2027-01-06'), []); assert.deepEqual(phonesInText('Kuwait +965 2222 3333, Riyadh +966 11 234 5678'), ['22223333', '112345678']); assert.equal(phoneOf('12345'), '');
});

test('reviews are compared with the middle of the competitors, and only when there are some', () => {
  const rivals = [{ name: 'A', rating: 4.7, count: 300 }, { name: 'B', rating: 4.8, count: 120 }, { name: 'C', rating: 4.5, count: 90 }];
  const low = run({ reviews: { count: 41, rating: 4.6, replies: 'no', date: DAY }, rivals });
  assert.equal(low.get('reviews_count').state, 'fix'); assert.match(low.get('reviews_count').en, /41; the middle of 3 competitors is 120/); assert.match(low.get('reviews_count').fixEn, /Never buy/);
  assert.equal(run({ reviews: { count: 119, rating: 4.7, date: DAY }, rivals }).get('reviews_count').state, 'ok', '119 beside 120 is no real difference'); const two = run({ reviews: { count: 41, date: '2026-12-24', dates: { count: '2026-06-01' } }, rivals: rivals.slice(0, 2).map((x) => ({ ...x, date: DAY })) }).get('reviews_count'); assert.match(two.en, /2 competitors is 210/); assert.equal(two.date, '2026-06-01', 'as old as its oldest number');
  assert.equal(low.get('reviews_rating').state, 'ok', '4.6 beside 4.7 is no real difference'); assert.equal(low.get('reviews_replies').state, 'fix');
  assert.equal(run({ reviews: { count: 41, rating: 4.5, date: DAY }, rivals }).get('reviews_rating').state, 'ok'); assert.equal(run({ reviews: { count: 41, rating: 4.4, date: DAY }, rivals }).get('reviews_rating').state, 'fix');
  const alone = run({ reviews: { count: 41, rating: 4.6, date: DAY } }); assert.equal(alone.get('reviews_count').state, 'info'); assert.equal(alone.get('reviews_rating').state, 'info');
  const none = run({ reviews: { count: 0, rating: null, date: DAY }, rivals }); assert.equal(none.get('reviews_count').state, 'fix'); assert.equal(none.get('reviews_rating').state, 'unknown');
});

test('one business or two: a common word is not a name, a spelling is not another business', () => {
  const box = (name, shown) => run({ pack: { date: DAY, rows: [{ q: 'q', names: shown }] } }, { names: [name] }).get('map_box').state;
  for (const [name, shown] of [['Smile Dental Clinic', ['Hollywood Smile Dental Center', 'Perfect Smile Clinic']], ['عيادة النور لطب الأسنان', ['مركز نور الحياة الطبي', 'عيادات نور عمان للجلدية']], ['مركز الحياة للعلاج الطبيعي', ['مستشفى الحياة', 'عيادة طريق الحياة للأسنان']], ['Dr. Ahmad Clinic', ['Dr. Ahmad Zoubi Orthopedic', 'Ahmad Pharmacy']], ['Haddad Dental', ['Dr. Rami Haddad Dermatology', 'Haddad Sweets']], ['عيادة الأمل', ['جمعية الأمل الخيرية']], ['Amman Dental Center', ['Amman Dental Clinic Khalda']]]) assert.equal(box(name, shown), 'info', name);
  for (const [name, shown] of [['عيادة الدكتور عبد الرحمن الخطيب', 'عيادة د. عبدالرحمن الخطيب'], ['مركز د. أبو ميزر للأسنان', 'مركز أبوميزر لطب الأسنان'], ['Al-Hayat Physiotherapy Center', 'Alhayat Physio'], ['Dr. Mohammad Al Khateeb', 'Dr Mohammed Alkhatib Clinic'], ['Amman Dental Center', 'Amman Dental Center'], ['مركز الأردن لجراحة العظام', 'مركز الأردن لجراحة العظام'], ['عيادة لؤي الزعبي', 'عيادة لوي الزعبي'], ['Orthosport', 'Ortho Sport Clinic - Dr. Asad Ahmad'], ['عيادة الدكتورة هبة الله سلامة', 'د. هبه سلامه - جلدية وليزر']]) assert.equal(box(name, [shown]), 'ok', name);
  const state = (name, own) => checkOffsite({ profile: { ...GOOD, name } }, { ...SITE, names: [own] }).items.find((i) => i.id === 'gbp_name'); assert.match(state('Yasmin Dental Clinic Implants Braces', 'Yasmin Dental Clinic').en, /longer than the business name/); assert.equal(state('Yasmin Dental Clinic - Dr. Lina Haddad', 'Yasmin Dental Clinic').state, 'ok');
  assert.equal(namesIt('Restaurants in Amman. Service with a smile. Clinic nearby: Dr. Rami.', ['Smile Clinic']), false); assert.equal(namesIt('Smile Clinic, Mecca Street', ['Smile Clinic']), true); assert.equal(namesIt('Skin care, hair care. Health care directory.', ['Care Clinic']), false); assert.equal(namesIt('د. لينا أحمد حداد، تقويم', ['عيادة الدكتورة لينا حداد']), true);
});

test('the map results: found by any of its names, competitors only where it is absent', () => {
  const pack = (rows) => run({ pack: { date: DAY, rows } }).get('map_box');
  assert.equal(pack([{ q: 'a', names: ['مركز السن', 'عيادة الياسمين'] }, { q: 'b', names: ['Yasmin Dental Clinic - Amman'] }]).state, 'ok');
  const out = pack([{ q: 'a', names: ['Yasmin Dental Clinic', 'Nour Center'] }, { q: 'b', names: ['Nour Center', 'عيادة الأسنان'] }, { q: 'c', names: [] }]);
  assert.equal(out.state, 'info', 'not standing there is noted: the list follows the place of the searcher'); assert.equal(out.weight, 0); assert.match(out.en, /1 of 2 main searches, asked without a place/); assert.match(out.fixEn, /Nour Center, عيادة الأسنان/); assert.match(out.fixEn, /distance to the searcher/); assert.ok(!out.fixEn.includes('Yasmin'));
  assert.equal(pack([{ q: 'c', names: [] }]).state, 'unknown', 'an answer without places says nothing about Google');
  assert.match(out.en, /1 of 2 main searches, asked without a place; 1 search brought no places/); assert.match(out.ar, /في 1 من 2 من عمليات البحث الرئيسية، من دون تحديد مكان الباحث؛ عمليات بحث لم تصلنا أماكنها: 1/);
  const nameless = (rows) => run({ pack: { date: DAY, rows } }, { names: [] }).get('map_box'); assert.equal(nameless([{ q: 'a', names: [] }, { q: 'b', names: [] }]).state, 'unknown', 'also when no business name is known');
  const one = nameless([{ q: 'a', names: ['Nour Center'] }, { q: 'b', names: [] }, { q: 'c', names: [] }]); assert.equal(one.state, 'info'); assert.match(one.en, /^Searches with places on Google’s map: 1\. No business name was given to look for; 2 searches brought no places$/); assert.match(one.ar, /^عمليات البحث التي ظهرت فيها أماكن على خريطة جوجل: 1، /);
});

test('directories: a page that shows other details is something to look at, not a mistake', () => {
  const L = (page, state = 'listed') => ({ name: 'Directory', url: 'https://dir.test/x', state, date: DAY, page });
  const r = run({ listings: [L({ date: DAY, nameFound: true, phones: ['65510555', '65000000'] }), { ...L(null, 'missing'), name: 'Booking site' }] });
  assert.equal(r.get('listings').state, 'fix'); assert.match(r.get('listings').fixEn, /Booking site/); assert.equal(r.get('listings_details').state, 'ok');
  const other = run({ listings: [L({ date: DAY, nameFound: true, phones: ['65000000'] })] }).get('listings_details');
  assert.equal(other.state, 'info'); assert.match(other.en, /Please look at: Directory/);
  assert.equal(run({ listings: [L({ error: 'HTTP 403' })] }).get('listings_details'), null, 'a page that could not be read says nothing');
  assert.equal(run({ listings: [{ name: 'Directory', state: '' }] }).get('listings').state, 'unknown');
});

test('sites that AI answers cite: only from a run, without the own website', () => {
  assert.equal(run({}).get('ai_sources').state, 'unknown');
  const ai = { date: '2026-12-23', sites: [{ host: 'www.dir.test', answers: 3 }, { host: 'example-clinic.test', answers: 2 }] };
  const r = run({}, {}, ai).get('ai_sources'); assert.equal(r.state, 'fix'); assert.match(r.en, /cite: dir\.test$/); assert.equal(r.date, '2026-12-23');
  assert.equal(run({}, {}, { date: DAY, sites: [] }).get('ai_sources').state, 'ok');
});

test('helpers: phone numbers and names in every spelling', () => {
  for (const x of ['06%20551%200555', '+962%206%20551%200555', '+96265510555,101', '065510555/0790000001', '06–551–0555']) assert.equal(phoneOf(x), '65510555', x);
  assert.equal(phoneOf('+962 6 551 0555'), phoneOf('06-5510555')); assert.equal(phoneOf('0096279 000 0001'), phoneOf('٠٧٩٠٠٠٠٠٠١')); assert.equal(phoneOf('123'), '');
  assert.ok(namesIt('حجز موعد في عياده الياسمين لطب الاسنان، عمان', ['عيادة الياسمين لطب الأسنان'])); assert.ok(!namesIt('عيادة الورد', ['عيادة الياسمين']));
});

test('26 Dec 2026: the visible end of a number hidden behind stars is no phone number', () => {
  assert.deepEqual(phonesInText('د. فلان +963 933 12 34** سورية، د. علان +963***123456 سورية، العيادة +962 77 ***1234 الأردن'), []);
  assert.deepEqual(phonesInText('اتصلوا 0795551234 أو +963 11 222 3344'), ['795551234', '112223344']);
});

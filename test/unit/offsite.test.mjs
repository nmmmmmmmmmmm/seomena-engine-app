// Off the website, backend: cleaning what a person typed, dates, reading directory pages, the map box, and the reports. Local servers only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { cleanOffsite, loadOffsite, saveOffsite, offsiteFile, offsiteOf, parseRivals, phonesIn, readListings, readPack } from '../../app/backend/offsite.mjs';
import { runAuditJob, updateOffsite } from '../../app/backend/audit.mjs';
import { auditMd } from '../../app/backend/sync.mjs';
import { startStaticServer } from '../helpers/static-server.mjs';

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const D1 = new Date('2026-12-20T10:00:00Z'); const D2 = new Date('2026-12-24T10:00:00Z');
const FORM = { names: 'عيادة الاختبار\nTest Clinic', profile: { found: 'yes', claimed: 'no', name: 'Test Clinic', category: 'Dental clinic', phone: '079 000 0000', website: 'test-clinic.test', hours: 'yes' }, reviews: { count: '1,240', rating: '4,6', replies: 'no' }, rivals: 'A | 4.7 | 300\nB | ٤٫٨ | ١٢٠\n\n', listings: [{ name: 'Altibbi', state: 'missing', url: '' }], searches: 'أفضل عيادة\n' };

test('typed numbers, links and lists are cleaned; wrong ones are refused with a plain message', () => {
  const d = cleanOffsite(FORM, {}, D1);
  assert.deepEqual(d.names, ['عيادة الاختبار', 'Test Clinic']); assert.equal(d.reviews.count, 1240); assert.equal(d.reviews.rating, 4.6);
  assert.deepEqual(d.rivals.map(({ name, rating, count }) => [name, rating, count]), [['A', 4.7, 300], ['B', 4.8, 120]]);
  assert.equal(d.profile.website, 'https://test-clinic.test/'); assert.equal(d.profile.photos, ''); assert.deepEqual(d.searches, ['أفضل عيادة']);
  assert.equal(cleanOffsite({ profile: { website: 'لا' } }).profile.website, 'no'); assert.deepEqual(parseRivals([{ name: 'C', rating: null, count: 5 }]), [{ name: 'C', rating: null, count: 5 }]);
  assert.throws(() => cleanOffsite({ reviews: { rating: '7' } }), /rating must be a number from 1 to 5/); assert.throws(() => cleanOffsite({ reviews: { count: 'many' } }), /whole number/); assert.throws(() => cleanOffsite({ reviews: { count: '4.6' } }), /whole number/);
  assert.throws(() => cleanOffsite({ profile: { website: 'javascript:alert(1)' } }), /Not a web address/); assert.throws(() => cleanOffsite({ listings: [{ name: 'X', url: 'file:///etc/passwd' }] }), /Not a web address/);
  assert.equal(cleanOffsite({ profile: { found: 'maybe' } }).profile.found, '', 'an unknown answer counts as not checked');
});

test('a date says when somebody last looked at that fact: a small correction does not make the others look new', () => {
  const a = cleanOffsite(FORM, {}, D1); assert.equal(a.profile.date, '2026-12-20'); assert.equal(a.listings[0].date, '2026-12-20');
  const b = cleanOffsite({ ...FORM, reviews: { ...FORM.reviews, count: '1250' } }, a, D2);
  assert.equal(b.profile.date, '2026-12-20', 'nobody touched the profile'); assert.equal(b.reviews.date, '2026-12-24'); assert.equal(b.listings[0].date, '2026-12-20');
  assert.deepEqual(b.reviews.dates, { count: '2026-12-24', rating: '2026-12-20', replies: '2026-12-20' }); const r = cleanOffsite({ ...FORM, rivals: 'A | 4.7 | 310\nB | 4.8 | 120' }, a, D2); assert.deepEqual(r.rivals.map((x) => x.date), ['2026-12-24', '2026-12-20']); assert.equal(r.reviews.date, '2026-12-20');
  const phone = cleanOffsite({ ...FORM, profile: { ...FORM.profile, phone: '079 000 0001' } }, a, D2); assert.deepEqual([phone.profile.dates.phone, phone.profile.dates.hours, phone.profile.date], ['2026-12-24', '2026-12-20', '2026-12-24']);
  const old = cleanOffsite(FORM, { profile: { ...a.profile, dates: undefined, date: '2026-11-02' } }, D2); assert.equal(old.profile.dates.hours, '2026-11-02', 'files saved before there was a date for every fact');
  const c = cleanOffsite(FORM, a, D2, true); assert.equal(c.profile.date, '2026-12-24'); assert.equal(c.listings[0].date, '2026-12-24');
  assert.equal(cleanOffsite({}, {}, D1).profile.date, undefined, 'an empty form has no date');
});

test('one file for each website, and a broken file is only an empty one', () => {
  const dir = mkdtempSync(join(tmpdir(), 'off-')); saveOffsite(dir, 'www.Test-Clinic.test', cleanOffsite(FORM, {}, D1));
  assert.equal(loadOffsite(dir, 'test-clinic.test').reviews.count, 1240); assert.ok(offsiteFile(dir, '../../x').startsWith(join(dir, 'offsite')));
  assert.deepEqual(loadOffsite(dir, 'other.test'), {}); writeFileSync(offsiteFile(dir, 'bad.test'), '{'); assert.deepEqual(loadOffsite(dir, 'bad.test'), {});
});

test('phone numbers on a directory page: Arabic digits, tel and WhatsApp links, nothing from scripts', () => {
  assert.deepEqual(phonesIn(readFileSync(join(root, 'test/fixtures/directory/listing.html'), 'utf8')).phones, ['790000000', '65000000']);
  assert.deepEqual(phonesIn('<body><a href="tel:%2B962%2079%20111%202222">x</a><a href="https://wa.me/962783334444">w</a><p>+962 (0) 6 551 0555, order 0790123456789</p></body>').phones.sort(), ['65510555', '783334444', '791112222']);
});

test('directory pages: robots.txt is followed, social networks and Google are left to the person, errors are not findings', async () => {
  const s = await startStaticServer(join(root, 'test/fixtures/directory')); const L = (name, url, state = 'listed') => ({ name, url, state, date: '2026-12-24' });
  try {
    const r = await readListings([L('Good', s.origin + '/listing.html'), L('Other number', s.origin + '/other-number.html'), L('Closed', s.origin + '/private/listing.html'), L('Gone', s.origin + '/nothing.html'), L('Facebook', 'https://www.facebook.com/x'), L('Maps', 'https://maps.google.com/x'), L('Not there', s.origin + '/listing.html', 'missing')], { names: ['عيادة الاختبار'], now: D2 });
    const by = Object.fromEntries(r.map((x) => [x.name, x.page]));
    assert.deepEqual(by.Good, { date: '2026-12-24', nameFound: true, phones: ['790000000', '65000000'] }); assert.match(by.Closed.error, /robots/); assert.match(by.Gone.error, /404/); assert.match(by.Facebook.error, /yourself/); assert.match(by.Maps.error, /yourself/); assert.equal(by['Not there'], undefined);
    const f = offsiteOf({ site: { host: 'x.test' }, stats: { phones: ['790000000'] } }, { listings: r }, { names: ['عيادة الاختبار'] }).items.find((i) => i.id === 'listings_details');
    assert.equal(f.state, 'info'); assert.match(f.en, /Other number/); assert.ok(!/Good|Closed|Gone/.test(f.en));
  } finally { await s.close(); }
});

test('the map results: one search each at the list of places, the first three names, answers kept with their real date, the key never leaves', async () => {
  const cacheDir = join(mkdtempSync(join(tmpdir(), 'pack-')), 'suggest'); let calls = 0;
  const f = async (url, o) => { calls++; assert.equal(url, 'https://google.serper.dev/places'); const q = JSON.parse(o.body).q; return { ok: true, status: 200, json: async () => ({ places: q === 'b' ? [] : [{ title: 'مركز السن', address: 'x', cid: '1' }, { title: 'Test Clinic' }, { title: 'Third' }, { title: 'Fourth' }] }) }; };
  const r = await readPack('a\nb\na', { key: 'SERPER-SECRET', cacheDir, fetch: f }); assert.equal(calls, 2); assert.equal(r.calls, 2);
  assert.deepEqual(r.rows.map((x) => [x.q, x.names]), [['a', ['مركز السن', 'Test Clinic', 'Third']], ['b', []]]); assert.equal(r.date, new Date().toISOString().slice(0, 10)); assert.ok(!JSON.stringify(r).includes('SECRET'));
  const again = await readPack(['a'], { key: 'SERPER-SECRET', cacheDir, fetch: f }); assert.equal(calls, 2); assert.equal(again.calls, 0); assert.ok(again.date);
  await assert.rejects(readPack('a', { key: '' }), /Serper key/); await assert.rejects(readPack('', { key: 'x' }), /main searches/);
});

test('the reports: facts from outside are added without a new crawl, change no score, and phone numbers stay out of the sync text', async () => {
  let hits = 0; const s = await startStaticServer(join(root, 'test/fixtures/site'), { onRequest: () => { hits++; return false; } }); const origin = s.origin.replace('localhost', '127.0.0.1'); const outDir = mkdtempSync(join(tmpdir(), 'offrep-'));
  try {
    const first = await runAuditJob({ url: origin + '/', maxPages: 10, psi: false, whatsapp: '962700000000', outDir });
    const read = (x) => readFileSync(x, 'utf8'); assert.match(read(first.files.full), /were not checked in this report/); assert.ok(!read(first.files.mini).includes('Off the website: Google profile'), 'the short report leaves an empty section out'); assert.equal(first.summary.offsite, null);
    const data = cleanOffsite({ ...FORM, profile: { ...FORM.profile, website: origin } }, {}, D2); hits = 0;
    const r = updateOffsite(first.files.json, (R) => offsiteOf(R, data, { names: data.names }));
    assert.equal(hits, 0, 'the website is not read again'); assert.deepEqual(r.summary.scores, first.summary.scores); assert.equal(r.summary.grade, first.summary.grade); assert.deepEqual(r.files, first.files);
    const full = read(r.files.full); const mini = read(r.files.mini);
    for (const t of ['Nobody has claimed the profile', 'لا أحد يدير الملف', '24/12/2026', '24 Dec 2026', 'Not measured', 'answer/7091', 'The same phone number on the profile and the website']) assert.ok(full.includes(t), t);
    assert.ok(mini.includes('Nobody has claimed the profile') && !mini.includes('Not measured</span></span></td>')); assert.ok(full.includes('wa.me/962700000000') || mini.includes('wa.me/962700000000'), 'the report button keeps its number');
    const md = auditMd(r).md; assert.match(md, /Off the website: \d+ to fix/); assert.ok(!/79\s?0?00\s?0000|790000000/.test(md)); assert.match(auditMd(first).md, /not measured/);
    const again = await runAuditJob({ url: origin + '/', maxPages: 10, psi: false, outDir, offsite: () => { throw new Error('broken'); } }); assert.equal(again.summary.offsite, null, 'an unreadable file never stops an audit');
    assert.ok(existsSync(again.files.full));
  } finally { await s.close(); }
});

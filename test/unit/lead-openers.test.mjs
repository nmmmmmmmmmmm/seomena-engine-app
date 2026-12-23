import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { leadOpener, generateAll, leadSteps, priceAnswer, checkOpener, OFFER_39, waLink, toLeadInput, notesLine, SAW } from '../../app/backend/lead.mjs';

const fx = JSON.parse(readFileSync(new URL('../../fixtures/lead-openers.json', import.meta.url), 'utf8'));

test('fixture offer line matches the app', () => assert.equal(OFFER_39, fx.offerLine));

for (const c of fx.cases) {
  test(`${c.id}: opener is byte-identical`, () => assert.equal(leadOpener(c.input), c.expectedOpener));
  test(`${c.id}: same text through the form path`, () => {
    const i = c.input; const is = i.issue || {};
    const form = { query: i.query, name: i.name, rank: String(i.rank), rating: String(i.rating), reviews: String(i.reviews), leaderReviews: String(i.leaderReviews),
      leaderLabel: i.leaderLabel || '', leaderVerb: i.leaderVerb || '', audience: i.audience || 'customers',
      issueType: is.type || 'none', issueCode: is.code || '', issueCategory: is.category || '', issueSeek: is.seek || '' };
    const g = generateAll(form);
    assert.equal(g.opener, c.expectedOpener);
    assert.deepEqual(g.warnings, [], 'fixture openers must raise no warnings');
  });
  test(`${c.id}: three steps and the offer line`, () => {
    const s = leadSteps(c.input);
    assert.equal(s.ids.length, 3);
    assert.ok(s.text.startsWith('أهلين، هاي الخطوات الثلاث:\n1. '));
    assert.ok(s.text.endsWith(fx.offerLine));
    assert.match(s.text, /\n3\. /);
  });
}

test('steps follow the order address, reviews, category, low rating, photos', () => {
  const byId = Object.fromEntries(fx.cases.map((c) => [c.id, c.input]));
  assert.deepEqual(leadSteps(byId['lead-01']).ids, ['pluscode', 'reviews', 'photos']);
  assert.deepEqual(leadSteps(byId['lead-03']).ids, ['reviews', 'lowRating', 'photos']);
  assert.deepEqual(leadSteps(byId['lead-04']).ids, ['reviews', 'category', 'photos']);
  assert.deepEqual(leadSteps(byId['lead-10']).ids, ['coords', 'reviews', 'photos']);
  const s = leadSteps(byId['lead-01']).text;
  assert.ok(s.includes('عندكم 6 تقييمات بمعدل 4.8، وهذا ممتاز، بس أعلى شركة بنفس البحث عندها 528.'));
  assert.ok(s.includes('برمز (XVP8+VMR)'));
});

test('a lead that is already the leader still gets three steps', () => {
  const s = leadSteps({ query: 'x', name: 'y', rank: 1, rating: 4.9, reviews: 900, leaderReviews: 900, issue: null });
  assert.deepEqual(s.ids, ['reviews', 'photos', 'hours']);
  assert.ok(s.text.includes('عندكم 900 تقييم بمعدل 4.9، وهذا ممتاز. ابعتوا'));
});

test('price answer uses the v3.1 prices', () => {
  const p = priceAnswer();
  assert.ok(p.includes('39 دينار مرة وحدة'));
  assert.ok(p.includes('200 دينار شهريًا، و160 أول 3 شهور، بدون عقد سنوي'));
  assert.ok(p.includes('وما منوعد بترتيب'));
});

test('opener checks catch links, prices, calls and phone numbers', () => {
  assert.equal(checkOpener('مرحبا https://seo-mena.com').length, 1);
  assert.equal(checkOpener('مرحبا seo-mena.com').length, 1);
  assert.equal(checkOpener('السعر 39 دينار').length, 1);
  assert.equal(checkOpener('رح نتصل فيك بكرا').length, 1);
  assert.equal(checkOpener('ممكن اتصال سريع؟').length, 1);
  assert.equal(checkOpener('رقمي 0791234567').length, 1);
  assert.equal(checkOpener('بتجيبلكم اتصالات أكثر من جوجل، والزبون بيقارن قبل ما يتصل').length, 0);
});

test('wa.me link encodes the text and keeps only digits of the number', () => {
  assert.equal(waLink('+962 7 9833 5584', 'مرحبا'), 'https://wa.me/962798335584?text=%D9%85%D8%B1%D8%AD%D8%A8%D8%A7');
});

test('form with no issue gives issue null', () => assert.equal(toLeadInput({ issueType: 'none' }).issue, null));

test('notes line for the bot: only what the form shows or what was ticked', () => {
  const p = (o) => toLeadInput({ query: 'صيانة مكيفات', name: 'النور | للتكييف', rank: 5, rating: 4.7, reviews: 12, leaderReviews: 340, ...o });
  assert.equal(notesLine(p({ issueType: 'pluscode', issueCode: 'P7W6+27' }), '0791234567', ['services']), '/notes النور للتكييف | صيانة مكيفات | 962791234567 | عنوان: P7W6+27، تقييمات 12/340، خدمات');
  assert.equal(notesLine(p({ issueType: 'category', issueCategory: 'متجر، عام' }), '', []), '/notes النور للتكييف | صيانة مكيفات |  | فئة: متجر عام، تقييمات 12/340');
  assert.equal(notesLine(p({ reviews: 900 }), '', []), '', 'he leads and nothing was seen: no line');
  assert.equal(notesLine(p({ reviews: 4, leaderReviews: 4 }), '', ['nonsense', 'dup']), '/notes النور للتكييف | صيانة مكيفات |  | تقييمات 4، مكرر');
  assert.equal(Object.keys(SAW).length, 10);
});

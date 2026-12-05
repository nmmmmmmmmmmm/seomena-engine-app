import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMapsText, phoneToIntl } from '../../app/backend/lead.mjs';

// Text as copied from a Google Maps result card (fictional businesses).
const samples = [
  {
    id: 'Arabic UI, separate rating and review lines, plus code, 07 phone',
    text: `شركة النجمة لنقل الأثاث
4.8
(54)
شركة نقل أثاث · XVP8+VMR، عمّان
مفتوح ⋅ يغلق 10 م
07 9833 5584`,
    want: { name: 'شركة النجمة لنقل الأثاث', rating: 4.8, reviews: 54, category: 'شركة نقل أثاث', plusCode: 'XVP8+VMR', phone: '962798335584', issue: { type: 'pluscode', code: 'XVP8+VMR' } },
  },
  {
    id: 'English UI, rating and reviews on one line, +962 phone, street address',
    text: `Al Waha Plumbing
5.0(11)
Plumber · Mecca St 45
Open 24 hours · +962 7 9555 1234`,
    want: { name: 'Al Waha Plumbing', rating: 5, reviews: 11, category: 'Plumber', address: 'Mecca St 45', plusCode: '', phone: '962795551234', issue: null },
  },
  {
    id: 'Arabic UI with Arabic-Indic digits and no address (service area)',
    text: `ستوديو اللمعة
٥٫٠
(١٩)
خدمة تظليل زجاج السيارات
مغلق ⋅ يفتح ٩ ص
٠٧٩ ١٢٣ ٤٥٦٧`,
    want: { name: 'ستوديو اللمعة', rating: 5, reviews: 19, category: 'خدمة تظليل زجاج السيارات', address: '', phone: '962791234567', issue: { type: 'noaddr' } },
  },
  {
    id: 'English UI, reviews with thousands separator, Unnamed Road',
    text: `Al Wafa Garage
4.6 ★★★★★ (1,240)
Auto repair shop · Unnamed Road, Amman
Closed · Opens 8 AM Sat
079 444 5566`,
    want: { name: 'Al Wafa Garage', rating: 4.6, reviews: 1240, category: 'Auto repair shop', phone: '962794445566', issue: { type: 'unnamed' } },
  },
  {
    id: 'English UI, coordinates as address, 00962 phone',
    text: `Al Sahm Mobiles
4.7
(150)
Cell phone store · 31.9539, 35.9106
Open · Closes 11 PM
00962 78 765 4321`,
    want: { name: 'Al Sahm Mobiles', rating: 4.7, reviews: 150, category: 'Cell phone store', phone: '962787654321', issue: { type: 'coords' } },
  },
  {
    id: 'Arabic UI, "Sponsored" line first, plus code after street-less city',
    text: `مُموَّل
مفروشات الياسمين
4.0 (25)
محل تنجيد · W2J9+3R عمان
+962 79 000 1122`,
    want: { name: 'مفروشات الياسمين', rating: 4, reviews: 25, category: 'محل تنجيد', plusCode: 'W2J9+3R', phone: '962790001122', issue: { type: 'pluscode', code: 'W2J9+3R' } },
  },
  {
    id: 'English UI, "(54 reviews)", street address that also has a plus code later',
    text: `Al Qimma Movers
3.2 (54 reviews)
Moving company · Al Madina Al Munawwara St, Amman
Open 24 hours
06 555 0101`,
    want: { name: 'Al Qimma Movers', rating: 3.2, reviews: 54, category: 'Moving company', issue: null, phone: '96265550101' },
  },
  {
    id: 'Arabic UI, rating line with stars word, no phone',
    text: `حضانة البراعم
4.5 نجوم
(17)
حضانة · شارع الجامعة، عمّان
مفتوح ⋅ يغلق 3 م`,
    want: { name: 'حضانة البراعم', rating: 4.5, reviews: 17, category: 'حضانة', phone: '', issue: null },
  },
];

for (const s of samples) {
  test(s.id, () => {
    const r = parseMapsText(s.text);
    for (const [k, v] of Object.entries(s.want)) assert.deepEqual(r[k], v, `${k}: got ${JSON.stringify(r[k])}`);
  });
}

test('phone formats normalise to the international form', () => {
  assert.equal(phoneToIntl('07 9833 5584'), '962798335584');
  assert.equal(phoneToIntl('+962 7 9833 5584'), '962798335584');
  assert.equal(phoneToIntl('+962 (0) 79 833 5584'), '962798335584');
  assert.equal(phoneToIntl('00962798335584'), '962798335584');
});

test('empty paste gives empty fields', () => {
  const r = parseMapsText('');
  assert.equal(r.name, ''); assert.equal(r.rating, null); assert.equal(r.issue, null);
});

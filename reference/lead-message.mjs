// Reference implementation of the Google Maps lead opener (ported from the Python script used for
// WhatsApp batches 3 to 5, Nov to Dec 2026). The app's Lead check screen must produce the same text.
// Rules: no links in the first message, no calls, no prices in the opener, Jordanian Arabic, signed by Abdelrahman.

// Arabic count words for reviews.
export function reviewsWord(n) {
  n = Number(n);
  if (n === 1) return 'تقييم واحد';
  if (n === 2) return 'تقييمين';
  if (n <= 10) return `${n} تقييمات`;
  return `${n} تقييم`;
}

/**
 * @param {object} p
 * @param {string} p.query        Arabic search phrase as typed on Google Maps, e.g. 'شركات نقل عفش'
 * @param {string} p.name         Business name as shown on Maps (short form)
 * @param {number} p.rank         Position in the Maps list for that search (1 = first)
 * @param {number} p.rating       Star rating, e.g. 4.8
 * @param {number} p.reviews      Number of reviews
 * @param {number} p.leaderReviews Most reviews among the first 20 results of the same search
 * @param {string} [p.leaderLabel='أعلى محل بنفس البحث']  How to name the leader, e.g. 'أعلى شركة بنفس البحث'
 * @param {string} [p.leaderVerb='عنده']  'عنده' (masculine) or 'عندها' (feminine leader label)
 * @param {'customers'|'parents'} [p.audience='customers']
 * @param {object} [p.issue]      One profile problem: {type:'pluscode', code:'XWHC+JV'} | {type:'noaddr'} | {type:'coords'}
 *                                | {type:'unnamed'} | {type:'category', category:'مكتب الشركات', seek:'نقل عفش'} | null
 * @param {string} [p.city='بعمّان']
 */
export function leadOpener(p) {
  const leaderLabel = p.leaderLabel || 'أعلى محل بنفس البحث';
  const leaderVerb = p.leaderVerb || 'عنده';
  const city = p.city || 'بعمّان';
  const cust = p.audience === 'parents' ? 'الأهل بيقارنوا التقييمات قبل ما يتصلوا' : 'الزبون بيقارن التقييمات قبل ما يتصل';
  const rating = Number(p.rating), n = Number(p.reviews), rank = Number(p.rank);
  const rt = rating.toFixed(1); // always one decimal, e.g. 4.0, 5.0
  let s = `مرحبا، معك عبدالرحمن من سيو مينا. بحثت على خرائط جوجل عن ${p.query} ${city} وشفت ${p.name}`;
  if (rank === 1) s += '، وكان ترتيبكم الأول بالقائمة';
  else if (rank >= 4) s += `، وكان ترتيبكم ${rank} بالقائمة`;
  s += '.';
  const f = [];
  const iss = p.issue || null;
  if (iss && iss.type === 'category') f.push(`التصنيف الرئيسي على جوجل «${iss.category}»، ومين بيدوّر على ${iss.seek} ممكن ما يشوفكم`);
  if (rating < 4.2) f.push(`التقييم ${rt}، و${cust}`);
  if (n * 3 < Number(p.leaderReviews)) f.push(`عندكم ${reviewsWord(n)}، و${leaderLabel} ${leaderVerb} ${p.leaderReviews}`);
  if (f.length < 2 && iss) {
    if (iss.type === 'pluscode') f.push(`العنوان ظاهر كرمز (${iss.code}) مش اسم شارع`);
    else if (iss.type === 'noaddr') f.push('ما في عنوان شارع ظاهر على البروفايل');
    else if (iss.type === 'coords') f.push('العنوان ظاهر كأرقام إحداثيات مش اسم شارع');
    else if (iss.type === 'unnamed') f.push('العنوان ظاهر Unnamed Road مش اسم شارع');
  }
  const facts = f.slice(0, 2);
  if (!facts.length) facts.push(`عندكم ${reviewsWord(n)}، و${cust}`);
  const ratingPraised = rating >= 4.6 && !facts.some((x) => x.startsWith('التقييم'));
  s += (ratingPraised ? ` التقييم ${rt} وهذا ممتاز، بس ` : ' بس ') + facts.join('، و') + '.';
  s += ' عندي 3 خطوات بسيطة بتجيبلكم اتصالات أكثر من جوجل. بتحبوا أبعتلكم ياهم؟ مجانًا وبدون أي التزام.';
  return s;
}

// The paid offer line added after the 3 free steps (price list v3.1, frozen until 14 Jan 2027).
export const OFFER_39 = 'إذا ما في وقت، منعملها عنكم خلال 3 أيام بـ39 دينار مرة وحدة: الاسم والتصنيف، العنوان، الخدمات، الصور، ورابط تقييم مع رسالة شكر جاهزة. والدفع بعد ما تشوفوا الشغل.';

// wa.me link that opens WhatsApp with the text ready; the user presses Send.
export const waLink = (phone, text) => `https://wa.me/${String(phone).replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;

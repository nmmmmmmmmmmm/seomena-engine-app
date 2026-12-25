// What a website audit cannot see: the Google profile, reviews, directories, Google's map results and the sites AI answers cite.
//
// Why it is here: Google names relevance, distance and prominence (links, number of reviews, rating) as what decides local results, so a
// report about the website alone says little about local search. Sources, read on 24 Dec 2026 (the pages show no date of their own):
//   LOCAL https://support.google.com/business/answer/7091     how local results are ranked and what to complete on a profile
//   RULES https://support.google.com/business/answer/3038177  name, phone, website and category of a profile
//
// Where the facts come from (every line says which, with its date):
//   person  typed in by somebody who looked at the public profile (lookup: at the directories). Google Maps is not scraped.
//   page    read from the public directory page that was named, following robots.txt
//   google  the first three places of Google's map results (Serper)
//   ai      the app's own AI visibility run
// A thing nobody looked at is "not measured", never "missing". Something seen without anything to compare it with is "info".
// Nothing here changes the website score.
import { phoneOf } from './phone.js';
const RULES = 'https://support.google.com/business/answer/3038177'; const LOCAL = 'https://support.google.com/business/answer/7091';
const BY = {
  person: ['seen on the profile by a person', 'اطّلع شخص على الملف'], lookup: ['looked up by a person', 'بحث شخص عنها بنفسه'], page: ['read from the listing page', 'قُرئت من صفحة الدليل'],
  google: ['Google results page, through Serper', 'صفحة نتائج جوجل عبر Serper'], ai: ['our AI visibility run', 'فحصنا للظهور في إجابات الذكاء الاصطناعي'],
};

// One spelling for the usual variants: أ إ آ ا, ة ه, ى ي, ؤ و, ئ ي, «عبد الرحمن» and «عبدالرحمن», «أبو ميزر» and «أبوميزر», "Al-Hayat" and "Alhayat".
const norm = (s) => String(s || '').toLowerCase().normalize('NFKC').replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ء/g, '').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ')
  .replace(/(?<!\p{L})(عبد|ابو|ابن|ام)\s+(?=\p{L}{2})/gu, '$1').replace(/(?<![a-z])(abdul|abdel|abd el|abd al|abu|al|el)\s+(?=[a-z]{3})/g, (m) => m.replace(/\s+/g, '')).replace(/\s+/g, ' ').trim();
const wordsOf = (s) => norm(s).split(' ').filter(Boolean);
const bare = (w) => (/^ال[\u0621-\u064A]{2,}$/.test(w) ? w.slice(2) : w);
const isArabic = (s) => /[\u0621-\u064A]/.test(String(s || '')); const isLatin = (s) => /[a-z]/i.test(String(s || ''));
/** Are all words of a in b? The Arabic "the" (ال) makes no difference. */
const within = (a, b) => { const B = new Set(wordsOf(b).map(bare)); const A = wordsOf(a).map(bare); return A.length > 0 && A.every((x) => B.has(x)); };
// Words that say what a business does or where it is, and titles. What is left is the name: «عيادة الدكتورة لينا حداد», «د. لينا حداد» and "Dr. Lina Haddad" are the same people.
const COMMON = new Set(('the and of for in a al el dr drs doctor doctors prof professor clinic clinics center centre centers centres polyclinic medical dental dentist dentists dentistry orthodontics orthodontic implants implant braces veneers whitening health healthcare care specialist specialists specialized specialty company co office shop store hospital group physiotherapy physio physical therapy rehabilitation rehab dermatology dermatologist skin laser cosmetic beauty aesthetic aesthetics eye eyes optics optical orthopedic orthopaedic orthopedics pediatric surgery pharmacy lab laboratory jordan amman '
  + 'عياده عيادات مركز مراكز مجمع مستشفي طبي طبيه طب اسنان سن صحي صحه طبيب طبيبه اطبا دكتور دكتوره دكاتره د ا بروفيسور بروفيسوره اختصاصي اختصاصيه اخصايي اخصاييه استشاري استشاريه جلديه جلد ليزر تجميل تجميليه بشره عيون بصريات عظام مفاصل نسايي نساييه نسا اطفال جراحه علاج طبيعي تاهيل تقويم زراعه تبييض صيدليه مختبر في و من عمان اردن شركه مكتب محل موسسه').split(' '));
const plainWord = (w) => { const x = bare(w); if (COMMON.has(x)) return x; const y = x.replace(/^(?:وال|بال|لل|ل|و)(?=[\u0621-\u064A]{2})/, ''); return COMMON.has(y) ? y : /^al[a-z]{4,}$/.test(x) ? x.slice(2) : x; };
/** The words that make a name, without the kind of business, titles and places. */
export const ownWords = (s) => [...new Set(wordsOf(s).map(plainWord).filter((w) => !COMMON.has(w)))];
// Two places with one name are still two places when their work differs: «مركز الحياة للعلاج الطبيعي» and «مستشفى الحياة».
const KIND = [['dental', /^(dental|dentist|dentists|dentistry|orthodontics?|implants?|braces|veneers|اسنان|سن|تقويم)$/], ['skin', /^(dermatolog(y|ist)|skin|laser|جلديه|بشره|ليزر)$/], ['eye', /^(eyes?|عيون)$/], ['optics', /^(optics|optical|بصريات)$/], ['physio', /^(physio|physiotherapy|physical|rehab|rehabilitation|طبيعي|تاهيل)$/], ['bones', /^(orthopa?edics?|عظام|مفاصل)$/], ['hospital', /^(hospital|مستشفي)$/], ['pharmacy', /^(pharmacy|صيدليه)$/], ['lab', /^(lab|laboratory|مختبر)$/], ['women', /^(نسايي|نساييه|نسا)$/]];
const kindsOf = (s) => { const W = wordsOf(s).map(plainWord); return KIND.filter(([, re]) => W.some((w) => re.test(w))).map(([k]) => k); };
const HOUSE = ['optics', 'hospital', 'pharmacy', 'lab']; // a pharmacy is never the clinic of the same name
const otherWork = (a, b) => { const x = kindsOf(a); const y = kindsOf(b); return HOUSE.some((k) => x.includes(k) !== y.includes(k)) || (x.length > 0 && y.length > 0 && !x.some((k) => y.includes(k))); };
/** "Khateeb" and "Khatib", "Mohammad" and "Mohammed": the same letters without vowels, for long words of a name in Latin letters. */
const bones = (w) => (/^[a-z]{5,}$/.test(w) ? w.replace(/ou|oo|ee|[aeiouy]/g, '').replace(/(.)\1+/g, '$1') : w); const sameWord = (x, y, loose) => x === y || (loose && bones(x).length >= 3 && bones(x) === bones(y));
/** What a name says before the first stroke: "Ortho Sport Clinic - Dr. Asad Ahmad" → "Ortho Sport Clinic". */
const heads = (s) => { const x = String(s || '').split(/\s[-–—|:·]\s|[|()،,]/)[0].trim(); return x && x !== String(s || '').trim() ? [s, x] : [s]; };
function sameWhole(a, b) {
  // A name in two languages is compared by the half the other name is written in.
  const inOne = (list, other) => { const ar = other.every(isArabic); const la = !other.some(isArabic); const cut = list.filter((w) => (ar ? isArabic(w) : la ? !isArabic(w) : true)); return cut.length ? cut : list; };
  const A0 = ownWords(a); const B0 = ownWords(b); const A = inOne(A0, B0); const B = inOne(B0, A0); if (!A.length || !B.length) return !A.length && !B.length && within(a, b) && within(b, a); // "Amman Dental Center" has no word of its own: the same as a whole, or not the same
  const has = (list, w) => list.some((x) => sameWord(x, w, true)); const [few, many] = A.length <= B.length ? [A, B] : [B, A];
  if (few.length >= 2) return few.every((w) => has(many, w)); // first name and family name
  // One word of its own ("Smile", «النور») is in many names: then no other word may be left over, and the work must not differ.
  return !otherWork(a, b) && (many.length === 1 ? few[0] === many[0] : many.join('') === few[0]);
}
/** Do two names in the same script belong to one business? */
const sameName = (a, b) => heads(a).some((x) => heads(b).some((y) => sameWhole(x, y)));
/** Does a text name this business? The words of its own stand close together, a single one beside the kind of business ("Smile Clinic", not "service with a smile. Clinic nearby"). */
export const namesIt = (text, names) => {
  const parts = String(text || '').split(/[.!?؟\n|•·]+/).map((x) => wordsOf(x).map(plainWord)).filter((x) => x.length);
  return (names || []).some((n) => {
    const own = ownWords(n); const all = wordsOf(n).map(plainWord); const near = (W, list, far) => W.some((w, i) => w === list[0] && list.every((x) => W.slice(Math.max(0, i - far), i + far + 1).includes(x)));
    if (!own.length) return parts.some((W) => all.length > 1 && W.join(' ').includes(all.join(' '))); if (own.length >= 2) return parts.some((W) => near(W, own, 6)); const kind = all.filter((w) => COMMON.has(w) && w.length > 1);
    return parts.some((W) => W.some((w, i) => w === own[0] && (!kind.length || kind.some((k) => W[i - 1] === k || W[i + 1] === k || W[i - 2] === k || W[i + 2] === k))));
  });
};
export { phoneOf };
const hostOf = (u) => { try { return new URL(/^https?:/i.test(u) ? u : 'https://' + u).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };
const SOCIAL = /(^|\.)(facebook|instagram|tiktok|linkedin|x|twitter|snapchat|youtube|linktr|wa|whatsapp)\.(com|me|ee|be)$/;
// Categories that say little about the work. "Medical center" and "hospital" are left out: for many places they are the exact one.
const GENERAL = /^(medical clinic|clinic|doctor|health|عياده|عياده طبيه|طبيب|صحه)$/;
const NO_LINK = /^(no|none|-|لا)$/i;
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const num = (x) => (Number.isInteger(x) ? x.toLocaleString('en-US') : x.toFixed(1));
const both = (a) => ({ en: a.join(', '), ar: a.join('، ') });

/**
 * @param {object} data  { profile, reviews, rivals, listings, pack }, as app/backend/offsite.mjs saves it
 * @param {object} site  { host, phones, names }: from the audit; names in Arabic and English
 * @param {object|null} ai  { date, sites: [{ host, answers }] }: sites cited in AI answers that left the business out
 * @returns {{ items: {id,part,state:'fix'|'ok'|'info'|'unknown',weight,en,ar,fixEn,fixAr,date,byEn,byAr,source}[], fix, ok, info, unknown, measured }}
 *          weight says what to do first (3 = first).
 */
export function checkOffsite(data = {}, { host = '', phones = [], names = [] } = {}, ai = null) {
  const items = []; const P = data.profile || {}; const R = data.reviews || {}; const own = new Set(phones.map(phoneOf).filter(Boolean)); const site = host.toLowerCase().replace(/^www\./, '').replace(/:\d+$/, '');
  const put = (id, part, state, text, o = {}) => items.push({ id, part, state, weight: state === 'fix' ? o.weight || 1 : 0, en: text[0], ar: text[1], fixEn: o.fix ? o.fix[0] : '', fixAr: o.fix ? o.fix[1] : '', date: state === 'unknown' ? null : o.date || null, byEn: state !== 'unknown' && o.by ? BY[o.by][0] : '', byAr: state !== 'unknown' && o.by ? BY[o.by][1] : '', source: o.source || null });

  // ---- The Google profile
  // Every fact keeps the day somebody looked at it, so a small correction does not make the others look new.
  const FIELD = { gbp_missing: 'found', gbp_claimed: 'claimed', gbp_name: 'name', gbp_category: 'category', gbp_phone: 'phone', gbp_website: 'website', gbp_hours: 'hours', gbp_photos: 'photos' }; const dayOf = (block, field) => (block.dates && block.dates[field]) || block.date;
  const profile = (id, state, text, o = {}) => put(id, 'profile', state, text, { date: dayOf(P, FIELD[id]), by: 'person', source: LOCAL, ...o });
  if (P.found === 'no') profile('gbp_missing', 'fix', ['No Google Business Profile was found', 'لم نجد ملفاً للمنشأة على جوجل (Google Business Profile)'], { weight: 3, fix: ['Create and verify a free profile. Without it the business cannot show in Google’s map results.', 'أنشئوا ملفاً مجانياً ووثّقوه. بدونه لا تظهر المنشأة في نتائج خرائط جوجل.'] });
  else if (P.found !== 'yes') profile('gbp_missing', 'unknown', ['Google Business Profile', 'الملف على جوجل (Google Business Profile)']);
  else {
    const yesNo = (id, v, topic, ok, bad, weight, fix) => (v === 'yes' ? profile(id, 'ok', ok) : v === 'no' ? profile(id, 'fix', bad, { weight, fix }) : profile(id, 'unknown', topic));
    yesNo('gbp_claimed', P.claimed, ['Is the profile claimed by the owner?', 'هل المالك يدير الملف؟'], ['The owner manages the profile', 'المالك يدير الملف'], ['Nobody has claimed the profile (Google asks “Own this business?”)', 'لا أحد يدير الملف (تعرض جوجل عبارة «هل تملك هذا النشاط التجاري؟»)'], 3, ['Claim and verify it, so you can keep the details right and answer reviews.', 'اطلبوا ملكية الملف ووثّقوه لتستطيعوا تصحيح البيانات والرد على التقييمات.']);
    const topicName = ['Name on the profile', 'الاسم في الملف'];
    const comparable = names.filter((n) => (isArabic(P.name) && isArabic(n)) || (isLatin(P.name) && isLatin(n)));
    if (!P.name) profile('gbp_name', 'unknown', topicName);
    else if (!comparable.length) profile('gbp_name', 'info', [`Name on the profile: ${P.name}`, `الاسم في الملف: ${P.name}`], { source: RULES });
    else {
      // Words that none of the saved names has. A name in both languages is fine when both halves are saved names.
      const saved = new Set(names.flatMap((n) => wordsOf(n).map(plainWord))); const extra = [...new Set(wordsOf(P.name).map(plainWord))].filter((w) => !saved.has(w) && !/^(dr|د|دكتور|دكتوره|clinics?|cent(er|re)s?|عياد(ه|ات)|مركز)$/.test(w)).length;
      const services = new Set(wordsOf(P.name).map(plainWord).filter((w) => !saved.has(w) && /^(implants?|braces|veneers|whitening|laser|filler|botox|orthodontics|زراعه|تقويم|تبييض|ليزر|فيلر|بوتوكس|فينير)$/.test(w))).size;
      if (!comparable.some((n) => sameName(n, P.name))) profile('gbp_name', 'fix', [`The profile uses another name («${P.name}»)`, `الاسم في الملف مختلف («${P.name}»)`], { weight: 2, source: RULES, fix: ['Use the same real name on the sign, the website and the profile.', 'استخدموا الاسم الحقيقي نفسه على اللافتة والموقع والملف.'] });
      else if (extra >= 3 || services >= 2) profile('gbp_name', 'fix', [`The name on the profile is longer than the business name («${P.name}»)`, `الاسم في الملف أطول من اسم المنشأة («${P.name}»)`], { weight: 2, source: RULES, fix: ['Keep only what is on the sign. Google does not allow added services or places in the name and can suspend the profile for it.', 'اتركوا فقط ما هو مكتوب على اللافتة. لا تسمح جوجل بإضافة خدمات أو أماكن إلى الاسم، وقد توقف الملف بسبب ذلك.'] });
      else profile('gbp_name', 'ok', ['The profile uses the real name', 'الملف يستخدم الاسم الحقيقي'], { source: RULES });
    }
    if (!P.category) profile('gbp_category', 'unknown', ['Main category', 'الفئة الرئيسية']);
    else if (GENERAL.test(norm(P.category))) profile('gbp_category', 'fix', [`The main category is general («${P.category}»)`, `الفئة الرئيسية عامة («${P.category}»)`], { weight: 2, source: RULES, fix: ['If a more exact category fits, choose it, for example Dental clinic or Dermatologist.', 'إذا كانت هناك فئة أدق تناسبكم فاختاروها، مثل «عيادة أسنان» أو «طبيب أمراض جلدية».'] });
    else profile('gbp_category', 'ok', [`Main category: ${P.category}`, `الفئة الرئيسية: ${P.category}`], { source: RULES });
    if (!P.phone) profile('gbp_phone', 'unknown', ['Phone number on the profile', 'رقم الهاتف في الملف']);
    else if (!own.size) profile('gbp_phone', 'info', ['The profile has a phone number; we found none on the website to compare it with', 'في الملف رقم هاتف، ولم نجد رقماً في الموقع للمقارنة'], { source: RULES });
    else if (own.has(phoneOf(P.phone))) profile('gbp_phone', 'ok', ['The same phone number on the profile and the website', 'رقم الهاتف نفسه في الملف والموقع'], { source: RULES });
    else profile('gbp_phone', 'fix', ['We did not find the phone number of the profile on the website', 'لم نجد رقم الهاتف المكتوب في الملف داخل الموقع'], { weight: 2, source: RULES, fix: ['Show the number of this location in both places.', 'اعرضوا رقم هذا الفرع نفسه في المكانين.'] });
    const link = hostOf(P.website || ''); const none = NO_LINK.test(String(P.website || '').trim()); const fixLink = ['Link the profile to the website.', 'اربطوا الملف بالموقع.'];
    if (!P.website) profile('gbp_website', 'unknown', ['Website link on the profile', 'رابط الموقع في الملف']);
    else if (none) profile('gbp_website', 'fix', ['The profile has no website link', 'الملف بدون رابط للموقع'], { weight: 2, source: RULES, fix: fixLink });
    else if (site && (link === site || link.endsWith('.' + site) || site.endsWith('.' + link))) profile('gbp_website', 'ok', ['The profile links to this website', 'الملف يربط بهذا الموقع'], { source: RULES });
    else if (SOCIAL.test(link)) profile('gbp_website', 'fix', ['The profile links to a social media page, not to the website', 'الملف يربط بصفحة تواصل اجتماعي وليس بالموقع'], { weight: 2, source: RULES, fix: fixLink });
    else profile('gbp_website', 'fix', [`The profile links to another address (${link})`, `الملف يربط بعنوان آخر (${link})`], { weight: 2, source: RULES, fix: fixLink });
    yesNo('gbp_hours', P.hours, ['Opening hours on the profile', 'ساعات العمل في الملف'], ['The profile shows opening hours', 'ساعات العمل موجودة في الملف'], ['No opening hours on the profile', 'لا توجد ساعات عمل في الملف'], 2, ['Add the hours, also for holidays and Ramadan.', 'أضيفوا ساعات العمل، وأيضاً في العطل ورمضان.']);
    yesNo('gbp_photos', P.photos, ['Photos on the profile', 'الصور في الملف'], ['The profile has photos of the business', 'في الملف صور للمنشأة'], ['No photos from the business on the profile', 'لا توجد في الملف صور من المنشأة نفسها'], 1, ['Add real photos: the entrance, the rooms, the team.', 'أضيفوا صوراً حقيقية: المدخل والغرف والفريق.']);
  }

  // ---- Reviews, beside the businesses that stand above it in the map results
  const older = (...days) => days.flat().filter(Boolean).sort()[0]; // a comparison is as old as its oldest number
  const reviews = (id, state, text, o = {}) => put(id, 'reviews', state, text, { date: dayOf(R, 'replies'), by: 'person', source: LOCAL, ...o });
  const rivals = (data.rivals || []).filter((x) => x && x.name); const counts = rivals.map((x) => x.count).filter(Number.isFinite); const stars = rivals.map((x) => x.rating).filter(Number.isFinite);
  const beside = (list, v) => (list.length === 1 ? [`the competitor has ${v}`, `ولدى المنافس ${v}`] : [`the middle of ${list.length} competitors is ${v}`, `والقيمة الوسطى عند ${list.length === 2 ? 'منافسَين' : list.length + ' منافسين'} هي ${v}`]);
  const seenOn = (field, key) => ({ date: older(dayOf(R, field), rivals.filter((x) => Number.isFinite(x[key])).map((x) => x.date)) });
  if (!Number.isFinite(R.count)) reviews('reviews_count', 'unknown', ['Number of Google reviews', 'عدد تقييمات جوجل']);
  else if (!counts.length) reviews('reviews_count', 'info', [`Google reviews: ${num(R.count)}`, `عدد تقييمات جوجل: ${num(R.count)}`], seenOn('count', 'count'));
  else { const m = Math.round(median(counts)); const t = beside(counts, num(m)); const low = R.count < m * 0.8 && m - R.count >= 5; /* 119 beside 120 is no difference */ reviews('reviews_count', low ? 'fix' : 'ok', [`Google reviews: ${num(R.count)}; ${t[0]}`, `عدد تقييمات جوجل: ${num(R.count)}، ${t[1]}`], low ? { weight: 3, fix: ['Ask every customer for an honest review, with the direct link. Never buy reviews and never ask only the happy ones.', 'اطلبوا من كل عميل تقييماً صادقاً مع الرابط المباشر. لا تشتروا التقييمات، ولا تطلبوها من الراضين فقط.'], ...seenOn('count', 'count') } : seenOn('count', 'count')); }
  if (!Number.isFinite(R.rating)) reviews('reviews_rating', 'unknown', ['Google rating', 'درجة التقييم على جوجل']);
  else if (!stars.length) reviews('reviews_rating', 'info', [`Google rating: ${num(R.rating)} of 5`, `درجة التقييم على جوجل: ${num(R.rating)} من 5`], seenOn('rating', 'rating'));
  else { const m = median(stars); const t = beside(stars, num(m)); const low = Math.round((m - R.rating) * 100) > 20; reviews('reviews_rating', low ? 'fix' : 'ok', [`Google rating: ${num(R.rating)} of 5; ${t[0]}`, `درجة التقييم على جوجل: ${num(R.rating)} من 5، ${t[1]}`], low ? { weight: 2, fix: ['Read the low reviews, solve what they name and answer them politely.', 'اقرؤوا التقييمات المنخفضة وعالجوا أسبابها وردّوا عليها بلطف.'], ...seenOn('rating', 'rating') } : seenOn('rating', 'rating')); }
  if (R.replies === 'yes') reviews('reviews_replies', 'ok', ['The business answers its reviews', 'المنشأة تردّ على التقييمات']);
  else if (R.replies === 'no') reviews('reviews_replies', 'fix', ['The newest reviews have no answer from the business', 'أحدث التقييمات بدون ردّ من المنشأة'], { weight: 1, fix: ['Answer every review, the good and the bad.', 'ردّوا على كل تقييم، الجيد والسيئ.'] });
  else reviews('reviews_replies', 'unknown', ['Answers to reviews', 'الردود على التقييمات']);

  // ---- Google's map results for the main searches: the first three places. No places in the answer means that nothing was read, not that Google shows none.
  // Not standing there is noted, not called a mistake. Measured on 26 Dec 2026 with three real answers for Amman: the same search without a place and with the
  // centre of Amman as the place shared 6 of 10 places and none of the first three, and with the place set the first two stood within 100 metres of it.
  const pack = data.pack && Array.isArray(data.pack.rows) && data.pack.rows.length ? data.pack : null; const shown = pack ? pack.rows.filter((r) => (r.names || []).length) : [];
  const map = (state, text, o = {}) => put('map_box', 'map', state, text, { date: pack && pack.date, by: 'google', source: LOCAL, ...o });
  const none = pack ? pack.rows.length - shown.length : 0; const rest = none ? [`; ${none === 1 ? '1 search' : `${none} searches`} brought no places`, `؛ عمليات بحث لم تصلنا أماكنها: ${none}`] : ['', ''];
  if (!pack) map('unknown', ['Place in Google’s map results', 'الظهور في نتائج خرائط جوجل']);
  else if (!shown.length) map('unknown', ['Place in Google’s map results: the answer held no places', 'الظهور في نتائج خرائط جوجل: لم تصلنا أي أماكن']);
  else if (!names.length && !P.name) map('info', [`Searches with places on Google’s map: ${shown.length}. No business name was given to look for${rest[0]}`, `عمليات البحث التي ظهرت فيها أماكن على خريطة جوجل: ${shown.length}، ولم يُحدَّد اسم المنشأة للبحث عنه${rest[1]}`]);
  else {
    const all = [...names, P.name].filter(Boolean); const has = (r) => r.names.some((n) => all.some((x) => sameName(n, x))); const out = shown.filter((r) => !has(r)); const others = [...new Set(out.flatMap((r) => r.names))].slice(0, 4);
    map(out.length ? 'info' : 'ok', [`Among the first three places on Google’s map for ${shown.length - out.length} of ${shown.length} main searches, asked without a place${rest[0]}`, `ضمن أول ثلاثة أماكن على خريطة جوجل في ${shown.length - out.length} من ${shown.length} من عمليات البحث الرئيسية، من دون تحديد مكان الباحث${rest[1]}`],
      out.length ? { fix: [`Shown there: ${both(others).en}. Google orders this list mostly by the distance to the searcher, so it is another one in every part of the city. Open the map on a phone near the business before you call this a problem.`, `يظهر هناك: ${both(others).ar}. ترتّب جوجل هذه القائمة غالباً بحسب المسافة من الباحث، فهي تختلف من حيّ إلى آخر. افتحوا الخريطة من هاتف قرب المنشأة قبل أن تعدّوا ذلك مشكلة.`] } : {});
  }

  // ---- Directories and other profiles
  const L = (data.listings || []).filter((x) => x && x.name && (x.state === 'listed' || x.state === 'missing')); const listed = L.filter((x) => x.state === 'listed'); const missing = L.filter((x) => x.state === 'missing'); const oldest = (a) => a.map((x) => x.date).filter(Boolean).sort()[0] || null;
  if (!L.length) put('listings', 'listings', 'unknown', ['Directories and other profiles', 'الأدلة والملفات الأخرى']);
  else put('listings', 'listings', missing.length ? 'fix' : 'ok', [`Listed in ${listed.length} of ${L.length} places we looked at`, `موجود في ${listed.length} من ${L.length} من الأماكن التي بحثنا فيها`], { weight: 2, date: oldest(L), by: 'lookup', fix: missing.length ? [`Not there yet: ${both(missing.map((x) => x.name)).en}.`, `غير موجود بعد في: ${both(missing.map((x) => x.name)).ar}.`] : null });
  // A directory page often shows the directory's own phone number, or hides the number behind a button. So a difference is something to look at, not a mistake.
  const read = listed.filter((x) => x.page && x.page.date); const look = read.filter((x) => (names.length && x.page.nameFound === false) || (own.size && !(x.page.phones || []).some((p) => own.has(phoneOf(p)))));
  if (read.length && (names.length || own.size)) put('listings_details', 'listings', look.length ? 'info' : 'ok', look.length ? [`Please look at: ${both(look.map((x) => x.name)).en}. We did not find the name and phone number of the website there`, `راجعوا: ${both(look.map((x) => x.name)).ar}. لم نجد هناك الاسم ورقم الهاتف المكتوبين في الموقع`] : [`The same name and phone number as on the website: ${both(read.map((x) => x.name)).en}`, `الاسم ورقم الهاتف مطابقان للموقع في: ${both(read.map((x) => x.name)).ar}`], { date: oldest(read.map((x) => x.page)), by: 'page' });

  // ---- Sites that AI answers cite
  const S = ai && Array.isArray(ai.sites) ? ai.sites.map((x) => ({ ...x, host: String(x.host || '').replace(/^www\./, '') })).filter((x) => x.host && x.host !== site && !x.host.endsWith('.' + site)) : null;
  const cited = (state, text, o = {}) => put('ai_sources', 'ai', state, text, { date: ai && ai.date, by: 'ai', ...o });
  if (!S) cited('unknown', ['Sites that AI answers cite', 'المواقع التي تستند إليها إجابات الذكاء الاصطناعي']);
  else if (!S.length) cited('ok', ['No AI answer that left the business out cited another site', 'لا توجد إجابة ذكاء اصطناعي أهملت المنشأة واستندت إلى موقع آخر']);
  else { const h = both(S.slice(0, 5).map((x) => x.host)); cited('fix', [`AI answers that leave the business out cite: ${h.en}`, `إجابات الذكاء الاصطناعي التي لا تذكر المنشأة تستند إلى: ${h.ar}`], { weight: 1, fix: ['Get listed or named on the ones that fit your work.', 'اعملوا على وجود المنشأة في المواقع المناسبة منها.'] }); }

  const count = (s) => items.filter((i) => i.state === s).length;
  return { items, fix: count('fix'), ok: count('ok'), info: count('info'), unknown: count('unknown'), measured: items.some((i) => i.state !== 'unknown') };
}

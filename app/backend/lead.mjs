// Lead check: Google Maps paste parser, opener (reference implementation, unchanged), three steps, price answer, checks.
import { leadOpener, reviewsWord, OFFER_39, waLink } from '../../reference/lead-message.mjs';
import { PRICES } from '../config/prices.mjs';

export { leadOpener, reviewsWord, OFFER_39, waLink };

export const ISSUE_TYPES = ['none', 'pluscode', 'noaddr', 'coords', 'unnamed', 'category'];
export const LEADER_LABELS = ['أعلى محل بنفس البحث', 'أعلى شركة بنفس البحث'];

// ---------- Google Maps paste parser ----------
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'; const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
export function normDigits(s) {
  return String(s || '')
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/٫/g, '.').replace(/٬/g, ',')
    .replace(/[‎‏‪-‮⁦-⁩  ]/g, (c) => (c === ' ' || c === ' ' ? ' ' : ''));
}
const PLUS_RE = /(?:^|[^A-Z0-9+])([23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,3})(?![A-Z0-9])/i;
const COORD_RE = /-?\d{1,2}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}|\d{1,2}°\s?\d{1,2}'\s?[\d.]+"?\s?[NS]/i;
const PHONE_RE = /(?:\+|00)\s?962[\s-]?(?:\(0\)[\s-]?)?[5-9](?:[\s-]?\d){7,8}(?!\d)|(?<!\d)0[5-9](?:[\s-]?\d){7,8}(?!\d)/;
const HOURS_RE = /\b(open|opens|closed|closes|open 24 hours|temporarily closed|permanently closed)\b|مفتوح|مغلق|يفتح|يغلق|يُغلق|يُفتح|على مدار 24 ساعة|مغلق مؤقتًا/i;
const NOISE_RE = /^(sponsored|ad|إعلان|مُموَّل|ممول|website|directions|الموقع الإلكتروني|الاتجاهات|اتجاهات|call|اتصال|save|حفظ|share|مشاركة|nearby|send to phone|order online|book online|reserve a table|menu|القائمة|طلب أونلاين|حجز|dine-in|takeout|delivery|no reviews|لا توجد مراجعات)$/i;
const RATING_ONLY = /^([1-5][.,]\d)\s*(?:★+|\s*stars?|\s*نجوم)?$/i;

export function phoneToIntl(s) {
  let d = String(s || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('9620')) d = '962' + d.slice(4);
  if (d.startsWith('0')) d = '962' + d.slice(1);
  return d;
}

/**
 * Parse the text of a business card copied from Google Maps (Arabic or English UI).
 * Returns the fields it could find; anything else stays empty for the user to fill in.
 */
export function parseMapsText(text) {
  const out = { name: '', rating: null, reviews: null, category: '', address: '', plusCode: '', phone: '', issue: null };
  const raw = normDigits(text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const lines = [];
  for (const l of raw) {
    // Split "Moving company · XVP8+VMR, Amman" style lines into segments.
    const segs = l.split(/\s*[·⋅•|]\s*/).map((x) => x.trim()).filter(Boolean);
    lines.push({ text: l, segs });
  }
  const used = new Set();
  const addressSegs = [];

  // Rating and reviews: "4.8", "(54)", "4.8(54)", "4.8 ★★★★★ (1,234)", "4.8 (54 reviews)", "٤٫٨ (٥٤)".
  for (let i = 0; i < lines.length && out.rating == null; i++) {
    const t = lines[i].text;
    const m = /(?:^|\s)([1-5][.,]\d)\s*(?:★|☆|\s)*\(?\s*([\d,.\s]+)?\s*(?:reviews?|مراجعات|مراجعة|تقييمات|تقييم)?\s*\)?/i.exec(t);
    if (m && (RATING_ONLY.test(t) || /\(\s*[\d,.\s]+\s*\)/.test(t) || /reviews?|مراجع|تقييم/i.test(t))) {
      out.rating = Number(m[1].replace(',', '.'));
      used.add(i);
      const r = /\(\s*([\d][\d,.\s]*)\s*(?:reviews?|مراجعات|مراجعة|تقييمات|تقييم)?\s*\)/i.exec(t) || /([\d][\d,.]*)\s*(?:reviews?|مراجعات|مراجعة|تقييمات|تقييم)/i.exec(t.slice(m.index + m[0].indexOf(m[1]) + m[1].length));
      if (r) out.reviews = Number(r[1].replace(/[,.\s]/g, ''));
      else if (lines[i + 1] && /^\(\s*[\d,.\s]+\s*\)$/.test(lines[i + 1].text)) { out.reviews = Number(lines[i + 1].text.replace(/\D/g, '')); used.add(i + 1); }
      // Category and address can follow on the same line after a separator.
      const rest = lines[i].segs.slice(1).filter((s) => !/^\(?[\d,.\s]+\)?$/.test(s) && !/^[$€£]+$|^JOD|دينار/.test(s));
      if (rest.length) { if (!out.category && !PLUS_RE.test(rest[0]) && !/\d{2,}/.test(rest[0])) out.category = rest.shift(); addressSegs.push(...rest); }
    }
  }
  if (out.reviews == null) {
    const i = lines.findIndex((l, n) => !used.has(n) && /^\(\s*[\d,.\s]+\s*\)$/.test(l.text));
    if (i >= 0) { out.reviews = Number(lines[i].text.replace(/\D/g, '')); used.add(i); }
  }

  // Phone.
  for (let i = 0; i < lines.length; i++) {
    const m = PHONE_RE.exec(lines[i].text);
    if (m) { out.phone = phoneToIntl(m[0]); if (lines[i].text.replace(m[0], '').replace(/[\s·⋅•|]/g, '').length < 3) used.add(i); break; }
  }

  // Name: first line that is not rating, hours, noise, phone or a bare category/address line with separators.
  for (let i = 0; i < lines.length; i++) {
    if (used.has(i)) continue;
    const t = lines[i].text;
    if (NOISE_RE.test(t) || HOURS_RE.test(t) || PHONE_RE.test(t) || RATING_ONLY.test(t) || /^\(?[\d,.\s]+\)?$/.test(t)) continue;
    if (lines[i].segs.length > 1) continue;
    out.name = t; used.add(i); break;
  }

  // Category / address lines: segments with a separator, not opening hours.
  for (let i = 0; i < lines.length; i++) {
    if (used.has(i)) continue;
    const l = lines[i];
    if (HOURS_RE.test(l.segs[0]) || NOISE_RE.test(l.text) || PHONE_RE.test(l.text)) continue;
    if (l.segs.length > 1) {
      const segs = l.segs.filter((s) => !HOURS_RE.test(s) && !/^[$€£]+$|^JOD|دينار/.test(s));
      if (!out.category && segs[0] && !PLUS_RE.test(segs[0]) && !/\d{2,}/.test(segs[0])) out.category = segs.shift();
      addressSegs.push(...segs); used.add(i);
    } else if (!out.category && !PLUS_RE.test(l.text) && !COORD_RE.test(l.text) && !/\d/.test(l.text) && !/unnamed road/i.test(l.text) && l.text.length < 60 && out.name) {
      out.category = l.text; used.add(i);
    } else if (PLUS_RE.test(l.text) || COORD_RE.test(l.text) || /unnamed road|شارع|street|st\.|road|عمّان|عمان|amman/i.test(l.text)) {
      addressSegs.push(l.text); used.add(i);
    }
  }
  out.address = addressSegs.filter((s) => !HOURS_RE.test(s) && !PHONE_RE.test(s)).join('، ').trim();

  const all = lines.map((l) => l.text).join('\n');
  const pc = PLUS_RE.exec(out.address || all);
  if (pc) out.plusCode = pc[1].toUpperCase();
  if (/unnamed road/i.test(out.address)) out.issue = { type: 'unnamed' };
  else if (COORD_RE.test(out.address)) out.issue = { type: 'coords' };
  else if (out.plusCode && out.address.toUpperCase().indexOf(out.plusCode) >= 0 && out.address.toUpperCase().indexOf(out.plusCode) < 3) out.issue = { type: 'pluscode', code: out.plusCode };
  else if (out.plusCode && !/شارع|street|st\.|road|rd\.|ش\./i.test(out.address)) out.issue = { type: 'pluscode', code: out.plusCode };
  else if (!out.address && out.category) out.issue = { type: 'noaddr' };
  return out;
}

// ---------- Form → generator input ----------
export function toLeadInput(f) {
  const issue = !f.issueType || f.issueType === 'none' ? null
    : f.issueType === 'pluscode' ? { type: 'pluscode', code: String(f.issueCode || '').trim() }
      : f.issueType === 'category' ? { type: 'category', category: String(f.issueCategory || '').trim(), seek: String(f.issueSeek || '').trim() }
        : { type: f.issueType };
  const p = {
    query: String(f.query || '').trim(), name: String(f.name || '').trim(), rank: Number(f.rank), rating: Number(f.rating),
    reviews: Number(f.reviews), leaderReviews: Number(f.leaderReviews), issue,
  };
  if (f.leaderLabel) p.leaderLabel = String(f.leaderLabel).trim();
  if (f.leaderVerb) p.leaderVerb = f.leaderVerb;
  if (f.audience === 'parents') p.audience = 'parents';
  return p;
}

// ---------- Three steps (after the owner says yes) ----------
const STEP = {
  pluscode: (p) => `العنوان: على جوجل عنوانكم بيبدأ برمز (${p.issue.code}) قبل اسم الشارع. خلّوه زي ما بيحكيه الزبون: عمّان، اسم الشارع، مع اسم المبنى أو أقرب معلم. هاي بتاخد 5 دقايق.`,
  noaddr: () => 'العنوان: البروفايل ما فيه عنوان شارع ظاهر. إذا بتشتغلوا عند الزبون، حطّوا منطقة الخدمة (عمّان والمناطق اللي بتغطّوها)، وإذا عندكم محل حطّوا العنوان زي ما بيحكيه الزبون مع أقرب معلم.',
  coords: () => 'العنوان: عنوانكم ظاهر كأرقام إحداثيات مش اسم شارع. خلّوه زي ما بيحكيه الزبون: عمّان، اسم الشارع، مع اسم المبنى أو أقرب معلم.',
  unnamed: () => 'العنوان: عنوانكم ظاهر Unnamed Road مش اسم شارع. خلّوه زي ما بيحكيه الزبون: عمّان، اسم الشارع، مع اسم المبنى أو أقرب معلم.',
  reviews: (p) => {
    const rt = Number(p.rating).toFixed(1);
    const praise = Number(p.rating) >= 4.6 ? '، وهذا ممتاز' : '';
    const label = p.leaderLabel || 'أعلى محل بنفس البحث'; const verb = p.leaderVerb || 'عنده';
    const vs = Number(p.leaderReviews) > Number(p.reviews) ? `، بس ${label} ${verb} ${p.leaderReviews}` : '';
    return `التقييمات: عندكم ${reviewsWord(p.reviews)} بمعدل ${rt}${praise}${vs}. ابعتوا رابط التقييم لكل زبون على واتساب بعد الخدمة مباشرة، وردّوا على كل تقييم. خلّوا الهدف 10 تقييمات جديدة هالشهر.`;
  },
  category: (p) => `التصنيف: التصنيف الرئيسي على جوجل «${p.issue.category}»، ومين بيدوّر على ${p.issue.seek} ممكن ما يشوفكم. خلّوا التصنيف الرئيسي أقرب اشي لشغلكم الفعلي، وضيفوا الباقي كتصنيفات إضافية.`,
  lowRating: (p) => `الرد على التقييمات: معدلكم ${Number(p.rating).toFixed(1)}، والتقييمات الأخيرة أول اشي بيشوفه الزبون. ردّوا بهدوء على السلبية منها: اعتذار، وشو تغيّر عندكم (إذا فعلًا تغيّر)، ورقم للتواصل.`,
  photos: () => 'الخدمات والصور: ضيفوا كل خدمة لحالها مع وصف قصير، وصور حقيقية حديثة للشغل والمحل (بدون وجوه زباين).',
  // Not in docs/LEAD-MESSAGES.md: used only when fewer than three steps apply (see the README).
  hours: () => 'ساعات الدوام: تأكدوا إن ساعات الدوام على جوجل مزبوطة، وضيفوا ساعات خاصة للأعياد والعطل، عشان الزبون ما يلاقيكم مسكّرين وانتو فاتحين.',
};

/** Returns { ids, text } with exactly three numbered steps and the offer line. */
export function leadSteps(p) {
  const ids = [];
  const t = p.issue && p.issue.type;
  if (t === 'pluscode' || t === 'noaddr' || t === 'coords' || t === 'unnamed') ids.push(t);
  ids.push('reviews'); // always useful; the comparison with the leader is left out when they lead

  if (t === 'category') ids.push('category');
  if (Number(p.rating) < 4.2) ids.push('lowRating');
  ids.push('photos');
  if (ids.length < 3) ids.push('hours');
  const pick = ids.slice(0, 3);
  const text = 'أهلين، هاي الخطوات الثلاث:\n' + pick.map((id, i) => `${i + 1}. ${STEP[id](p)}`).join('\n') + '\n\n' + OFFER_39;
  return { ids: pick, text };
}

// ---------- Notes page ----------
// The line for our Telegram bot ("/notes name | trade | phone | notes"). The bot answers with the shop's own page,
// seo-mena.com/g/CODE: each note with its steps, and "do it for me" for 39 JOD. Every note is a statement about his page,
// so only what the form shows, or what was ticked after looking at the page, goes in.
export const SAW = { hours: 'دوام', services: 'خدمات', photos: 'صور', reply: 'ردود', web: 'موقع', desc: 'وصف', phone: 'رقم', area: 'مناطق', dup: 'مكرر', name: 'اسم' };
export function notesLine(p, phone = '', saw = []) {
  const c = (s) => String(s || '').replace(/[|،,;؛:\n]/g, ' ').replace(/\s+/g, ' ').trim(), t = p.issue && p.issue.type, notes = [];
  if (t === 'pluscode') notes.push(p.issue.code ? `عنوان: ${c(p.issue.code)}` : 'عنوان');
  else if (t === 'noaddr' || t === 'coords' || t === 'unnamed') notes.push('عنوان');
  if (t === 'category') notes.push(p.issue.category ? `فئة: ${c(p.issue.category)}` : 'فئة');
  const own = Number(p.reviews), top = Number(p.leaderReviews);
  if (top > own) notes.push(`تقييمات ${own}/${top}`); else if (own < 10) notes.push(`تقييمات ${own}`);
  for (const k of saw) if (SAW[k]) notes.push(SAW[k]);
  return notes.length ? `/notes ${c(p.name)} | ${c(p.query)} | ${phoneToIntl(phone)} | ${notes.join('، ')}` : '';
}

// ---------- Price answer ----------
export function priceAnswer(P = PRICES) {
  const local = P.plans.find((x) => x.id === 'local');
  return `أسعارنا:
1. إعداد ملفكم على جوجل: ${P.setup.once} دينار مرة وحدة، وبنخلّصه خلال ${P.setup.days} أيام عمل (الاسم والتصنيف، العنوان، ساعات الدوام، الخدمات، الصور، ورابط تقييم مع رسالة شكر جاهزة).
2. الباقة المحلية الشهرية: ${local.monthly} دينار شهريًا، و${local.intro} أول ${local.introMonths} شهور، بدون عقد سنوي. بتشمل إدارة الملف (4 منشورات بالشهر ورد على كل تقييم)، موقع من 5 صفحات، وتقرير شهري بالمكالمات وطلبات الاتجاهات.

التحسن على الملف عادة بيبين خلال أسابيع بالمكالمات، وما منوعد بترتيب. والدفع بعد ما تشوفوا الشغل.`;
}

// ---------- Opener checks (red warnings) ----------
export function checkOpener(text) {
  const t = normDigits(text);
  const w = [];
  if (/https?:\/\/|www\.|wa\.me|\b[a-z0-9-]+\.(com|net|org|jo|io|co)\b/i.test(t)) w.push('Contains a link. The first message must not have links.');
  if (/دينار|\bJOD\b|\bJD\b|\$|€|سعر|أسعار|price/i.test(t)) w.push('Contains a price. The first message must not mention prices.');
  if (/(^|[^؀-ۿ])(ب|و|ف)?(اتصال|نتصل|بنتصل|رح نتصل|منتصل)(?![؀-ۿ])/.test(t)) w.push('Mentions a call («اتصال» / «نتصل»). The owner cannot take calls.');
  if (/\d(?:[\s-]?\d){6,}/.test(t)) w.push('Contains a phone number.');
  return w;
}

// Everything the Lead check screen shows, from the form.
export function generateAll(form) {
  const p = toLeadInput(form);
  const opener = leadOpener(p);
  return { input: p, opener, chars: [...opener].length, warnings: checkOpener(opener), notes: notesLine(p, form.phone, form.saw), steps: leadSteps(p).text, price: priceAnswer() };
}

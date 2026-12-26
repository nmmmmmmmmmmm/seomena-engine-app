// Facts that people found by hand on clinic websites in Amman (25 Dec 2026) and the engine had missed: the city, the point on the map, figures that only
// a script fills in, pictures whose alt text is the name of a file, template code inside the markup.
// Method: everything is read from the code of the page. Nothing is asked on the network and nothing is guessed: when the page does not say it clearly, the
// function returns nothing. How often each one stands on 29 recorded clinic websites is written in research/RULES-EVIDENCE.md.
const factAttr = (e, n) => String(e.getAttribute(n) || '').trim();
const factText = (e) => String(e.textContent || '').replace(/\s+/g, ' ').trim();

// ---------- the city ----------
/** One spelling for all: no short vowels, stretching strokes or accents; one form of alef, ya and ta marbuta. «عُمان» with its vowel is the country. */
const plainWords = (t) => String(t || '').replace(/ع\u064Fمان/g, 'سلطنة عمان').normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640\u200c-\u200f]/g, '').replace(/ٱ/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ');
// Cities as titles and pages write them (after plainWords). A letter may stand in front («بعمان»). «عمان» after Muscat or «سلطنة» is Oman; "salt" alone is a
// seasoning; «العيون الزرقاء» are blue eyes. Towns whose Arabic name is an everyday word (الخبر, جنين) are known by their English name only.
const FACT_CITIES = [
  ['Amman', 'عمّان', /(?<![a-z])amman(?![a-z])|(?<!(?:سلطنه|مسقط|صلاله|صحار|نزوي|السيب)[\s،,-]{1,4})(?<!\p{L})و?[بلف]?عمان(?!\p{L})/giu],
  ['Irbid', 'إربد', /(?<![a-z])irb[ie]d(?![a-z])|(?<!\p{L})و?[بلف]?اربد(?!\p{L})/giu],
  ['Zarqa', 'الزرقاء', /(?<![a-z])(?:al[- ]?|az[- ]?)?z[ae]r[qk]a(?![a-z])|(?<!(?:العيون|العين|العدسات|الاشعه|السماء)\s)(?<!\p{L})(?:و?[بف]?ال|و?لل)زرقاء?(?!\p{L})/giu],
  ['Aqaba', 'العقبة', /(?<![a-z])(?:al[- ]?)?aqaba(?![a-z])|(?<!\p{L})(?:و?[بف]?ال|و?لل)عقبه(?!\p{L})/giu],
  ['Madaba', 'مادبا', /(?<![a-z])madaba(?![a-z])|(?<!\p{L})و?[بلف]?مادبا(?!\p{L})/giu],
  ['Salt', 'السلط', /(?<![a-z])(?:as|al)[- ]salt(?![a-z])|(?<![a-z])salt city(?![a-z])|(?<![a-z])salt\s*[,،|–-]\s*(?:al[- ]?balqa\w*|jordan|[a-z]+ [a-z]+ st)|(?<![a-z])in salt(?=\s*(?:$|[,،.|–-]|jordan|city))|(?<!\p{L})(?:و?[بف]?ال|و?لل)سلط(?!\p{L})/giu],
  ['Jerash', 'جرش', /(?<![a-z])jerash(?![a-z])|(?<!\p{L})و?[بلف]?جرش(?!\p{L})/giu],
  ['Mafraq', 'المفرق', /(?<![a-z])(?:al[- ]?)?mafra[qk](?![a-z])|(?<!\p{L})(?:و?[بف]?ال|و?لل)مفرق(?!\p{L})/giu],
  ['Karak', 'الكرك', /(?<![a-z])(?:al[- ]?)?k[ae]rak(?![a-z])|(?<!\p{L})(?:و?[بف]?ال|و?لل)كرك(?!\p{L})/giu],
  ['Ajloun', 'عجلون', /(?<![a-z])ajlou?n(?![a-z])|(?<!\p{L})و?[بلف]?عجلون(?!\p{L})/giu],
  ['Ramtha', 'الرمثا', /(?<![a-z])(?:al[- ]?|ar[- ]?)?ramtha(?![a-z])|(?<!\p{L})(?:و?[بف]?ال|و?لل)رمثا(?!\p{L})/giu],
  ['Russeifa', 'الرصيفة', /(?<![a-z])(?:al[- ]?|ar[- ]?)?rus+ei?i?f[ae]h?(?![a-z])|(?<!\p{L})(?:و?[بف]?ال|و?لل)رصيفه(?!\p{L})/giu],
  ["Ma'an", 'معان', /(?<![a-z])ma['’]an(?![a-z])|(?<!\p{L})(?:مدينه|محافظه) معان(?!\p{L})/giu],
  ['Tafilah', 'الطفيلة', /(?<![a-z])(?:al[- ]?|at[- ]?)?tafil[ae]h?(?![a-z])|(?<!\p{L})(?:و?[بف]?ال|و?لل)طفيله(?!\p{L})/giu],
  ...[['Ramallah', 'رام الله', 'ramallah', 'رام الله'], ['Nablus', 'نابلس', 'nablus', 'نابلس'], ['Hebron', 'الخليل', 'hebron', 'مدينه الخليل'], ['Bethlehem', 'بيت لحم', 'bethlehem', 'بيت لحم'], ['Jerusalem', 'القدس', 'jerusalem', 'القدس'], ['Jenin', 'جنين', 'jenin', 'مدينه جنين'], ['Tulkarm', 'طولكرم', 'tulkare?m', 'طولكرم'], ['Gaza', 'غزة', 'gaza', 'غزه'],
    ['Riyadh', 'الرياض', 'riyadh', 'الرياض'], ['Jeddah', 'جدة', 'jeddah', 'مدينه جده|بجده|في جده'], ['Dammam', 'الدمام', 'dammam', 'الدمام'], ['Khobar', 'الخبر', '(?:al[- ]?)?khobar', 'مدينه الخبر'], ['Makkah', 'مكة المكرمة', 'makkah al[- ]mukarramah', 'مكه المكرمه'], ['Madinah', 'المدينة المنورة', 'al[- ]madinah', 'المدينه المنوره'],
    ['Dubai', 'دبي', 'dubai', 'دبي'], ['Abu Dhabi', 'أبوظبي', 'abu dhabi', 'ابو ?ظبي'], ['Sharjah', 'الشارقة', 'sharjah', 'الشارقه'], ['Ajman', 'عجمان', 'ajman', 'عجمان'], ['Doha', 'الدوحة', 'doha', 'الدوحه'], ['Kuwait', 'الكويت', 'kuwait', 'الكويت'], ['Bahrain', 'البحرين', 'manama|bahrain', 'المنامه|البحرين'],
    ['Muscat', 'مسقط', 'muscat', 'مسقط'], ['Salalah', 'صلالة', 'salalah', 'صلاله'], ['Beirut', 'بيروت', 'beirut', 'بيروت'], ['Damascus', 'دمشق', 'damascus', 'دمشق'], ['Aleppo', 'حلب', 'aleppo', 'مدينه حلب'], ['Baghdad', 'بغداد', 'baghdad', 'بغداد'], ['Erbil', 'أربيل', 'erbil', 'اربيل'], ['Basra', 'البصرة', 'basrah?', 'البصره'], ['Cairo', 'القاهرة', 'cairo', 'القاهره'], ['Alexandria', 'الإسكندرية', 'alexandria', 'الاسكندريه'],
    ['Istanbul', 'إسطنبول', 'istanbul', 'اسطنبول'], ['London', 'لندن', 'london', 'لندن'], ['Berlin', 'برلين', 'berlin', 'برلين']].map(([en, ar, latin, arabic]) => [en, ar, new RegExp(`(?<![a-z])(?:${latin})(?![a-z])|(?<!\\p{L})و?[بلف]?(?:${arabic})(?!\\p{L})`, 'giu')]),
];
// Parts and streets of Amman: a title with one of them says where the clinic is. "Dr. Rabia" and "Gardens of Smiles" are names.
const FACT_DISTRICTS = new RegExp(`(?<![a-z])(?:${[
  'k[hu]*ilda', 'k[hu]*alda', 'abdou?n', 'abdoon', '(?:al[- ]?)?sw[ea]i?f[iy]+e?h?', '(?:al[- ]?)?swaif[iy]+eh', '(?:al[- ]?)?shm[ea]i?sani', '(?:al[- ]?)?shmaisani', 'gardens(?! of)', 'dabou?[qk]', '(?:al[- ]?)?jub[ea]i?ha', '(?:al[- ]?)?jubaiha', 'tab[ae]rbou?r', 'marka', '(?<!dr\\.? )(?:al[- ]?)?rab[iy]+[ae]h?', 'tla\'?a?\\s?al[- ]?ali', 'marj al[- ]?hamam', '(?:um|umm|om) (?:al[- ]?)?[uo]thaina?h?', '(?:um|umm|om) (?:al|as)[- ]?summ?aq', 'jabal \\p{L}+',
  '(?:al[- ]?)?abdali', 'd[ea]ir ghbar', '(?:al[- ]?|l)?w[ea]i?bdeh', '(?:al[- ]?)?luw?[ea]i?bdeh', 'sw[ea]i?leh', 'wadi (?:al[- ]?)?se[ei]r', 'wadi saqra', 'dahiyat? \\p{L}+', 'dahyet \\p{L}+', '(?:al[- ]?)?bayader', 'na\'?ou?r', 'sahab', 'hashmi', '(?:\\d(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth) circle', 'circle \\d', 'airport road',
  '(?:\\p{L}+[- ]){1,3}(?:street|st\\.?)(?=\\s*(?:$|[,|–-]))'].join('|')})(?![a-z])|(?<!\\p{L})و?[بلف]?(?:${[
  'خلدا', 'عبدون', 'الصويفيه', 'الشميساني', 'ال?جاردنز', 'دابوق', 'الجبيهه', 'طبربور', 'ماركا', 'الرابيه', 'تلاع العلي', 'مرج الحمام', 'ام اذينه', 'ام السماق', 'جبل \\p{L}+', 'الدوار (?:ال\\p{L}+|\\d)', 'العبدلي', 'دير غبار', 'اللويبده', 'صويلح', 'وادي السير', 'وادي صقره', 'ضاحيه \\p{L}+', 'البيادر', 'ناعور', 'سحاب', 'الهاشمي', 'طريق المطار', 'شارع \\p{L}+'].join('|')})(?!\\p{L})`, 'iu');
/** How often a text names each city: { Amman: 3 }. */
export const citiesIn = (text) => { const x = plainWords(text); return Object.fromEntries(FACT_CITIES.map(([name, , re]) => [name, (x.match(re) || []).length]).filter(([, n]) => n > 0)); };
/** Is the country named? → true for "Jordan" and «الأردن»; the university of that name does not count. */
export const namesJordan = (text) => /(?<![a-z])(?<!university of )jordan(?![a-z]| university| hospital)|(?<!\p{L})[بلو]?(?:ال)?اردن(?!\p{L})/iu.test(plainWords(text));
/** The city a website belongs to. The address in the markup decides; else the city that most pages name, twice as many as any other: a third of all pages, or two with
 *  the contact page among them, or the home page twice. A city that stands three times in the curriculum on an inner page is not the city of the clinic.
 *  counts: what citiesIn found on each page. → { en, ar } or null */
export function cityOf(counts, { locality = '', contact = [], home = null } = {}) {
  const row = (name) => { const c = FACT_CITIES.find((x) => x[0] === name); return { en: c[0], ar: c[1] }; };
  if (locality && !namesJordan(locality)) { const said = Object.keys(citiesIn(locality)); if (said.length === 1) return row(said[0]); if (!said.length) return FACT_DISTRICTS.test(plainWords(locality)) ? row('Amman') : null; }
  const all = {}; for (const c of counts) for (const k of Object.keys(c || {})) all[k] = (all[k] || 0) + 1; const beside = {}; for (const c of contact) for (const k of Object.keys(c || {})) beside[k] = 1;
  const [first, next] = Object.entries(all).sort((a, b) => b[1] - a[1]); if (!first || (next && first[1] < next[1] * 2)) return null;
  const often = counts.length < 3 ? counts.reduce((n, c) => n + ((c || {})[first[0]] || 0), 0) >= 2 : first[1] >= 2 && (first[1] * 3 >= counts.length || beside[first[0]]); return often || ((home || {})[first[0]] || 0) >= 2 ? row(first[0]) : null;
}
/** Does a title or heading say where the business is: the city, a part of Amman or a street? */
export const saysWhere = (text) => Object.keys(citiesIn(text)).length > 0 || FACT_DISTRICTS.test(plainWords(text));

// ---------- the point on the map ----------
const onEarth = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180 && (a !== 0 || b !== 0);
/** Distance in km between two points [latitude, longitude]. */
export function kmBetween(a, b) {
  const r = Math.PI / 180; const h = Math.sin(((b[0] - a[0]) * r) / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(((b[1] - a[1]) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** One number of a point as people write it: 31.9783, "31,9783", "31.9783° N", 31°58'41.9"N. Two numbers in one field are no point. */
function degreesOf(v) {
  const x = String(v ?? '').trim(); const back = (c) => (/[sw]/i.test(c || '') ? -1 : 1);
  const d = /^(\d{1,3})\s*°\s*(\d{1,2})\s*['’′]\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*(?:["”″]|''|’’)?)?\s*([nsew])?$/i.exec(x); if (d) return (+d[1] + d[2] / 60 + parseFloat(String(d[3] || 0).replace(',', '.')) / 3600) * back(d[4]);
  const n = /^([+-]?\d{1,3}(?:[.,]\d+)?)\s*°?\s*([nsew])?$/i.exec(x); return n ? parseFloat(n[1].replace(',', '.')) * back(n[2]) : NaN;
}
/** The points the code names for the business: latitude and longitude in the markup, geo.position and ICBM in the head. */
export function markupPoints(objs, doc) {
  const out = []; const take = (a, b) => { const p = [degreesOf(a), degreesOf(b)]; if (onEarth(...p)) out.push(p); };
  for (const o of objs || []) if (o && o.latitude != null && o.longitude != null) take(o.latitude, o.longitude);
  for (const m of Array.from(doc.querySelectorAll('meta'))) if (/^(geo\.position|icbm)$/i.test(factAttr(m, 'name'))) { const c = factAttr(m, 'content'); take(...(c.includes(';') ? c.split(';') : c.split(/,\s*/))); }
  return out;
}
const FACT_LL = '(-?\\d{1,3}\\.\\d{2,}),?[\\s+]?(-?\\d{1,3}\\.\\d{2,})'; const factLL = (before, after = '') => new RegExp(before + FACT_LL + after, 'i');
const FACT_Q = factLL('[?&](?:q|query|daddr|destination)=(?:loc:)?'); const FACT_PATH = factLL('/maps/(?:search|place)/', '(?=[/?]|$)'); const FACT_VIEW = factLL('[?&](?:ll|center)='); const FACT_END = factLL('^', '$');
/** The place a Google Maps address shows: [latitude, longitude, how far off the number can be in km], or null when it names the place in another way. */
function placeIn(u) {
  const pin = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(u) || FACT_Q.exec(u) || FACT_PATH.exec(u); if (pin && !/\/maps\/dir\//i.test(u)) return [pin[1], pin[2], 1]; // the pin itself
  if (/\/maps\/dir\//i.test(u)) { // a route: its end
    const stops = u.split(/\/maps\/dir\//i)[1].split(/\/@|\/data=|\?/)[0].split('/').filter(Boolean); const end = FACT_END.exec(stops[stops.length - 1] || ''); if (end) return [end[1], end[2], 1];
    const all = [...u.matchAll(/!1d(-?\d+\.\d+)!2d(-?\d+\.\d+)(?!!3d)/g)].pop(); return all ? [all[2], all[1], 1] : pin ? [pin[1], pin[2], 1] : null;
  }
  // The middle of the picture, and how much it shows. The middle of half the country says nothing.
  const name = /!2z([\w+/=-]{16,120})/.exec(u); if (name) { let said = ''; try { said = decodeURIComponent(escape(atob(name[1].replace(/-/g, '+').replace(/_/g, '/')))); } catch (e) { /* no base64 */ } const [a, b] = said.split(/\s+/).map(degreesOf); if (onEarth(a, b)) return [a, b, 1]; } // a pin set by hand carries its place in letters: 31°57'27.3"N 35°52'36.0"E
  const embed = /!1d(\d+(?:\.\d+)?)!2d(-?\d+\.\d+)!3d(-?\d+\.\d+)/.exec(u); if (embed) return embed[1] <= 15000 ? [embed[3], embed[2], Math.max(1, embed[1] / 1000)] : null;
  const seen = /@(-?\d+\.\d+),(-?\d+\.\d+),(\d+(?:\.\d+)?)(z|m)/.exec(u); if (seen) return (seen[4] === 'z' ? seen[3] >= 15 : seen[3] <= 2000) ? [seen[1], seen[2], 2] : null;
  const view = FACT_VIEW.exec(u); return view && +(/[?&]z(?:oom)?=(\d+)/i.exec(u) || [])[1] >= 15 ? [view[1], view[2], 2] : null;
}
/** The maps on a page. pins: the places they show, [latitude, longitude, how far off in km, name of the place in a link, 'frame' for a map that stands in the page].
 *  blind and blindLinks: how many maps in the page, and how many links, name their place in a way we cannot read. */
export function mapsOn(doc) {
  const pins = []; let blind = 0; let blindLinks = 0; const isMap = (u) => /google\.[a-z.]{2,7}\/maps|maps\.google\.|goo\.gl\/maps|maps\.app\.goo\.gl|g\.page\/|share\.google\//i.test(u);
  for (const e of Array.from(doc.querySelectorAll('iframe,a[href]'))) {
    let u = ['src', 'data-src', 'data-lazy-src', 'data-litespeed-src', 'data-cookieblock-src', 'data-cmp-src', 'href'].map((a) => factAttr(e, a).slice(0, 4000)).find(isMap); if (!u || /\/maps\/contrib\/|\/review\/?$|writereview/i.test(u)) continue; try { u = decodeURIComponent(u); } catch (x) { /* as it is */ }
    if (/\/maps\/?(?:\?hl=\w+)?$/i.test(u) || pins.length > 500) continue; // the front page of Google Maps
    const at = placeIn(u); const link = /^a$/i.test(e.tagName); const name = link ? ((/\/maps\/place\/([^/@?]+)/i.exec(u) || [])[1] || '').replace(/\+/g, ' ') : '';
    if (at && onEarth(+at[0], +at[1])) pins.push([+at[0], +at[1], at[2], /\d°|^[-\d.,\s]+$/.test(name) ? '' : name, link ? '' : 'frame']); else if (link) blindLinks++; else blind++;
  }
  return { pins, blind, blindLinks };
}
/** The places the maps on a page show. */
export const mapPins = (doc) => mapsOn(doc).pins;
/** How far the one point in the code is from the nearest place the website's own maps show, in km; null when they agree or when it cannot be said. */
export function pointIsOff(points, pins, blind = 0) {
  const spots = [...new Map(points.map((p) => [p.map((n) => n.toFixed(2)).join(), p])).values()]; if (spots.length !== 1 || !pins.length || blind) return null; // several branches: which one belongs to which map is not written
  let least = Infinity; for (const q of pins) { const d = kmBetween(spots[0], q); if (d <= Math.max(1.5, q[2])) return null; if (d < least) least = d; } return least;
}
// The points people find when they look up "Amman". Each one stands in the code of clinics that have nothing to do with each other (5 of the 11 websites that name a point, 24 Dec 2026).
const FACT_AMMAN = [[31.9539, 35.9106], [31.9454, 35.9284], [31.963158, 35.930359]];
/** A point that cannot be the clinic, whatever the maps say: 'swapped' (latitude and longitude of Jordan changed places) or 'middle' (the point of the city of Amman). */
export const oddPoint = (points) => (points.some(([a, b]) => a > 34.8 && a < 39.4 && b > 29 && b < 33.5) ? 'swapped' : points.some(([a, b]) => FACT_AMMAN.some(([x, y]) => Math.abs(a - x) < 0.0003 && Math.abs(b - y) < 0.0003)) ? 'middle' : '');

// ---------- figures that only a script fills in ----------
const FACT_GOALS = ['data-to-value', 'data-to', 'data-count', 'data-count-to', 'data-counter', 'data-counter-value', 'data-target', 'data-number', 'data-number-value', 'data-stop', 'data-end', 'data-endnumber', 'data-end-number', 'data-end-value', 'data-purecounter-end', 'data-final', 'data-value', 'data-val', 'data-goal', 'data-percent'];
const FACT_COUNTER = /counter|count-?up|count-?to(?!\w)|odometer/i; const FACT_FIGURE = /(?:^|[\s_-])(?:count|counts|numbers?|num|figures?|stats?|milestones?|funfacts?|percent|chart)(?=$|[\s_-])/i;
// Bars, sliders and stars keep numbers in the same places; clocks, the dialling code of a country, a discount and the steps of a visit are no figures about the business.
const FACT_BARS = /progress|slide|carousel|star|rating|tab|pagin|cart/i; const FACT_OTHER = /count-?down|timer|clock|country|discount|account|gallery|lightbox|(?:^|[\s_-])step/i;
/** The first letters an element shows, read without walking through everything below it. */
function firstLetters(e, max = 60) {
  let out = ''; const open = [e]; for (let n = 0; open.length && out.length < max && n < 80; n++) { const x = open.pop(); if (x.nodeType === 3) out += x.textContent || ''; else if (x.nodeType === 1 && !/^(script|style|template)$/i.test(x.tagName)) { out += ' '; const kids = Array.from(x.childNodes).slice(0, 40); for (let i = kids.length - 1; i >= 0; i--) open.push(kids[i]); } }
  return out.replace(/\s+/g, ' ').trim().slice(0, max);
}
/** A block that Elementor's switch hides on desktop, tablet and phone: it stands in the code and no visitor sees it (26 Dec 2026: counters in such a block were told as figures a script fills in). */
const hiddenEverywhere = (e) => { for (let x = e, n = 0; x && x.nodeType === 1 && n < 25; x = x.parentElement, n++) { const c = factAttr(x, 'class'); if (c.includes('elementor-hidden-desktop') && c.includes('elementor-hidden-tablet') && c.includes('elementor-hidden-mobile')) return true; } return false; };
/** The real figures of counters whose code says 0, another start value or nothing: ["1200", "15"]. Each one once. */
export function counterFigures(doc) {
  const out = new Set();
  for (const e of Array.from(doc.querySelectorAll(FACT_GOALS.map((a) => `[${a}]`).join(','))).slice(0, 2000)) {
    const goal = FACT_GOALS.map((a) => factAttr(e, a).slice(0, 20).replace(/[,٬\s]/g, '')).find((v) => /^\d{1,9}(?:\.\d+)?$/.test(v) && Number(v) > 1); if (!goal || /^(input|select|option|textarea|button|form|li)$/i.test(e.tagName)) continue;
    const mine = factAttr(e, 'class').slice(0, 300); const cls = mine + ' ' + factAttr(e.parentElement || e, 'class').slice(0, 300); const counter = FACT_COUNTER.test(mine); if (FACT_OTHER.test(cls) || (!counter && FACT_BARS.test(cls)) || hiddenEverywhere(e)) continue;
    const said = firstLetters(e); if (/^(?:0+(?:\.0+)?|٠+)(?![\d٠-٩.,])/.test(said) || ((counter || FACT_FIGURE.test(cls)) && (!/[\d٠-٩]/.test(said) || said === '1'))) out.add(goal);
  }
  return [...out];
}

// ---------- alt texts and markup ----------
/** An alt text that says nothing about the picture: the name a camera, a phone or a program gave the file, or a word like "image". "Photo 2 weeks after the implant" describes it. */
export function isFileName(alt) {
  const x = String(alt || '').trim(); if (/^(?:\+|00)?(?:962|0)\d{8,9}$/.test(x.replace(/[\s-]/g, ''))) return false; // a phone number shown as a picture
  return /^[^\s]*[\w)-]\.(?:jpe?g|png|webp|gif|svg|avif|heic)$/i.test(x) || /^\S.{0,80}\.(?:jpe?g|png|webp|gif|avif|heic)$/i.test(x) || /^\d{6,}$/.test(x)
    || /^(?:fb_img|img|image|dsc[nf]?|photo|pic|picture|screenshot|screen shot|untitled|unknown|received|download|unnamed|whatsapp[\s_-]image|صورة)[\s_-]*\(?\d[\d\s_.:()x-]*(?:at[\s_-]*[\d.\s()-]+)?(?:[\s_-]*(?:wa\d+|scaled|edited|copy))*[a-z]{0,2}\)?$/i.test(x)
    || /^(?:istock(?:photo)?|shutterstock|depositphotos|adobestock|gettyimages|pexels|unsplash|freepik|dreamstime)[\s_-]*[\w-]*\d/i.test(x) || /^\S+[-_](?:\d{2,4}x\d{2,4}|scaled)$/i.test(x)
    || /^(?!covid|vitamin|omega|b\d|co2|q10)(?=.{5,60}$)\p{L}[\p{L}_-]*\d{1,4}$/iu.test(x) || /^(?:slide|banner|logo|icon|frame|سلايد|لوجو)[\s_-]*\(?\d{1,4}\)?$/i.test(x)
    || /^(?:abcd+e*|asdf\w*|xxx+|test|untitled|unknown|unnamed|images?|img|photo|picture|pic|slide|banner|capture|download|صورة|صور)$/i.test(x);
}
/** Template code that stands in the markup where a value should be: {title|escape}, %%title%%, %title%, #post_title, {{ title }}, "undefined". The place for the search word of a website is meant to stay. */
export const templateHole = (text) => { const m = /\{\s*[a-z_][\w.]*\s*\|\s*[a-z_]\w*\s*\}|%%[a-z_]{3,}%%|(?<=")%[a-z_]{3,30}%|(?<=")#(?:post|page|site|separator|author|category|taxonomy|archive)_[a-z_]+|(?<=")\{\{\s*[a-z_][\w.]{1,40}\s*\}\}|(?<=")\$\{[a-z_][\w.]{1,40}\}|(?<=")\[(?:post|page|site|product)_[a-z_]+\](?=")|<\?php\b|(?<=:\s*)"(?:undefined|NaN|\[object Object\])"|(?<=")\{(?!search|query|q\}|s\}|term|keyword)[a-z_][\w.]{2,40}\}(?=")/i.exec(String(text || '')); return m ? m[0] : ''; };

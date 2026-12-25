// Facts that people found by hand on clinic websites in Amman (25 Dec 2026) and the engine had missed: the city, the point on the map, figures that only
// a script fills in, pictures whose alt text is the name of a file, template code inside the markup.
// Method: everything is read from the code of the page. Nothing is asked on the network and nothing is guessed: when the page does not say it clearly, the
// function returns nothing. How often each one stands on 29 recorded clinic websites is written in research/RULES-EVIDENCE.md.
const factAttr = (e, n) => String(e.getAttribute(n) || '').trim();
const factText = (e) => String(e.textContent || '').replace(/\s+/g, ' ').trim();

// ---------- the city ----------
// Cities of Jordan as titles and pages write them. One Arabic letter may stand in front («بعمّان»). «سلطنة عمان» is a country. "Salt" alone is a seasoning.
const FACT_CITIES = [
  ['Amman', 'عمّان', /(?<![a-z])amman(?![a-z])|(?<!سلطنة\s)(?<!\p{L})[بلو]?عمّ?ان(?!\p{L})/giu],
  ['Irbid', 'إربد', /(?<![a-z])irbid(?![a-z])|(?<!\p{L})[بلو]?[إا]ربد(?!\p{L})/giu],
  ['Zarqa', 'الزرقاء', /(?<![a-z])(?:al[- ]?)?zar[qk]a(?![a-z])|(?<!\p{L})[بو]?الزرقاء?(?!\p{L})/giu],
  ['Aqaba', 'العقبة', /(?<![a-z])(?:al[- ]?)?aqaba(?![a-z])|(?<!\p{L})[بو]?العقبة(?!\p{L})/giu],
  ['Madaba', 'مادبا', /(?<![a-z])madaba(?![a-z])|(?<!\p{L})[بلو]?م[اأ]دبا(?!\p{L})/giu],
  ['Salt', 'السلط', /(?<![a-z])(?:as|al)[- ]salt(?![a-z])|(?<!\p{L})[بو]?السلط(?!\p{L})/giu],
  ['Jerash', 'جرش', /(?<![a-z])jerash(?![a-z])|(?<!\p{L})[بلو]?جرش(?!\p{L})/giu],
];
// Parts of Amman: a title with one of them says where the clinic is.
const FACT_DISTRICTS = /(?<![a-z])(?:khalda|abdoun|sweifieh|swefieh|shmeisani|shmaisani|gardens|dabouq|jubeiha|tabarbour|marka|rabieh|rabia|tla'?a?\s?al[- ]?ali|marj al[- ]?hamam|(?:um|umm) uthaina|jabal \p{L}+|(?:\d(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth) circle)(?![a-z])|(?<!\p{L})[بلو]?(?:خلدا|عبدون|الصويفية|الشميساني|الجاردنز|دابوق|الجبيهة|طبربور|ماركا|الرابية|تلاع العلي|مرج الحمام|أم أذينة|جبل \p{L}+|الدوار (?:ال\p{L}+))(?!\p{L})/iu;
/** How often a text names each city: { Amman: 3 }. */
export const citiesIn = (text) => Object.fromEntries(FACT_CITIES.map(([name, , re]) => [name, (String(text || '').match(re) || []).length]).filter(([, n]) => n > 0));
/** The city a website belongs to, from the counts of all its pages: named twice or more, and at least twice as often as any other. → { en, ar } or null */
export function cityOf(counts) {
  const all = {}; for (const c of counts) for (const [k, n] of Object.entries(c || {})) all[k] = (all[k] || 0) + n;
  const [first, next] = Object.entries(all).sort((a, b) => b[1] - a[1]); if (!first || first[1] < 2 || (next && first[1] < next[1] * 2)) return null;
  const row = FACT_CITIES.find((c) => c[0] === first[0]); return { en: row[0], ar: row[1] };
}
/** Does a title or heading say where the business is: the city, or a part of Amman? */
export const saysWhere = (text) => Object.keys(citiesIn(text)).length > 0 || FACT_DISTRICTS.test(String(text || ''));

// ---------- the point on the map ----------
const onEarth = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180 && (a !== 0 || b !== 0);
/** Distance in km between two points [latitude, longitude]. */
export function kmBetween(a, b) {
  const r = Math.PI / 180; const h = Math.sin(((b[0] - a[0]) * r) / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(((b[1] - a[1]) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** The points the code names for the business: latitude and longitude in the markup, geo.position and ICBM in the head. */
export function markupPoints(objs, doc) {
  const out = []; const take = (a, b) => { const p = [parseFloat(a), parseFloat(b)]; if (onEarth(...p)) out.push(p); };
  for (const o of objs || []) if (o && o.latitude != null && o.longitude != null) take(o.latitude, o.longitude);
  for (const m of Array.from(doc.querySelectorAll('meta'))) if (/^(geo\.position|icbm)$/i.test(factAttr(m, 'name'))) take(...factAttr(m, 'content').split(/[;,]/));
  return out;
}
/** The places the maps on a page show: [latitude, longitude, how far off the number can be in km]. A map that shows half the country says nothing. */
export function mapPins(doc) {
  const out = [];
  for (const e of Array.from(doc.querySelectorAll('iframe,a[href]'))) {
    let u = factAttr(e, 'src') || factAttr(e, 'data-src') || factAttr(e, 'data-lazy-src') || factAttr(e, 'href'); if (!/google\.[a-z.]+\/maps|maps\.google\./i.test(u)) continue; try { u = decodeURIComponent(u); } catch (x) { /* as it is */ }
    const pin = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(u) || /[?&](?:q|query|ll|daddr|destination)=(?:loc:)?(-?\d+\.\d+),\s?(-?\d+\.\d+)/.exec(u); // the pin itself
    const middle = /!1d(\d+(?:\.\d+)?)!2d(-?\d+\.\d+)!3d(-?\d+\.\d+)/.exec(u); const seen = /@(-?\d+\.\d+),(-?\d+\.\d+),(\d+(?:\.\d+)?)z/.exec(u); // the middle of the picture, and how much it shows
    const [a, b, off] = pin ? [pin[1], pin[2], 1] : middle ? [middle[3], middle[2], Math.max(1, middle[1] / 1000)] : seen && seen[3] >= 14 ? [seen[1], seen[2], 2] : [];
    if (a != null && off <= 15 && onEarth(+a, +b)) out.push([+a, +b, off]);
  }
  return out;
}
/** How far the one point in the code is from the nearest place the website's own maps show, in km; null when they agree or when it cannot be said. */
export function pointIsOff(points, pins) {
  const spots = [...new Map(points.map((p) => [p.map((n) => n.toFixed(2)).join(), p])).values()]; if (spots.length !== 1 || !pins.length) return null; // several branches: which one belongs to which map is not written
  if (pins.some((q) => kmBetween(spots[0], q) <= Math.max(1.5, q[2]))) return null; return Math.min(...pins.map((q) => kmBetween(spots[0], q)));
}

// ---------- figures that only a script fills in ----------
const FACT_GOALS = ['data-to-value', 'data-to', 'data-count', 'data-count-to', 'data-counter', 'data-target', 'data-number', 'data-stop', 'data-end', 'data-endnumber', 'data-end-number', 'data-end-value', 'data-final', 'data-value', 'data-goal'];
const FACT_COUNTER = /count|odometer|(?:^|[\s_-])(?:number|figure|stat|stats|milestone|funfact)(?:$|[\s_-])/i;
/** The real figures of counters whose code says 0, another start value or nothing: ["1200", "15"]. */
export function counterFigures(doc) {
  const out = [];
  for (const e of Array.from(doc.querySelectorAll(FACT_GOALS.map((a) => `[${a}]`).join(',')))) {
    const goal = FACT_GOALS.map((a) => factAttr(e, a).replace(/[,٬\s]/g, '')).find((v) => /^\d{1,9}(?:\.\d+)?$/.test(v) && Number(v) > 1); if (!goal) continue;
    const mine = factAttr(e, 'class'); const cls = mine + ' ' + factAttr(e.parentElement || e, 'class'); if (!/count|odometer/i.test(mine) && /progress|slide|carousel|star|rating|tab|pagin|cart/i.test(cls)) continue; // bars, sliders and stars keep numbers in the same places
    const said = factText(e).replace(/[+%\s]/g, ''); if (/^(?:0+(?:\.0+)?|٠)$/.test(said) || (FACT_COUNTER.test(cls) && /^1?$/.test(said))) out.push(goal);
  }
  return out;
}

// ---------- alt texts and markup ----------
/** An alt text that is only the name a camera, a phone or a program gave the file. */
export const isFileName = (alt) => { const x = String(alt || '').trim(); return /^[^\s]*[\w)-]\.(?:jpe?g|png|webp|gif|svg|avif|heic)$/i.test(x) || /^\S.{0,80}\.(?:jpe?g|png|webp|gif|avif|heic)$/i.test(x) || /^(?:img|image|dsc[nf]?|photo|pic|picture|screenshot|untitled|unknown|whatsapp image)[\s_-]*\(?\d[\w\s.()-]*$/i.test(x) || /^\d{6,}$/.test(x) || /^(?:abcd?e?|asdf\w*|xxx+|test|untitled|unknown)$/i.test(x); };
/** Template code that stands in the markup where a value should be: {title|escape}, %%title%%, "{publishedOn}". The place for the search word of a website is meant to stay. */
export const templateHole = (text) => { const m = /\{\s*[a-z_][\w.]*\s*\|\s*[a-z_]\w*\s*\}|%%[a-z_]{3,}%%|(?<=")\{(?!search_term|query|q\})[a-z_][\w.]{2,40}\}(?=")/i.exec(String(text || '')); return m ? m[0] : ''; };

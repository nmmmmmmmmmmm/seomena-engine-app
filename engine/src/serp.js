// SERP analysis for keyword research from free data: one Google results page per keyword (Serper, 2,500 free searches)
// and optional Open PageRank domain strength (free key). For each keyword it gives a difficulty estimate (0-100), the
// SERP features, the search intent read from the results, what kind of pages rank, and weak spots (forums, social posts
// and weak domains in the top 10). Keywords are grouped into clusters by shared ranking URLs: two keywords whose top 10
// share 3 or more URLs can usually be targeted by one page (the SERP-overlap method used by keyword clustering tools).
// Difficulty is an estimate from link-graph strength, not Google or Semrush data: compare keywords with each other.
import { stems, norm } from './text.js';

export const SERP_VERSION = '1.0';

const host = (u) => { try { return new URL(u).hostname.toLowerCase().replace(/^(www|m|ar|en)\./, ''); } catch { return ''; } };
const under = (h, list) => list.some((d) => h === d || h.endsWith('.' + d));
const path = (u) => { try { const p = new URL(u).pathname; try { return decodeURIComponent(p); } catch { return p; } } catch { return ''; } };

/** Social networks, forums and video platforms: a post there is a weak page whatever the domain's strength. */
export const SOCIAL = ['facebook.com', 'instagram.com', 'x.com', 'twitter.com', 'tiktok.com', 'reddit.com', 'quora.com', 'pinterest.com', 'linkedin.com', 'medium.com', 'snapchat.com', 'threads.net', 'tumblr.com'];
export const VIDEO = ['youtube.com', 'youtu.be', 'vimeo.com', 'dailymotion.com'];
/** A free website builder by Google: a whole website of somebody small under one address, and not Google. */
const GOOGLE_SITES = 'sites.google.com';
export const LISTINGS = ['opensooq.com', 'tripadvisor.com', 'yelp.com', 'foursquare.com', 'booking.com', 'talabat.com', 'vezeeta.com', 'zomato.com',
  // Directories and booking portals on Google's first page for 40 searches for clinics in Amman, read on 25 Dec 2026 (vezeeta.com stood there 41 times, tebcan.com 40 times).
  'tebcan.com', 'rofancare.com', 'ihospitalapp.com', 'clinicsjo.com', 'medxjordan.com', 'whatclinic.com', 'roshiita.com', '21doctors.com', 'bookimed.com', 'medigence.com', 'ilajak.com', 'nathealth.net', 'jordanways.com', 'privatejo.com', 'trip.com'];
/** Hospitals by the name of their website: a far bigger house than the clinic, workshop or shop this app is used for. */
const BIG_HOUSE = /hospital(?!ity)|mustashfa/;
/** The name in a host: jo.opensooq.com -> opensooq, amazon.com.sa -> amazon. Big companies have one name and the usual ending of a country; noon.cafe is somebody else. */
const nameIn = (h) => { const m = /(?:^|\.)([a-z0-9-]+)\.(?:com|net|org|co|me|ae|sa|jo|eg|kw|qa|bh|om|iq|lb|tr|uk|us|ca|in|de|fr|es|it|nl|eu|(?:com?|net|org)\.[a-z]{2})$/.exec(h); return m ? m[1] : ''; };
/** Directories by the name of their website. "dalil" is a directory, "dalila" is a name. */
const DIRECTORY = /yellowpages|dalil(?!a(?!l))|directory/;
/** Portals for hotels, flats, jobs and second-hand goods, by name. */
const PORTAL_NAME = /^(?:tripadvisor|booking|expedia|agoda|trivago|hotels|airbnb|kayak|skyscanner|almosafer|wego|hostelworld|getyourguide|viator|klook|bayut|propertyfinder|aqar|bayt|akhtaboot|indeed|dubizzle|olx|haraj|zomato|talabat|foursquare|yelp|yellowpages)$/;
/** Marketplaces, store chains, delivery apps and brands, by name. The list holds what is well known in the region; others are only recognised with the Open PageRank key. */
const BIG_NAME = /^(?:amazon|noon|aliexpress|alibaba|ebay|temu|shein|jumia|namshi|ounass|ikea|carrefour\w*|careem|uber|ubereats|deliveroo|hungerstation|toters|lg|samsung|gree|midea|haier|daikin|panasonic|bosch|bosch-home|siemens-home|beko|philips|sony|hisense|tcl|whirlpool|apple|hp|dell|lenovo|huawei|xiaomi|mi|microsoft|google|nike|adidas|zara|hm|toyota|lexus|hyundai|kia|nissan|honda|mitsubishi-motors)$/;
export const REFERENCE = ['wikipedia.org', 'mawdoo3.com', 'webteb.com', 'altibbi.com', 'britannica.com', 'healthline.com', 'mayoclinic.org', 'webmd.com', 'clevelandclinic.org', 'investopedia.com', 'arageek.com', 'sotor.com',
  'who.int', 'nhs.uk', 'nih.gov', 'cdc.gov', 'medlineplus.gov', 'hopkinsmedicine.org', 'medicalnewstoday.com', 'verywellhealth.com', 'msdmanuals.com', 'drugs.com', 'nature.com', 'sciencedirect.com'];
/** Governments, universities, international bodies and, under .org.jo, Jordan's societies and associations. */
const OFFICIAL = /\.(gov|edu|int|mil)(\.[a-z]{2})?$|\.ac\.[a-z]{2}$|\.org\.jo$/;

const KIND_LIST = /(^|[\s|:-])(افضل|اشهر|احسن|top|best)([\s|:-]|$)|(^|\s)\d{1,2}\s+(من|طرق|نصايح|ways|tips|best|things)/i;
// Arabic words need their own boundaries (\b does not work on Arabic letters): مكيفات contains كيف.
const KIND_GUIDE = /(^|[\s|:،-])(كيف|طريقه|طرق|دليل|خطوات|ما هو|ما هي|اسباب|فوايد|نصايح)([\s|:،؟?-]|$)|\b(how to|guide|what is|what are|tips|tutorial)\b/i;
const ARTICLE_PATH = /\/(blog|blogs|article|articles|news|post|posts|guide|guides|مقالات|مدونه|مدونة)(\/|$)/i;

/** Page kind from the domain, URL and title. */
export function kindOf(o) {
  const h = host(o.url); const t = norm(o.title || '');
  if (under(h, VIDEO)) return 'video';
  if (under(h, SOCIAL)) return 'social';
  if (under(h, LISTINGS) || PORTAL_NAME.test(nameIn(h)) || DIRECTORY.test(h)) return 'listing';
  if (under(h, REFERENCE) || OFFICIAL.test(h)) return 'reference';
  if (BIG_NAME.test(nameIn(h)) && h !== GOOGLE_SITES) return 'big';
  if (/^\/?(index\.\w+)?$/.test(path(o.url)) || /^\/(ar|en)\/?$/.test(path(o.url))) return 'homepage'; // before the title: "Best dental clinic in Amman" is how clinics title their own home page
  if (KIND_LIST.test(t)) return 'list';
  if (KIND_GUIDE.test(t) || ARTICLE_PATH.test(path(o.url))) return 'article';
  return 'page';
}
export const KIND_LABEL = { video: 'video', social: 'social post or forum', listing: 'listing or directory', reference: 'reference site', big: 'marketplace, chain or brand', list: 'list ("best ...")', article: 'article or guide', homepage: 'homepage', page: 'service or product page' };

/**
 * The parts of a Serper /search answer the analysis uses. features.sent: does the answer hold anything beside the list of websites? On 25 Dec 2026
 * none of 45 real answers did, so "no map box" or "no questions" there says nothing about Google.
 */
export function fromSerper(j = {}) {
  const n = (x) => (Array.isArray(x) ? x.length : 0); const sent = ['answerBox', 'knowledgeGraph', 'peopleAlsoAsk', 'relatedSearches', 'places', 'topStories', 'videos', 'images', 'shopping'].some((k) => (Array.isArray(j[k]) ? j[k].length > 0 : !!j[k]));
  const organic = (j.organic || []).map((o, i) => ({ rank: o.position || i + 1, title: o.title || '', url: o.link || '', snippet: o.snippet || '', sitelinks: n(o.sitelinks) > 0, date: o.date || '' }))
    .filter((o) => /^https?:/.test(o.url)).sort((a, b) => a.rank - b.rank).slice(0, 10);
  return {
    organic,
    features: { answerBox: !!j.answerBox, knowledgeGraph: !!j.knowledgeGraph, paa: n(j.peopleAlsoAsk), places: n(j.places), topStories: n(j.topStories), videos: n(j.videos), images: n(j.images), shopping: n(j.shopping), sitelinks: organic.some((o) => o.sitelinks), sent },
    questions: (j.peopleAlsoAsk || []).map((p) => p.question).filter(Boolean),
    related: (j.relatedSearches || []).map((p) => p.query).filter(Boolean),
  };
}

export function featureLabels(F) {
  return [F.answerBox && 'Featured snippet', F.knowledgeGraph && 'Knowledge panel', F.places && `Local pack (${F.places})`, F.paa && `People also ask (${F.paa})`,
    F.topStories && 'Top stories', F.videos && 'Videos', F.images && 'Images', F.shopping && 'Shopping', F.sitelinks && 'Sitelinks'].filter(Boolean);
}

const PRICE = /(سعر|اسعار|تكلفه|تكاليف|عروض|خصم|ارخص|رخيص)|(^|\s)بكم(\s|$)|\b(price|prices|cost|costs|buy|cheap|deals?|offers?)\b/i;
const BEST = /(افضل|احسن|اشهر|مقارنه|تجربتي|تقييم)|\b(best|top|reviews?|vs|compare)\b/i;
const QUESTION = /^(كيف|ماذا|ما هو|ما هي|ما|لماذا|ليش|متى|هل|اين|وين|شو|من هو|how|what|why|when|where|who|is|are|can|does|do)(\s|$)/i;
const PLACE = /(عمان|اربد|الزرقاء|العقبه|السلط|مادبا|جرش|الكرك|معان|الطفيله|عجلون|المفرق|الاردن|قريب)|\b(near me|amman|jordan|irbid|zarqa|aqaba)\b/i;

/** Search intent read from the keyword and its results; the strongest signal set wins. */
export function serpIntent(keyword, serp, rows) {
  const k = norm(keyword); const F = serp.features;
  const count = (kind) => rows.filter((r) => r.kind === kind).length;
  const priceTitles = rows.filter((r) => PRICE.test(norm(r.title))).length;
  const S = {
    navigational: [rows[0] && rows[0].sitelinks && k.split(/\s+/).some((w) => w.length > 3 && /^[a-z0-9-]+$/.test(w) && host(rows[0].url).includes(w)) && 'the top result is the brand with sitelinks'],
    local: [F.places > 0 && 'local pack', PLACE.test(k) && 'place name in the keyword', count('listing') >= 2 && `${count('listing')} listings or directories`],
    commercial: [F.shopping > 0 && 'shopping results', PRICE.test(k) && 'price words in the keyword', BEST.test(k) && 'comparison words in the keyword', priceTitles >= 3 && `${priceTitles} titles mention prices`],
    informational: [F.answerBox && 'featured snippet', F.knowledgeGraph && 'knowledge panel', F.paa >= 3 && 'many People also ask questions', count('reference') >= 2 && `${count('reference')} reference sites`, QUESTION.test(k) && !PRICE.test(k) && 'question keyword', count('article') + count('list') >= 4 && 'mostly articles'],
  };
  const order = ['navigational', 'local', 'commercial', 'informational'];
  const all = order.map((intent) => ({ intent, signals: S[intent].filter(Boolean) })).filter((x) => x.signals.length).sort((a, b) => b.signals.length - a.signals.length || order.indexOf(a.intent) - order.indexOf(b.intent));
  return { primary: all.length ? all[0].intent : 'unclear', all };
}

/** Semrush-style bands for the 0-100 estimate. */
export const kdLabel = (kd) => (kd == null ? 'unknown' : kd < 15 ? 'very easy' : kd < 30 ? 'easy' : kd < 50 ? 'possible' : kd < 70 ? 'difficult' : kd < 85 ? 'hard' : 'very hard');

const weight = (rank) => 1 / Math.log2(rank + 1);
/** The kinds of websites that hold their place against a small business. */
const HOLDERS = ['listing', 'reference', 'big'];
/** Page strength for the estimate: posts on social and video platforms count as weak pages whatever the domain. */
const strengthOf = (r) => (r.kind === 'social' ? 2 : r.kind === 'video' ? 4 : r.opr);
/** Without the Open PageRank key a website gets the strength of its kind. These are assumptions, not measurements: reference sites and
 *  directories, marketplaces and brands are strong, a business website is taken as weak. */
const ASSUMED = { reference: 6, big: 6, listing: 5, list: 3, article: 3, homepage: 2, page: 2 };

/**
 * Difficulty 0-100 = 8 × position-weighted strength of the top 10 (0-10) + 15 × share of strong pages (5+)
 * + 10 × share of titles with the full keyword − 2 per weak result (social post, forum, or a domain under 3). Needs strength
 * for at least 60% of the results (the Open PageRank key), otherwise it is unknown, or with assume: true counted with the
 * strength of the kind of site (basis 'kind of site'). A website that Open PageRank does not know, beside others it knows, is a small
 * one: it counts as weak instead of being left out, so one missing value does not turn the result around.
 */
export function difficulty(all, { assume = false } = {}) {
  let known = all.filter((r) => strengthOf(r) != null); const enough = known.length >= Math.ceil(all.length * 0.6); const asked = all.some((r) => r.opr != null);
  if (all.length < 3 || (!enough && !assume)) return { kd: null, label: 'unknown', note: 'Needs domain strength: add the free Open PageRank key in Settings.' };
  const rows = all.map((r) => (strengthOf(r) == null ? { ...r, opr: asked && !HOLDERS.includes(r.kind) ? 1 : ASSUMED[r.kind] ?? 2, assumed: true } : r)); known = rows;
  const sw = known.reduce((a, r) => a + weight(r.rank), 0);
  const auth = known.reduce((a, r) => a + weight(r.rank) * strengthOf(r), 0) / sw;
  const strong = known.filter((r) => strengthOf(r) >= 5).length / known.length;
  const titled = rows.filter((r) => r.titleMatch === 'full').length / rows.length;
  const weak = rows.filter((r) => isWeak(r) && !r.assumed).length;
  const kd = Math.max(0, Math.min(100, Math.round(8 * auth + 15 * strong + 10 * titled - 2 * weak)));
  return { kd, label: kdLabel(kd), strength: Math.round(auth * 10) / 10, strongShare: Math.round(strong * 100) / 100, titleShare: Math.round(titled * 100) / 100, weak, basis: enough && asked ? 'open pagerank' : 'kind of site' };
}
const isWeak = (r) => r.kind === 'social' || (r.kind !== 'video' && r.opr != null && r.opr < 3);

/**
 * How many places of the first page could the website of a small business take? Directories, portals, marketplaces, brands, reference and public
 * sites, hospitals and websites with a strong link graph (Open PageRank 5 or more) hold theirs; the websites of other small businesses and pages on
 * social networks do not (social: how many of the open places are such pages). share (0 to 1): the same, but a place counts more the higher it
 * stands, as in the difficulty. null when fewer than 3 results were read.
 */
export function roomOf(rows) {
  if (rows.length < 3) return null; const open = rows.filter((r) => r.kind === 'social' || r.kind === 'video' || !(HOLDERS.includes(r.kind) || r.opr >= 5 || BIG_HOUSE.test(r.domain)));
  const sum = (list) => list.reduce((a, r) => a + weight(r.rank), 0); return { open: open.length, of: rows.length, social: open.filter((r) => r.kind === 'social' || r.kind === 'video').length, share: Math.round((sum(open) / sum(rows)) * 100) / 100 };
}

/** Websites beside SOCIAL, VIDEO and LISTINGS where many businesses have a page of their own: doctors at Altibbi, pages that only hold links, short addresses of Facebook. */
const SHARED = ['altibbi.com', 'linktr.ee', 'taplink.cc', 'beacons.ai', 'lnk.bio', 'bio.link', 'fb.com', 'fb.me', 'threads.com'];
const SHORT = { 'fb.com': 'facebook.com', 'fb.me': 'facebook.com', 'threads.com': 'threads.net', 'twitter.com': 'x.com' };
/** The part of an address that says nothing about whose page it is: the language, in the first folder or before .html. */
const LANGUAGE = /^\/(?:(?:ar|en)(?:[-_][a-z]{2})?|[a-z]{2,6}[-_](?:ar|en))(?=\/|$)/; const LANGUAGE_END = /\.(?:ar|en)(?:-[a-z]{2})?(?=\.html?$)/;
/** Shops and delivery apps: nobody's own website, also without anything after the address. The brands of products are left out: toyota.jo and gree.jo can be the dealer in Amman. */
const MARKET = /^(?:amazon|noon|aliexpress|alibaba|ebay|temu|shein|jumia|namshi|ounass|careem|uber|ubereats|deliveroo|hungerstation|toters|talabat|google)$/;
/** Words before the name of a page: linkedin.com/company/name, facebook.com/people/Name/number. */
const BEFORE_NAME = /^(?:company|in|school|showcase|channel|c|user|add|groups|people|pages|p)$/;

/**
 * The address of a business: what the app keeps, and how it finds the business in a list of results.
 *   own: true    a website. name.wixsite.com/clinic and sites.google.com/view/clinic are websites too, with the folder they live in
 *   own: false   a page on a platform (facebook.com/clinic, a doctor's page in a directory): the platform is not the business.
 *                page: its path without the language; id: the number of a Facebook page; keys: numbers and codes after the "?" that name the page
 * The name of a brand, a portal or a directory in the address (toyota.jo, hotels.jo) means a platform only when the address goes on after it. null: no address.
 */
export function addressOf(u) {
  const at = String(u || '').trim(); let x; try { x = new URL(/^https?:\/\//i.test(at) ? at : `https://${at}`); } catch { return null; } if (!x.hostname) return null;
  const h = x.hostname.toLowerCase().replace(/^(?:www|m|web|mobile|ar|en|[a-z]{2}-[a-z]{2})\.(?=[^.]+\.)/, ''); let path = x.pathname; try { path = decodeURIComponent(path); } catch { /* as it is */ } path = path.replace(/\/+/g, '/').replace(/\/$/, '');
  const parts = path.split('/').filter(Boolean); const folder = h === GOOGLE_SITES ? parts.slice(0, 2) : /\.wixsite\.com$/.test(h) ? parts.slice(0, 1) : []; if (folder.length) return { own: true, host: h, folder: `/${folder.join('/')}`.toLowerCase(), url: `${x.origin}/${folder.map(encodeURI).join('/')}` };
  const listed = [...SOCIAL, ...VIDEO, ...LISTINGS, ...SHARED].find((d) => h === d || h.endsWith(`.${d}`)); const social = !!listed && !LISTINGS.includes(listed) && listed !== 'altibbi.com';
  let page = path.toLowerCase().replace(LANGUAGE, '').replace(LANGUAGE_END, '');
  const n = h === GOOGLE_SITES ? '' : nameIn(h); const known = PORTAL_NAME.test(n) || BIG_NAME.test(n); const platform = !!listed || (page ? known || DIRECTORY.test(h) : known && (h.endsWith('.com') || MARKET.test(n)));
  if (!platform) return { own: true, host: h, folder: '', url: `${x.origin}/` };
  const host = SHORT[listed] || listed || (known ? n : h); const first = page.split('/').filter(Boolean); const fb = host === 'facebook.com';
  const id = fb ? (/\/profile\.php$/.test(page) ? x.searchParams.get('id') : (/^\/(?:p|people|pages)\/(?:.*[/-])?(\d{8,})(?:\/|$)/.exec(page) || [])[1]) || '' : '';
  const keys = fb || social ? {} : Object.fromEntries([...x.searchParams].filter(([k]) => /(?:id|code|no)$|^(?:me|seller|store|shop)$/i.test(k) && !/^(?:aid|gclid|fbclid|msclkid|igshid|sid|label_?id)$/i.test(k)));
  let own = x.pathname.replace(/\/+$/, ''); if (social) { const k = first.length ? (BEFORE_NAME.test(first[0]) ? 2 : 1) : 0; page = first.slice(0, k).map((s) => `/${s}`).join(''); if (!id && k) own = `/${own.split('/').filter(Boolean).slice(0, k).join('/')}`; } // facebook.com/clinic/photos is a page of the clinic
  const share = fb && page === '/share'; if (share) own = x.pathname; const kept = new URLSearchParams(id && page === '/profile.php' ? { id } : keys).toString(); return { own: false, host, page, id, keys, share, url: `${x.origin}${own || '/'}${kept ? `?${kept}` : ''}` };
}
/** Is this result the business? home: its address, read by addressOf. */
function isBusiness(home, u) {
  if (!home || home.share) return false; /* a share link names no page */ const r = addressOf(u); if (!r) return false; const inside = (a, b) => `${a}/`.startsWith(`${b}/`);
  if (home.own) { let h = ''; let p = ''; try { const x = new URL(u); h = x.hostname.toLowerCase().replace(/^(?:www|m|ar|en)\./, ''); p = decodeURIComponent(x.pathname).toLowerCase(); } catch { return false; } return home.folder ? h === home.host && inside(p.replace(/\/$/, ''), home.folder) : h === home.host || h.endsWith(`.${home.host}`); }
  if (r.own || r.host !== home.host) return false; if (home.id) return r.id === home.id;
  return (home.page !== '' || Object.keys(home.keys).length > 0) && inside(r.page, home.page) && Object.entries(home.keys).every(([k, v]) => r.keys[k] === v);
}

/**
 * Analyse one results page. opr maps a domain to its Open PageRank (0-10); you is your domain (optional).
 */
export function analyzeSerp(serp, { keyword, opr = {}, you = '', assume = false } = {}) {
  const ks = [...new Set(stems(keyword))];
  const home = you ? addressOf(you) : null; // your address with or without https://
  const rows = serp.organic.slice(0, 10).map((o) => {
    const d = host(o.url); const ts = new Set(stems(o.title));
    const hit = ks.filter((s) => ts.has(s)).length;
    const pr = opr[d] ?? opr[d.split('.').slice(-2).join('.')] ?? null;
    return { rank: o.rank, url: o.url, domain: d, title: o.title, kind: kindOf(o), opr: pr == null ? null : Number(pr), sitelinks: o.sitelinks,
      titleMatch: ks.length && hit === ks.length ? 'full' : ks.length && hit / ks.length >= 0.5 ? 'partial' : 'none', you: isBusiness(home, o.url) };
  });
  const D = difficulty(rows, { assume });
  const kinds = {}; for (const r of rows) kinds[r.kind] = (kinds[r.kind] || 0) + 1;
  const formats = Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([kind, n]) => ({ kind, n, label: KIND_LABEL[kind] }));
  const weakSpots = rows.filter(isWeak).map((r) => ({ rank: r.rank, domain: r.domain, why: r.kind === 'social' ? 'social post or forum' : `Open PageRank ${r.opr}` }));
  const titled = rows.filter((r) => r.titleMatch === 'full').length;
  const mine = rows.find((r) => r.you);
  return {
    keyword, top: rows, difficulty: D, room: roomOf(rows), intent: serpIntent(keyword, serp, rows), features: featureLabels(serp.features), featuresSent: serp.features.sent !== false, formats, weakSpots,
    titleGap: rows.length >= 5 && titled / rows.length < 0.4 ? `Only ${titled} of ${rows.length} titles use the full keyword: a page focused on it can stand out.` : null,
    youRank: mine ? mine.rank : null, questions: serp.questions, related: serp.related,
  };
}

/** Comparable form of a URL: host without www, decoded path without a trailing slash, no query or fragment. */
export function urlKey(u) {
  try { const x = new URL(u); let p = x.pathname; try { p = decodeURIComponent(p); } catch {} return (x.hostname.replace(/^www\./, '') + p.replace(/\/+$/, '')).toLowerCase(); } catch { return String(u || '').toLowerCase(); }
}
export const shared = (a, b) => { const B = new Set(b.map(urlKey)); return [...new Set(a.map(urlKey))].filter((x) => B.has(x)).length; };

/**
 * Group keywords whose top 10 share at least minShared URLs with the cluster's first keyword (soft, seed-based clustering).
 * items: [{ keyword, urls }] in priority order; each cluster is one page to write.
 */
export function clusterSerps(items, { minShared = 3 } = {}) {
  const clusters = [];
  for (const it of items) {
    const urls = (it.urls || []).slice(0, 10);
    let best = null; let bestN = 0;
    for (const c of clusters) { const n = shared(c.urls, urls); if (n >= minShared && n > bestN) { best = c; bestN = n; } }
    if (best) best.keywords.push({ keyword: it.keyword, shared: bestN });
    else clusters.push({ seed: it.keyword, urls, keywords: [{ keyword: it.keyword, shared: urls.length }] });
  }
  return clusters.map(({ seed, keywords }) => ({ seed, keywords }));
}

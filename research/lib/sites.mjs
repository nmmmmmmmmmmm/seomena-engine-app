// Which clinic websites to audit: taken from the saved results, both high and low in the top 10, spread over the four groups.
// The sorting into clinic, directory, hospital and so on is a first guess from the domain and titles. More sites than needed are
// audited, so a wrong guess can be thrown out by hand later without a new run. Five clinics are set aside, not opened by the
// audit, for the last phase ("clinics the engine has never seen").
import { LISTINGS, REFERENCE } from '../../engine/src/serp.js';
import { topOf } from './serps.mjs';
import { hostOf, siteOf, under, isSocial } from './host.mjs';

/** Directories, booking and medical-tourism portals, maps and marketplaces seen in Jordanian results. */
export const DIRECTORIES = [...LISTINGS, 'tebcan.com', 'clinicsjo.com', 'rofancare.com', 'medxjordan.com', 'nathealth.net', 'ihospital.me', 'jeeran.com', 'whatclinic.com', 'bookimed.com', 'flymedi.com', 'medigence.com', 'doctify.com', 'practo.com', 'doctoruna.com', 'okadoc.com', 'sehatok.com', 'dentaltourism.com',
  'dentacost.com', 'mymeditravel.com', 'placidway.com', 'yellowpages.com', 'yellowpages.com.jo', 'yello.jo', 'jordanyp.com', 'waze.com', 'google.com', '2gis.com', 'mapcarta.com', 'wanderlog.com', 'cybo.com', 'trustpilot.com', 'justdial.com', 'fresha.com', 'top-rated.online', 'hidoc.jo', 'jobs.com', 'bayt.com', 'akhtaboot.com', 'indeed.com', 'linktr.ee', 'beacons.ai', 'wa.me'];
const MEDIA = ['alghad.com', 'ammonnews.net', 'jo24.net', 'alrai.com', 'sarayanews.com', 'khaberni.com', 'royanews.tv', 'addustour.com', 'aljazeera.net', 'cnn.com', 'youm7.com', 'sayidaty.net', 'hiamag.com', 'mosoah.com', 'almrsal.com'];

/** A fixed random order from a seed, so the choice can be repeated. */
export function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function shuffle(list, rnd) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/** One row per website that appears in the results (ar.clinic.com and clinic.com are one), with every place it holds. */
export function siteTable(serps) {
  const by = new Map();
  for (const s of serps) for (const o of topOf(s)) {
    const host = hostOf(o.url); if (!host) continue; const site = siteOf(host);
    if (!by.has(site)) by.set(site, { site, host, origin: new URL(o.url).origin, best: 99, groups: [], places: [] });
    const w = by.get(site); w.places.push({ n: s.n, q: s.q, group: s.group, rank: o.rank, url: o.url, title: o.title });
    if (o.rank < w.best) { w.best = o.rank; w.host = host; w.origin = new URL(o.url).origin; } // the address that ranks best is the one that is audited
    if (!w.groups.includes(s.group)) w.groups.push(s.group);
  }
  return [...by.values()].map((w) => ({ ...w, ...kindOfSite(w) })).sort((a, b) => a.best - b.best || b.places.length - a.places.length || a.host.localeCompare(b.host));
}

export function kindOfSite(w) {
  const titles = w.places.map((p) => p.title).join(' | '); const site = w.site || siteOf(w.host);
  if (isSocial(w.host)) return { kind: 'social', why: 'social network or video site' };
  if (under(w.host, DIRECTORIES) || /yellowpage|directory|dalil|doctors?-?(guide|finder|list)|clinics?-?(guide|finder|list)/.test(w.host)) return { kind: 'directory', why: 'known directory or portal' };
  if (under(w.host, REFERENCE)) return { kind: 'reference', why: 'health or general reference site' };
  if (under(w.host, MEDIA)) return { kind: 'media', why: 'news or magazine site' };
  if (/\.(gov|edu|mil|ac)(\.[a-z]{2})?$/.test(site)) return { kind: 'institution', why: 'government, army or university' };
  if (/hospital|mustashfa/.test(w.host) || /مستشفى|\bhospitals?\b/i.test(titles)) return { kind: 'hospital', why: 'hospital in the domain or title' };
  if (w.groups.length >= 3) return { kind: 'portal', why: `appears in ${w.groups.length} specialties` };
  return { kind: 'clinic', why: 'no sign of a directory, hospital, media or portal' };
}

/** Sites to audit from a list that was not made from Google results, so nothing is known about their places: drawn with a seed, group by group, and a few set aside for the last phase. */
export function drawList(clinics, { audit = 34, holdout = 5, seed = 20261224 } = {}) {
  const one = (c, level) => ({ site: siteOf(hostOf(c.origin)), host: hostOf(c.origin), origin: new URL(c.origin).origin, best: null, groups: [c.group], level });
  const all = shuffle(clinics, seeded(seed)); const aside = all.slice(0, Math.min(holdout, Math.floor(all.length / 6))); const rest = all.slice(aside.length); const out = [];
  const queues = [...new Set(clinics.map((c) => c.group))].map((g) => rest.filter((c) => c.group === g)); while (out.length < audit && queues.some((q) => q.length)) for (const q of queues) { const c = q.shift(); if (c && out.length < audit) out.push(c); }
  return { audit: out.map((c) => one(c, 'place not known')), holdout: aside.map((c) => one(c, 'later')), clinics: clinics.length };
}

/** Sites to audit: `high` (best place 1 to 3) and `low` (best place 7 to 10), group by group; places 4 to 6 only fill gaps. */
export function pickSites(table, { high = 17, low = 17, holdout = 5, seed = 20261223 } = {}) {
  const rnd = seeded(seed); const clinics = shuffle(table.filter((w) => w.kind === 'clinic'), rnd);
  // Never more than a sixth of the clinics are set aside, so a short list still leaves enough to audit.
  const aside = clinics.slice(0, Math.min(holdout, Math.floor(clinics.length / 6))); const rest = clinics.slice(aside.length);
  const taken = new Set();
  const take = (from, want, level) => {
    const queues = ['dental', 'physio', 'derm', 'other'].map((g) => from.filter((w) => w.groups[0] === g && !taken.has(w.host))); const out = [];
    while (out.length < want && queues.some((q) => q.length)) for (const q of queues) { const w = q.shift(); if (w && out.length < want) { out.push({ ...w, level }); taken.add(w.host); } }
    return out;
  };
  const H = take(rest.filter((w) => w.best <= 3), high, 'high'); const L = take(rest.filter((w) => w.best >= 7), low, 'low');
  const M = take(rest.filter((w) => w.best > 3 && w.best < 7), high + low - H.length - L.length, 'middle');
  return { audit: [...H, ...L, ...M], holdout: aside.map((w) => ({ site: w.site, host: w.host, origin: w.origin, best: w.best, groups: w.groups, level: 'later' })), clinics: clinics.length };
}

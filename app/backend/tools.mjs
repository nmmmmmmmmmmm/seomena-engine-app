// Toolbox: thin wrappers around engine/src/tools.js. Validation happens in main.mjs; keys come from Settings and never reach results.
import { DOMParser } from 'linkedom';
import { readFileSync, statSync } from 'node:fs';
import { basename, extname } from 'node:path';
import * as T from '../../engine/src/tools.js';
import { bodyText, wholePage } from '../../engine/src/decode.js';
import { InputError } from './validate.mjs';

const parse = (h) => new DOMParser().parseFromString(wholePage(h), 'text/html');

// robots.txt user agents. The value is the robots.txt token.
export const ROBOTS_UAS = [
  ['googlebot', 'Googlebot'], ['bingbot', 'Bingbot'], ['gptbot', 'GPTBot (OpenAI training)'], ['oai-searchbot', 'OAI-SearchBot (ChatGPT search)'],
  ['chatgpt-user', 'ChatGPT-User'], ['perplexitybot', 'PerplexityBot'], ['claudebot', 'ClaudeBot'], ['claude-searchbot', 'Claude-SearchBot'],
  ['google-extended', 'Google-Extended (Gemini training)'], ['applebot-extended', 'Applebot-Extended'], ['ccbot', 'CCBot (Common Crawl)'], ['*', 'Any other bot (*)'],
];
export const ROBOTS_UA_IDS = ROBOTS_UAS.map(([id]) => id);

// Schema templates: a starting JSON the user edits. Local business types share the LocalBusiness template.
const LOCAL = {
  name: 'Business name', url: 'https://example.com/', telephone: '+962 7 9000 0000', image: 'https://example.com/photo.jpg',
  address: { streetAddress: 'Street and building', addressLocality: 'Amman', addressCountry: 'JO' },
  geo: { latitude: 31.95, longitude: 35.91 }, areaServed: 'Amman', priceRange: '$$',
  openingHoursSpecification: [{ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'], opens: '09:00', closes: '18:00' }],
  sameAs: ['https://www.facebook.com/example', 'https://www.instagram.com/example'],
};
export const SCHEMA_TEMPLATES = {
  LocalBusiness: LOCAL, Dentist: LOCAL, MedicalClinic: LOCAL, Physiotherapy: LOCAL, ProfessionalService: LOCAL, LegalService: LOCAL,
  RealEstateAgent: LOCAL, BeautySalon: LOCAL, Restaurant: LOCAL, Store: LOCAL, HomeAndConstructionBusiness: LOCAL,
  Organization: { name: 'Company name', url: 'https://example.com/', logo: 'https://example.com/logo.png', sameAs: ['https://www.linkedin.com/company/example'], contactPoint: { '@type': 'ContactPoint', telephone: '+962 7 9000 0000', contactType: 'customer service' } },
  Service: { name: 'Service name', serviceType: 'Service type', provider: { '@type': 'LocalBusiness', name: 'Business name' }, areaServed: 'Amman', description: 'What the service includes.', url: 'https://example.com/service' },
  Person: { name: 'Full name', jobTitle: 'Job title', worksFor: { '@type': 'Organization', name: 'Company name' }, sameAs: ['https://www.linkedin.com/in/example'] },
  Article: { headline: 'Article title', author: { '@type': 'Person', name: 'Author name' }, datePublished: '2026-12-01', dateModified: '2026-12-01', image: 'https://example.com/cover.jpg', publisher: { '@type': 'Organization', name: 'Company name' } },
  FAQPage: { faq: [['First question?', 'Short, direct answer.'], ['Second question?', 'Short, direct answer.']] },
  BreadcrumbList: { items: [['Home', 'https://example.com/'], ['Services', 'https://example.com/services/']] },
};
export const SCHEMA_TYPES = Object.keys(SCHEMA_TEMPLATES);

// Remove a key from any text that might echo it (error messages from Google, for example).
export const scrub = (s, key) => { s = String(s ?? ''); return key ? s.split(key).join('[key]') : s; };

export const robots = (url, ua) => T.robotsTest(url, { ua, parse });
export const aiBots = (url) => T.aiBotAccess(url, { parse });
export const serp = (title, desc, url) => T.serpPreview(title, desc, url);

// SERP preview from a live page: read its <title> and meta description.
export async function serpFromUrl(url, { timeout = 20000 } = {}) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), timeout);
  let html = ''; let final = url;
  try {
    const r = await fetch(url, { headers: { 'user-agent': T.UA['chrome-desktop'] }, redirect: 'follow', signal: ctrl.signal });
    if (!r.ok) throw new InputError(`The page returned HTTP ${r.status}.`);
    html = await bodyText(r); final = r.url || url;
  } catch (e) {
    if (e instanceof InputError) throw e;
    throw new InputError('Could not read that page: ' + (e.name === 'AbortError' ? 'timeout' : e.message));
  } finally { clearTimeout(t); }
  const doc = parse(html);
  const m = Array.from(doc.querySelectorAll('meta')).find((x) => (x.getAttribute('name') || '').toLowerCase() === 'description');
  const title = ((doc.querySelector('title') || {}).textContent || '').replace(/\s+/g, ' ').trim();
  return T.serpPreview(title, m ? (m.getAttribute('content') || '').trim() : '', final);
}

export function schemaTemplate(type) { return JSON.stringify(SCHEMA_TEMPLATES[type] || {}, null, 2); }

export function schema(type, jsonText) {
  let data;
  try { data = JSON.parse(String(jsonText || '{}')); } catch (e) { throw new InputError('The JSON is not valid: ' + e.message); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new InputError('The JSON must be an object, like { "name": "..." }.');
  if (type === 'FAQPage' && !Array.isArray(data.faq)) throw new InputError('FAQPage needs "faq": [["Question?", "Answer."], ...].');
  if (type === 'BreadcrumbList' && !Array.isArray(data.items)) throw new InputError('BreadcrumbList needs "items": [["Name", "https://..."], ...].');
  const r = T.makeSchema(type, data);
  const pretty = JSON.stringify(r.json, null, 2);
  return { json: r.json, missing: r.missing || [], recommended: r.recommended || [], snippet: `<script type="application/ld+json">\n${pretty.replace(/<\//g, '<\\/')}\n</script>` };
}

export const PLACE_ID_RE = /^[A-Za-z0-9_-]{10,400}$/;
export async function reviewLink({ placeId = '', query = '' } = {}, key = null) {
  if (placeId) {
    if (!PLACE_ID_RE.test(placeId)) throw new InputError('That does not look like a Place ID (it starts with ChIJ and has letters, numbers, - and _).');
    const r = await T.reviewLink({ placeId });
    return { results: [{ name: '', address: '', placeId: r.placeId, reviewLink: r.reviewLink }] };
  }
  if (!query) throw new InputError('Enter a Place ID, or a business name and city.');
  if (!key) throw new InputError('Searching by name needs a Places key. Add it in Settings, or paste the Place ID.');
  let r;
  try { r = await T.reviewLink({ query, key }); } catch (e) { throw new InputError('Places search failed: ' + scrub(e.message, key)); }
  if (r.error) throw new InputError('Places search failed: ' + scrub(r.error, key));
  return { results: r.results || [] };
}

// Sitemap from CSV rows: url,lastmod,alternates (alternates = "ar=https://...|en=https://...").
export function sitemap(csv) {
  const text = String(csv || '');
  const rows = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (rows.length && /^url\b/i.test(rows[0])) rows.shift();
  if (!rows.length) throw new InputError('Add at least one URL (one per line).');
  const invalid = [];
  rows.forEach((l, i) => { const loc = l.split(',')[0].trim(); if (!/^https?:\/\/[^\s/]+\.[^\s]+/i.test(loc)) invalid.push({ line: i + 1, value: loc.slice(0, 120) }); });
  if (rows.length > 50000) throw new InputError('A sitemap can hold at most 50,000 URLs.');
  const xml = T.makeSitemap(text);
  return { xml, count: (xml.match(/<url>/g) || []).length, invalid };
}
export const MAX_CSV_BYTES = 5 * 1024 * 1024;
export function readCsvFile(path) {
  const ext = extname(String(path)).toLowerCase();
  if (ext !== '.csv' && ext !== '.txt') throw new InputError('Choose a .csv or .txt file.');
  const st = statSync(path);
  if (!st.isFile()) throw new InputError('That is not a file.');
  if (st.size > MAX_CSV_BYTES) throw new InputError('The file is larger than 5 MB.');
  return { name: basename(path), csv: readFileSync(path, 'utf8').replace(/^﻿/, '') };
}

export const hreflang = (url) => T.hreflangTest(url, { parse });
export const compare = (url) => T.compareFetch(url, { parse });
export async function rss(url) {
  const r = await T.parseFeed(url);
  if (!r.status) throw new InputError('Could not read that feed.');
  return { ...r, items: r.items.slice(0, 100) };
}

export async function kg(query, key) {
  if (!key) throw new InputError('Knowledge Graph search needs a key. Add it in Settings.');
  let r;
  try { r = await T.kgSearch(query, key); } catch (e) { throw new InputError('Knowledge Graph search failed: ' + scrub(e.message, key)); }
  if (r.error) throw new InputError('Knowledge Graph search failed: ' + scrub(r.error, key));
  return r;
}

const NOT_BUILT_LABELS = { htaccess: '.htaccess tester', amp: 'AMP validator', mobileFriendly: 'Mobile-Friendly Test', localSearch: 'Local results by location' };
export function links() {
  return {
    updates: [
      { label: 'Google Search Status Dashboard', url: T.LINKS.algoUpdates[0] },
      { label: 'Google Search ranking updates', url: T.LINKS.algoUpdates[1] },
    ],
    notBuilt: Object.entries(T.LINKS.notBuilt).map(([id, note]) => ({ id, label: NOT_BUILT_LABELS[id] || id, note })),
  };
}

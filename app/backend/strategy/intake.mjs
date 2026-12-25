// Client intake: what we need from a customer before work starts (mirrors the "Client intake checklist" doc).
// Saved per client as reports/clients/<slug>.json. Never holds passwords or keys.
import { mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { InputError } from '../validate.mjs';
import { addressOf } from '../../../engine/src/serp.js';
import { INDUSTRY_IDS } from './offsite.mjs';
import { COUNTRIES } from './trends.mjs';

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
function lines(v, max, maxLen, name) {
  const arr = (Array.isArray(v) ? v : String(v ?? '').split(/\r?\n/)).map(clean).filter(Boolean);
  const uniq = [...new Set(arr)];
  if (uniq.length > max) throw new InputError(`${name}: at most ${max} lines.`);
  for (const x of uniq) if (x.length > maxLen) throw new InputError(`${name}: one line is too long (at most ${maxLen} characters).`);
  return uniq;
}
const text = (v, max, name, required = false) => { const s = String(v ?? '').trim(); if (required && !s) throw new InputError(`${name} is required.`); if (s.length > max) throw new InputError(`${name} is too long.`); return s; };
function site(v, name, required = false) {
  let s = clean(v);
  if (!s) { if (required) throw new InputError(`${name} is required.`); return ''; }
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u; try { u = new URL(s); } catch { throw new InputError(`${name} is not a valid address.`); }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.') && u.hostname !== 'localhost') throw new InputError(`${name} is not a valid address.`);
  const A = addressOf(s); if (A.share) throw new InputError(`${name}: a share link does not say which page it leads to. Open the page on Facebook and copy its address.`);
  return A.url; // a website is its first page, a page on Facebook is that page
}
// "Name | value | value" lines.
const piped = (l) => l.split('|').map(clean).filter(Boolean);

export const FIELDS = ['nameAr', 'nameEn', 'website', 'industry', 'oneLiner', 'services', 'locations', 'countries', 'languages', 'customers', 'problems', 'questions', 'customerWords', 'objections', 'experts', 'differentiators', 'proof', 'competitors', 'listings', 'seasons', 'goal', 'rules', 'pagesPerWeek', 'depth', 'maxCompetitorPages', 'aliases', 'gscProperty'];

// Already-normalised intakes (objects) and form input (lines) are both accepted, so normalising twice changes nothing.
const asLines = (v, fn) => (Array.isArray(v) ? v.map((x) => (x && typeof x === 'object' ? fn(x) : x)) : v);
const svcLine = (s) => [s.name, s.price].filter(Boolean).join(' | ');
const compLine = (s) => [s.name, s.website].filter(Boolean).join(' | ');
const expLine = (s) => [s.name, s.title, s.credentials].filter(Boolean).join(' | ');

export function normalizeIntake(c = {}) {
  c = { ...c, services: asLines(c.services, svcLine), competitors: asLines(c.competitors, compLine), experts: asLines(c.experts, expLine) };
  const nameAr = text(c.nameAr, 120, 'Arabic name'); const nameEn = text(c.nameEn, 120, 'English name');
  if (!nameAr && !nameEn) throw new InputError('Enter the business name (Arabic or English).');
  const industry = INDUSTRY_IDS.includes(c.industry) ? c.industry : 'other';
  const services = lines(c.services, 40, 200, 'Services').map((l) => { const [name, price] = piped(l); return { name, price: price || '' }; });
  if (!services.length) throw new InputError('Add at least one service or product (one per line).');
  const competitors = lines(c.competitors, 8, 300, 'Competitors').map((l) => {
    const parts = piped(l); const url = parts.find((p) => /^https?:\/\//i.test(p) || (/\.[a-z]{2,}/i.test(p) && !/\s/.test(p)));
    return { name: parts.find((p) => p !== url) || (url ? new URL(/^https?:/.test(url) ? url : 'https://' + url).hostname : ''), website: url ? site(url, 'Competitor website') : '' };
  });
  const experts = lines(c.experts, 10, 300, 'Experts').map((l) => { const [name, title, ...cred] = piped(l); return { name, title: title || '', credentials: cred.join(' | ') }; });
  const countries = (Array.isArray(c.countries) ? c.countries : String(c.countries || 'JO').split(/[\s,]+/)).map((x) => String(x).toUpperCase()).filter((x) => COUNTRIES[x]);
  const languages = (Array.isArray(c.languages) ? c.languages : ['ar', 'en']).filter((x) => x === 'ar' || x === 'en');
  const per = Number(c.pagesPerWeek ?? 2);
  if (!Number.isInteger(per) || per < 1 || per > 10) throw new InputError('Pages per week must be a whole number from 1 to 10.');
  const maxPages = Number(c.maxCompetitorPages ?? 25);
  if (!Number.isInteger(maxPages) || maxPages < 5 || maxPages > 100) throw new InputError('Pages per site must be a whole number from 5 to 100.');
  return {
    nameAr, nameEn, website: site(c.website, 'Website'), industry, oneLiner: text(c.oneLiner, 400, 'What the business does', true),
    services, locations: lines(c.locations, 20, 80, 'Locations'), countries: countries.length ? [...new Set(countries)] : ['JO'], languages: languages.length ? languages : ['ar'],
    customers: text(c.customers, 1000, 'Customers'), problems: lines(c.problems, 20, 300, 'Problems'), questions: lines(c.questions, 60, 300, 'Questions'),
    customerWords: lines(c.customerWords, 40, 100, 'Customer words'), objections: lines(c.objections, 20, 300, 'Objections'), experts,
    differentiators: lines(c.differentiators, 10, 300, 'What sets them apart'), proof: lines(c.proof, 20, 400, 'Proof'), competitors,
    listings: lines(c.listings, 30, 300, 'Current listings'), seasons: lines(c.seasons, 12, 200, 'Seasons'), goal: text(c.goal, 400, 'Goal'),
    rules: lines(c.rules, 20, 300, 'Rules'), pagesPerWeek: per, depth: ['quick', 'standard', 'deep'].includes(c.depth) ? c.depth : 'standard', maxCompetitorPages: maxPages,
    // Client workspace fields (Home screen): other names the brand goes by, and its Search Console property.
    aliases: lines(c.aliases, 20, 120, 'Other names'), gscProperty: gscProp(c.gscProperty),
  };
}

// A Search Console property: "sc-domain:example.com" (Domain property) or a URL-prefix property "https://example.com/".
function gscProp(v) {
  const s = clean(v); if (!s) return '';
  if (/^sc-domain:[a-z0-9.-]+\.[a-z]{2,}$/i.test(s)) return s.toLowerCase();
  if (/^https?:\/\/[^\s/]+\.[^\s/]+\/?\S*$/i.test(s)) return s.endsWith('/') ? s : s + '/';
  throw new InputError('Search Console property: use sc-domain:example.com or https://example.com/');
}

export const displayName = (i) => i.nameEn || i.nameAr;
export const slug = (s) => clean(s).replace(/[^\p{L}\p{N}.-]+/gu, '_').replace(/^[_.]+|[_.]+$/g, '').slice(0, 80) || 'client';

export const clientsDir = (reportsDir) => join(reportsDir, 'clients');
const ID_RE = /^[\p{L}\p{N}._-]{1,80}$/u;
export function clientPath(dir, id) {
  id = String(id ?? '');
  if (!ID_RE.test(id) || id.startsWith('.')) throw new InputError('That saved client is not valid.');
  const root = resolve(dir) + sep; const f = resolve(dir, id + '.json');
  if (!f.startsWith(root)) throw new InputError('That saved client is not valid.');
  return f;
}
export function listClients(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.json') || f.endsWith('.gsc.json')) continue;
    const id = f.slice(0, -5); if (!ID_RE.test(id)) continue;
    try { const p = join(dir, f); if (!statSync(p).isFile()) continue; const c = JSON.parse(readFileSync(p, 'utf8')); out.push({ id, name: displayName(c) || id, website: c.website || '' }); } catch { /* skip */ }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
export function saveClient(dir, intake) {
  // The strategy form does not show the workspace fields: keep the saved ones when the form leaves them out.
  const id0 = slug(displayName(normalizeIntake({ ...intake, aliases: [], gscProperty: '' })));
  const f0 = clientPath(dir, id0);
  if (existsSync(f0)) { try { const prev = JSON.parse(readFileSync(f0, 'utf8')); intake = { ...intake }; for (const k of ['aliases', 'gscProperty']) if (intake[k] === undefined && prev[k] !== undefined) intake[k] = prev[k]; } catch { /* damaged file: overwrite */ } }
  const i = normalizeIntake(intake); mkdirSync(dir, { recursive: true });
  const id = slug(displayName(i)); writeFileSync(clientPath(dir, id), JSON.stringify(i, null, 2));
  return { id, intake: i };
}
export function loadClient(dir, id) {
  const f = clientPath(dir, id);
  if (!existsSync(f)) throw new InputError('That saved client no longer exists.');
  let c; try { c = JSON.parse(readFileSync(f, 'utf8')); } catch { throw new InputError('That saved client file is damaged.'); }
  return normalizeIntake(c);
}

// Search Console "Queries" export (Performance > Export > CSV). Columns: Top queries, Clicks, Impressions, CTR, Position.
export function parseGscCsv(csv) {
  const rows = String(csv || '').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (rows.length < 2) throw new InputError('That file has no rows.');
  const split = (l) => { const out = []; let cur = ''; let q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map((x) => x.trim()); };
  const head = split(rows[0]).map((h) => h.toLowerCase());
  const col = (re) => head.findIndex((h) => re.test(h));
  const iq = col(/quer|استعلام|طلبات البحث/); const ic = col(/^clicks|نقر/); const ii = col(/impress|مرات الظهور|ظهور/); const ip = col(/position|موضع|ترتيب/);
  if (iq < 0 || ii < 0) throw new InputError('This is not a Search Console Queries export (need the query and impressions columns).');
  const num = (s) => Number(String(s || '').replace(/[%\s]/g, '').replace(',', '.')) || 0;
  return rows.slice(1).map(split).filter((r) => r[iq]).slice(0, 20000).map((r) => ({ query: r[iq], clicks: ic >= 0 ? num(r[ic]) : 0, impressions: num(r[ii]), position: ip >= 0 ? num(r[ip]) : null }));
}

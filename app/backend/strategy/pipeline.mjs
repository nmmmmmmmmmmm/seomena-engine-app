// The one-button client strategy run. Free data + the Anthropic key from Settings. Progress, cancel and honest data labels.
import { mkdirSync, writeFileSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { normalizeIntake, displayName, slug } from './intake.mjs';
import { createSuggestClient, expandSeeds, expansionQueries, SOURCES } from './suggest.mjs';
import { fetchTrending, relevantTrends, CITIES } from './trends.mjs';
import { sampleSite } from './sites.mjs';
import { createLlm, priceOf } from './llm.mjs';
import { buildTables, uncoveredCompetitorTopics, internalLinks, calendar, intentOf, WIN_RULES, VERDICT_RULES, NO_STRENGTH, placesText } from './score.mjs';
import { placesFor, EXPERT_SIGNALS, gapSourcesFromVisibility, INDUSTRIES } from './offsite.mjs';
import { renderStrategyReport, keywordsCsv, planCsv } from './report.mjs';
import { normKey, stems, isArabic } from './normalize.mjs';
import { serpCheck, SERP_MAX_KEYWORDS } from '../serp.mjs';

const abortError = () => { const e = new Error('Cancelled'); e.name = 'AbortError'; return e; };
const check = (signal) => { if (signal && signal.aborted) throw abortError(); };
const INTENT_ENUM = ['transactional', 'local', 'commercial', 'informational', 'navigational', 'jobs', 'irrelevant'];
const PAGE_TYPES = ['service', 'location', 'price', 'comparison', 'case-study', 'faq', 'article'];
export const ASSIGN_BATCH = 150; export const MAX_ASSIGNED = 900; export const BRIEFS = 12;

// Rough numbers shown before the run.
export function estimateRun(intakeIn, { model = 'claude-sonnet-5-5', top10 = false } = {}) {
  const i = normalizeIntake(intakeIn);
  const seeds = Math.min(25, i.services.length * 2 + i.customerWords.length + 4);
  const perSeed = (lang) => expansionQueries('x', lang, i.depth).length;
  const lookups = seeds * Math.round((perSeed('ar') + perSeed('en')) / 2) * SOURCES.length;
  const sites = (i.website ? 1 : 0) + i.competitors.filter((c) => c.website).length;
  const [pi, po] = priceOf(model);
  const assignCalls = Math.ceil(MAX_ASSIGNED / ASSIGN_BATCH);
  const tokIn = 4000 + 14000 + assignCalls * 7000 + 6000 + 3 * 7000; const tokOut = 1500 + 7000 + assignCalls * 6000 + 3000 + 3 * 9000;
  const usd = (tokIn * pi + tokOut * po) / 1e6;
  return { seeds, lookups, sites, pagesPerSite: i.maxCompetitorPages, minutes: Math.max(2, Math.round(lookups / SOURCES.length * 0.42 / 60 + sites * i.maxCompetitorPages * 0.6 / 60 + 3)), usdLow: Math.round(usd * 0.5 * 100) / 100, usdHigh: Math.round(usd * 1.5 * 100) / 100, model, serperSearches: top10 ? SERP_MAX_KEYWORDS : 0 };
}

const intakeText = (i) => [
  `Business: ${i.nameAr} / ${i.nameEn}`.trim(), `Website: ${i.website || 'none yet'}`, `Industry: ${INDUSTRIES[i.industry]}`, `What it does: ${i.oneLiner}`,
  `Services (most important first): ${i.services.map((s) => s.name + (s.price ? ` (${s.price})` : '')).join('; ')}`,
  `Locations: ${i.locations.join(', ') || 'not given'}; countries: ${i.countries.join(', ')}; page languages: ${i.languages.join(', ')}`,
  i.customers && `Customers: ${i.customers}`, i.problems.length && `Problems customers come with: ${i.problems.join('; ')}`,
  i.questions.length && `Questions customers ask: ${i.questions.join(' | ')}`, i.customerWords.length && `Words customers use: ${i.customerWords.join(', ')}`,
  i.objections.length && `Objections: ${i.objections.join('; ')}`, i.experts.length && `Experts: ${i.experts.map((e) => [e.name, e.title, e.credentials].filter(Boolean).join(', ')).join('; ')}`,
  i.differentiators.length && `What sets them apart: ${i.differentiators.join('; ')}`, i.proof.length && `Proof: ${i.proof.join('; ')}`,
  i.competitors.length && `Competitors: ${i.competitors.map((c) => c.name + (c.website ? ` (${c.website})` : '')).join('; ')}`,
  i.seasons.length && `Seasons: ${i.seasons.join('; ')}`, i.goal && `Goal: ${i.goal}`, i.rules.length && `Rules (claims to avoid): ${i.rules.join('; ')}`,
].filter(Boolean).join('\n');

const SYSTEM = `You are the senior SEO and GEO strategist at SEO MENA, an agency in Amman, Jordan. You plan websites that rank on Google and get cited by AI answer engines.
Rules: base everything on the client facts and the data given; never invent facts, prices, numbers, awards or reviews about the client. Arabic must be natural for Jordan (Modern Standard Arabic for page titles, the customers' own words for keywords). One page per search intent: no two pages for the same intent. Core (money) pages come first: services, locations, prices. Supporting pages answer every question around each service and link up to it. Never suggest fake reviews, review gating, hidden text, keyword stuffing, bought links or promises of rankings.`;

// Latest AI visibility JSON for this brand in the reports folder, if any.
export function latestVisibility(outDir, { nameEn = '', nameAr = '', names: more = [] }) {
  if (!existsSync(outDir)) return null;
  const names = [nameEn, nameAr, ...more].filter(Boolean).map((n) => slug(n));
  const files = readdirSync(outDir).filter((f) => /-ai-visibility-\d{4}-\d{2}-\d{2}\.json$/.test(f) && names.some((n) => f.startsWith(n + '-ai-visibility-'))).sort((a, b) => a.slice(-15).localeCompare(b.slice(-15)));
  if (!files.length) return null;
  try { return JSON.parse(readFileSync(join(outDir, files.at(-1)), 'utf8')); } catch { return null; }
}

export async function runStrategyJob({ intake: intakeIn, key, model, outDir, cacheDir = null, gscRows = [], serperKey = null, oprKey = null, serpCache = null, signal = null, onProgress = () => {}, deps = {} }) {
  const f = deps.fetch || fetch; const now = deps.now || (() => new Date());
  const intake = normalizeIntake(intakeIn);
  const llm = createLlm({ key, model, fetch: f, signal });
  const t0 = Date.now(); const notes = [];
  const say = (line, pct) => onProgress({ line, pct: pct == null ? null : Math.max(0, Math.min(1, pct)) });
  const locations = [...new Set([...intake.locations, ...intake.countries.flatMap((c) => CITIES[c] || [])])];

  // 1. Seeds: the phrases customers type, from the intake (AI), with a plain fallback.
  say('Writing seed phrases from the intake', 0.01);
  let seeds = [];
  try {
    const r = await llm.tool({ system: SYSTEM, name: 'seeds', description: 'Search phrases to expand with autocomplete.', maxTokens: 2500,
      user: `${intakeText(intake)}\n\nWrite 12 to 25 short seed phrases (2 to 4 words) that customers type into Google when they need this business, in ${intake.languages.map((l) => (l === 'ar' ? 'Arabic (Jordanian usage)' : 'English')).join(' and ')}. Cover every main service and the customers' own words. No brand names, no locations (locations are added later), no questions.`,
      schema: { type: 'object', properties: { seeds: { type: 'array', maxItems: 25, items: { type: 'object', properties: { text: { type: 'string' }, lang: { type: 'string', enum: ['ar', 'en'] } }, required: ['text', 'lang'] } } }, required: ['seeds'] } });
    seeds = (r.seeds || []).map((s) => ({ text: String(s.text).trim().slice(0, 60), lang: s.lang === 'en' ? 'en' : 'ar' })).filter((s) => s.text);
  } catch (e) { if (e.name === 'AbortError') throw e; notes.push('Seed phrases came from the intake only (AI step failed: ' + e.message + ').'); }
  for (const s of [...intake.services.map((x) => x.name), ...intake.customerWords]) seeds.push({ text: s.slice(0, 60), lang: isArabic(s) ? 'ar' : 'en' });
  const seen = new Set(); seeds = seeds.filter((s) => { const k = normKey(s.text); if (!k || seen.has(k) || !intake.languages.includes(s.lang)) return false; seen.add(k); return true; }).slice(0, 25);
  if (!seeds.length) seeds = intake.services.map((x) => ({ text: x.name, lang: isArabic(x.name) ? 'ar' : 'en' }));
  check(signal);

  // 2 and 3. Autocomplete expansion and site reading run side by side (different hosts).
  say(`Expanding ${seeds.length} seed phrases on Google, YouTube and Bing (${intake.depth} depth)`, 0.03);
  const client = createSuggestClient({ fetch: f, cacheDir, signal, delayMs: deps.delayMs ?? 350 });
  const sitesToRead = [...(intake.website ? [{ name: displayName(intake), website: intake.website, own: true }] : []), ...intake.competitors.filter((c) => c.website)];
  let expPct = 0; let sitePct = 0; const bump = () => say(null, 0.03 + expPct * 0.42 + sitePct * 0.13);
  const [exp, sites] = await Promise.all([
    expandSeeds(seeds, { client, geo: intake.countries[0], depth: intake.depth, signal, onProgress: (p) => { expPct = p.done / Math.max(1, p.total); if (p.line) say(p.line, 0.03 + expPct * 0.42 + sitePct * 0.13); } }),
    (async () => {
      const out = [];
      for (const [n, s] of sitesToRead.entries()) {
        check(signal);
        say(`Reading ${s.own ? 'the client site' : 'competitor ' + s.name}: ${s.website}`, null);
        try { const r = await sampleSite(s.website, { fetch: f, signal, maxPages: intake.maxCompetitorPages, onProgress: (p) => { sitePct = (n + p.done / Math.max(1, p.total)) / sitesToRead.length; bump(); } }); out.push({ ...r, name: s.name, own: !!s.own }); if (r.error) notes.push(`${s.website}: ${r.error}`); for (const x of r.notes) notes.push(`${s.website}: ${x}`); } catch (e) { if (e.name === 'AbortError') throw e; notes.push(`${s.website}: ${e.message}`); }
      }
      return out;
    })(),
  ]);
  notes.push(...exp.notes);
  const own = sites.find((s) => s.own) || { pages: [] }; const comps = sites.filter((s) => !s.own);
  say(`Found ${exp.keywords.length} keywords (${exp.stats.calls} lookups, ${exp.stats.cached} from cache); read ${own.pages.length} client pages and ${comps.reduce((s, c) => s + c.pages.length, 0)} competitor pages`, 0.58);
  check(signal);

  // 4. Trends for zero-day topics.
  const tr = await fetchTrending(intake.countries, { fetch: f, signal });
  if (tr.errors.length) notes.push('Trending searches: ' + tr.errors.join('; '));
  check(signal);

  // Keywords people type about jobs, other countries' cities and the like stay in the table but are ranked low.
  const competitorNames = intake.competitors.map((c) => c.name).filter(Boolean);
  const kwByDemand = [...exp.keywords].sort((a, b) => b.sources.length - a.sources.length || a.bestPos - b.bestPos || b.hits - a.hits);

  // 5. Topical map.
  say('Building the topical map: central entity, pillars and clusters', 0.6);
  const sampleKw = kwByDemand.filter((k) => intentOf(k.keyword, { locations }) !== 'jobs').slice(0, 250).map((k) => k.keyword);
  const compTitles = comps.flatMap((c) => c.pages.map((p) => `${c.name}: ${p.h1 || p.title}`)).slice(0, 90);
  const ownTitles = own.pages.map((p) => `${p.url} | ${p.h1 || p.title}`).slice(0, 60);
  const map = await llm.tool({ system: SYSTEM, name: 'topical_map', description: 'The topical map for the client website.', maxTokens: 12000,
    user: `${intakeText(intake)}\n\nKeywords people type (autocomplete, most frequent first):\n${sampleKw.join('\n')}\n\nCompetitor pages:\n${compTitles.join('\n') || 'none read'}\n\nClient pages today:\n${ownTitles.join('\n') || 'none (new site or not reachable)'}\n\nBuild the topical map: the central entity (what the site is about) and the source context (how the business earns), 4 to 8 pillars and 3 to 10 clusters per pillar. Core pillars are the money pages (services, locations, prices); outer pillars hold supporting answers. Each cluster is one page for one search intent, with Arabic and English titles, a page type, a short primary key phrase (primary_hint, in the main page language), and up to 6 questions it answers. Also give the expert plan (how this client gets seen as the expert), angles that use what sets them apart, and first-to-publish (zero-day) angles for this industry. Use ids like p1 and p1c1.`,
    schema: { type: 'object', required: ['central_entity', 'source_context', 'pillars'], properties: {
      central_entity: { type: 'string' }, source_context: { type: 'string' },
      pillars: { type: 'array', minItems: 1, maxItems: 8, items: { type: 'object', required: ['id', 'name_en', 'name_ar', 'core', 'clusters'], properties: {
        id: { type: 'string' }, name_en: { type: 'string' }, name_ar: { type: 'string' }, core: { type: 'boolean' }, page_title_ar: { type: 'string' }, page_title_en: { type: 'string' },
        clusters: { type: 'array', minItems: 1, maxItems: 10, items: { type: 'object', required: ['id', 'name_en', 'name_ar', 'page_type', 'primary_hint'], properties: {
          id: { type: 'string' }, name_en: { type: 'string' }, name_ar: { type: 'string' }, page_type: { type: 'string', enum: PAGE_TYPES }, intent: { type: 'string', enum: INTENT_ENUM },
          page_title_ar: { type: 'string' }, page_title_en: { type: 'string' }, primary_hint: { type: 'string' }, questions: { type: 'array', maxItems: 6, items: { type: 'string' } }, why: { type: 'string' } } } } } } },
      expert_plan: { type: 'array', items: { type: 'string' } }, differentiator_angles: { type: 'array', items: { type: 'string' } }, zero_day_angles: { type: 'array', items: { type: 'string' } } } } });
  // Unique cluster ids even if the model repeats one.
  const ids = new Set();
  for (const [pi, p] of (map.pillars || []).entries()) { p.id = p.id && !ids.has(p.id) ? p.id : `p${pi + 1}`; ids.add(p.id); for (const [ci, c] of (p.clusters || []).entries()) { c.id = c.id && !ids.has(c.id) ? c.id : `${p.id}c${ci + 1}`; ids.add(c.id); } }
  const clusterList = (map.pillars || []).flatMap((p) => (p.clusters || []).map((c) => `${c.id}: ${c.name_en} / ${c.name_ar} (${c.page_type})`));
  check(signal);

  // 6. Keyword assignment in batches.
  const toAssign = kwByDemand.slice(0, MAX_ASSIGNED);
  const assignments = [];
  const batches = Math.ceil(toAssign.length / ASSIGN_BATCH);
  for (let b = 0; b < batches; b++) {
    check(signal);
    const part = toAssign.slice(b * ASSIGN_BATCH, (b + 1) * ASSIGN_BATCH);
    say(`Classifying keywords ${b * ASSIGN_BATCH + 1} to ${b * ASSIGN_BATCH + part.length} of ${toAssign.length}`, 0.66 + (b / Math.max(1, batches)) * 0.16);
    try {
      const r = await llm.tool({ system: SYSTEM, name: 'assign', description: 'Cluster, intent and relevance for each keyword.', maxTokens: 9000,
        user: `Client: ${displayName(intake)}. ${intake.oneLiner}. Services: ${intake.services.map((s) => s.name).join('; ')}. Serves: ${intake.locations.join(', ') || intake.countries.join(', ')}. Competitor names: ${competitorNames.join(', ') || 'none'}.\n\nClusters:\n${clusterList.join('\n')}\n\nFor each keyword below give: the cluster id it belongs to (null if none fits), the search intent, relevance to this client from 0 (useless) to 5 (exactly what they sell, where they sell it), and a note only when needed (for example "job search", "another country", "competitor brand").\n\n${part.map((k, i) => `${i}: ${k.keyword}`).join('\n')}`,
        schema: { type: 'object', required: ['items'], properties: { items: { type: 'array', items: { type: 'object', required: ['k', 'intent', 'relevance'], properties: { k: { type: 'integer' }, cluster: { type: ['string', 'null'] }, intent: { type: 'string', enum: INTENT_ENUM }, relevance: { type: 'integer', minimum: 0, maximum: 5 }, note: { type: 'string' } } } } } } });
      for (const it of r.items || []) { const k = part[it.k]; if (k) assignments.push({ keyword: k.keyword, cluster: ids.has(it.cluster) ? it.cluster : null, intent: it.intent, relevance: it.relevance, note: it.note || '' }); }
    } catch (e) { if (e.name === 'AbortError') throw e; notes.push(`Keyword batch ${b + 1} was scored with rules only (AI step failed: ${e.message}).`); }
  }
  // Keywords beyond the AI limit: relevance from shared words with the services and seeds.
  const vocab = new Set([...intake.services.map((s) => s.name), ...seeds.map((s) => s.text)].flatMap((t) => stems(t)));
  const assignedKeys = new Set(assignments.map((a) => normKey(a.keyword)));
  for (const k of exp.keywords) if (!assignedKeys.has(k.key)) { const hit = stems(k.keyword).some((s) => vocab.has(s)); assignments.push({ keyword: k.keyword, cluster: null, intent: intentOf(k.keyword, { locations, competitorNames }), relevance: hit ? 3 : 1, note: 'rules only' }); }

  // 7. Scores, coverage, gaps, links, calendar.
  say('Scoring keywords and finding gaps', 0.83);
  const tables = (top10) => buildTables({ keywords: exp.keywords, assignments, map, clientPages: own.pages, competitors: comps, gscRows, locations, competitorNames, top10 });
  let { rows, clusters, cannibal } = tables();
  // The real Google top 10 for the main keyword of each planned page, then for the next best keywords. The rest keeps the estimate, and says so.
  let serp = null;
  if (serperKey) {
    // One search for one set of words: "whitening price" and "price of whitening" show almost the same results.
    const byKey = new Map(rows.map((r) => [r.key, r])); const pick = new Map(); const want = (kw) => { const r = byKey.get(normKey(kw || '')); const words = r && [...new Set(stems(r.keyword))].sort().join(' '); if (r && r.verdict !== 'NO' && pick.size < SERP_MAX_KEYWORDS && !pick.has(words)) pick.set(words, r.keyword); };
    for (const c of calendar(clusters, intake.pagesPerWeek)) want(c.primary); for (const r of rows) want(r.keyword);
    say(`Reading the Google top 10 for ${pick.size} main keywords (Serper)`, 0.84);
    try {
      const R = await serpCheck({ keywords: [...pick.values()], gl: intake.countries[0].toLowerCase(), you: intake.website, serperKey, oprKey, cacheDir: serpCache, assume: true, signal, fetch: f });
      ({ rows, clusters, cannibal } = tables(new Map(R.rows.filter((r) => r.top.length).map((r) => [normKey(r.keyword), r]))));
      serp = { at: now().toISOString(), from: R.rows.map((r) => r.date).filter(Boolean).sort()[0] || null, country: intake.countries[0], read: R.rows.length, searches: R.usage.serperCalls, cached: R.usage.cached, strength: R.hasOpr && !R.oprNote };
      if (R.oprNote) notes.push('Open PageRank: ' + R.oprNote);
    } catch (e) { if (signal && signal.aborted) throw abortError(); notes.push(`The Google top 10 could not be read (${String(e.message || e).split(serperKey).join('[key]').slice(0, 160)}): winnability is an estimate for every keyword.`); }
  }
  const uncovered = uncoveredCompetitorTopics(clusters, comps, locations);
  const links = internalLinks(clusters);
  const cal = calendar(clusters, intake.pagesPerWeek);
  const topicTexts = [...intake.services.map((s) => s.name), ...clusters.map((c) => c.primary), ...seeds.map((s) => s.text)];
  const trends = relevantTrends(tr.items, topicTexts).slice(0, 20);
  check(signal);

  // 8. Off-site plan and briefs.
  say('Writing the off-site plan (third-party places, expert signals)', 0.86);
  const vis = latestVisibility(outDir, intake);
  const gapSources = gapSourcesFromVisibility(vis);
  const places = placesFor(intake.industry);
  let offsite = { places: [], press_angles: [], expert_actions: [] };
  try {
    offsite = await llm.tool({ system: SYSTEM, name: 'offsite', description: 'Where the client must appear outside its own site, and how to be seen as the expert.', maxTokens: 5000,
      user: `${intakeText(intake)}\n\nCurrent listings: ${intake.listings.join('; ') || 'none given'}\nStarting list of places (keep the relevant ones, add others you are sure exist for this industry in ${intake.countries.join(', ')}; mark anything you are not sure about with verify=true):\n${places.map((p) => `${p.name} (${p.url}): ${p.why}`).join('\n')}\n${gapSources.length ? `Sites AI answer engines cited for this brand's questions when it was NOT named (from our AI visibility run): ${gapSources.map((g) => `${g.host} (${g.answers})`).join(', ')}` : 'No AI visibility run for this brand yet.'}\n\nGive: places with priority (1 = this month) and the exact action (create, claim, fix name/address/phone, ask for reviews the honest way, pitch), press and association angles built on the client's real expertise, and expert actions for the named experts. No fake reviews, no review gating, no bought links.`,
      schema: { type: 'object', required: ['places'], properties: { places: { type: 'array', items: { type: 'object', required: ['name', 'priority', 'action'], properties: { name: { type: 'string' }, url: { type: 'string' }, kind: { type: 'string' }, priority: { type: 'integer', minimum: 1, maximum: 3 }, action: { type: 'string' }, verify: { type: 'boolean' } } } }, press_angles: { type: 'array', items: { type: 'string' } }, expert_actions: { type: 'array', items: { type: 'string' } } } } });
  } catch (e) { if (e.name === 'AbortError') throw e; notes.push('Off-site plan uses the starting list only (AI step failed: ' + e.message + ').'); offsite.places = places.map((p) => ({ name: p.name, url: p.url, kind: p.kind, priority: 2, action: p.why })); }
  check(signal);

  const briefTargets = cal.slice(0, BRIEFS).map((c) => clusters.find((x) => x.id === c.cluster)).filter(Boolean);
  const briefs = [];
  for (let b = 0; b < briefTargets.length; b += 4) {
    check(signal);
    const part = briefTargets.slice(b, b + 4);
    say(`Writing page briefs ${b + 1} to ${b + part.length} of ${briefTargets.length}`, 0.88 + (b / Math.max(1, briefTargets.length)) * 0.1);
    try {
      const r = await llm.tool({ system: SYSTEM, name: 'briefs', description: 'Page briefs that follow our GEO rules.', maxTokens: 12000,
        user: `${intakeText(intake)}\n\nWrite a brief for each page below, in ${intake.languages.includes('ar') ? 'Arabic' : 'English'} (headings in the page language). Follow our GEO rules: an answer-first block of 40 to 60 words at the top, one idea per section, specific numbers with a named source (list what to find; never invent numbers), 2 or more quotes from the client's expert (list what to ask them), 2 or more credible sources to cite, the questions the page answers, schema types, internal links (to the pillar and two siblings), and one call to action.\n\n${part.map((c) => `Page ${c.id}: ${c.page_title_ar || c.name_ar} / ${c.page_title_en || c.name_en} (${c.page_type}). Primary keyword: ${c.primary}. Other keywords: ${c.keywords.filter((k) => k.verdict !== 'NO').slice(1, 12).map((k) => k.keyword).join(', ')}. Questions: ${(c.questions || []).join(' | ')}. ${c.clientPage ? 'Existing page to improve: ' + c.clientPage : 'New page.'} Competitors with this topic: ${c.coveredBy.join(', ') || 'none'}.`).join('\n\n')}`,
        schema: { type: 'object', required: ['briefs'], properties: { briefs: { type: 'array', items: { type: 'object', required: ['page', 'h1', 'answer_first', 'sections'], properties: {
          page: { type: 'string' }, h1: { type: 'string' }, meta_title: { type: 'string' }, meta_description: { type: 'string' }, answer_first: { type: 'string' },
          sections: { type: 'array', items: { type: 'object', required: ['h2'], properties: { h2: { type: 'string' }, points: { type: 'array', items: { type: 'string' } } } } },
          questions: { type: 'array', items: { type: 'string' } }, quotes_needed: { type: 'array', items: { type: 'string' } }, stats_to_find: { type: 'array', items: { type: 'string' } },
          sources_to_cite: { type: 'array', items: { type: 'string' } }, schema: { type: 'array', items: { type: 'string' } }, cta: { type: 'string' } } } } } } });
      for (const br of r.briefs || []) briefs.push(br);
    } catch (e) { if (e.name === 'AbortError') throw e; notes.push(`Briefs ${b + 1} to ${b + part.length} were not written (AI step failed: ${e.message}).`); }
  }
  check(signal);

  // 9. Files.
  const date = now().toISOString().slice(0, 10);
  const S = {
    version: 1, at: now().toISOString(), client: { ...intake }, seeds, model: llm.usage().model,
    data: { keywords: rows.length, lookups: exp.stats.calls, fromCache: exp.stats.cached, blockedSources: exp.stats.blocked, sites: sites.map((s) => ({ name: s.name, origin: s.origin, own: s.own, pages: s.pages.length, sitemapUrls: s.sitemapUrls })), trends: tr.items.length, gscRows: gscRows.length, top10: serp, visibilityRun: vis ? vis.at : null },
    map: { central_entity: map.central_entity, source_context: map.source_context, expert_plan: map.expert_plan || [], differentiator_angles: map.differentiator_angles || [], zero_day_angles: map.zero_day_angles || [],
      pillars: (map.pillars || []).map((p) => ({ id: p.id, name_en: p.name_en, name_ar: p.name_ar, core: p.core !== false, page_title_ar: p.page_title_ar || '', page_title_en: p.page_title_en || '' })) },
    clusters: clusters.map(({ keywords, topicStems, ...c }) => ({ ...c, keywordCount: keywords.length, topKeywords: keywords.slice(0, 8).map((k) => ({ keyword: k.keyword, score: k.score, verdict: k.verdict })) })),
    keywords: rows, gaps: { competitorsOnly: clusters.filter((c) => c.gap === 'competitors-only').map((c) => c.id), open: clusters.filter((c) => c.gap === 'open').map((c) => c.id), uncoveredCompetitorTopics: uncovered, cannibal },
    links, calendar: cal, trends, offsite: { places: offsite.places || [], press_angles: offsite.press_angles || [], expert_actions: offsite.expert_actions || [], expert_signals: EXPERT_SIGNALS, gapSources }, briefs,
    notes, usage: llm.usage(), durationSec: Math.round((Date.now() - t0) / 1000),
  };
  mkdirSync(outDir, { recursive: true });
  const base = join(outDir, slug(displayName(intake)) + '-strategy-' + date);
  const files = { html: base + '.html', json: base + '.json', keywords: join(outDir, slug(displayName(intake)) + '-keywords-' + date + '.csv'), plan: join(outDir, slug(displayName(intake)) + '-content-plan-' + date + '.csv') };
  const scrub = (s) => [key, serperKey, oprKey].filter((k) => k && k.length >= 8).reduce((t, k) => t.split(k).join('[key]'), String(s));
  writeFileSync(files.json, scrub(JSON.stringify(S, null, 2)));
  writeFileSync(files.html, scrub(renderStrategyReport(S)));
  writeFileSync(files.keywords, scrub(keywordsCsv(S)));
  writeFileSync(files.plan, scrub(planCsv(S)));
  say(`Done: ${rows.filter((r) => r.verdict === 'GO').length} GO keywords, ${clusters.length} pages planned, about $${S.usage.usd} of AI.`, 1);
  return { files, card: cardOf(S) };
}

export function cardOf(S) {
  const v = (x) => S.keywords.filter((k) => k.verdict === x).length;
  return {
    client: S.client.nameEn || S.client.nameAr, at: S.at, entity: S.map.central_entity, sourceContext: S.map.source_context,
    counts: { keywords: S.keywords.length, go: v('GO'), maybe: v('MAYBE'), no: v('NO'), pillars: S.map.pillars.length, clusters: S.clusters.length, create: S.clusters.filter((c) => c.action === 'create').length, improve: S.clusters.filter((c) => c.action === 'improve').length, competitorsOnly: S.gaps.competitorsOnly.length, open: S.gaps.open.length, trends: S.trends.length, briefs: S.briefs.length },
    pillars: S.map.pillars.map((p) => ({ ...p, clusters: S.clusters.filter((c) => c.pillarId === p.id).map((c) => ({ id: c.id, name_ar: c.name_ar, name_en: c.name_en, page_type: c.page_type, primary: c.primary, go: c.go, maybe: c.maybe, action: c.action, clientPage: c.clientPage, coveredBy: c.coveredBy, gap: c.gap })) })),
    topKeywords: S.keywords.filter((k) => k.verdict !== 'NO').slice(0, 60).map((k) => ({ keyword: k.keyword, score: k.score, verdict: k.verdict, intent: k.intent, demand: k.demand, demandBasis: k.demandBasis, win: k.win, winBasis: k.winBasis, difficulty: k.difficulty, places: placesText(k.room), held: !!k.held, ranking: k.ranking, cluster: k.cluster })),
    calendar: S.calendar.slice(0, 40), trends: S.trends.slice(0, 10).map((t) => ({ title: t.title, geo: t.geo, traffic: t.traffic, matches: t.matches })), zeroDayAngles: S.map.zero_day_angles,
    top10: S.data.top10, winRules: S.data.top10 ? `${WIN_RULES} ${VERDICT_RULES}` : VERDICT_RULES, noStrength: NO_STRENGTH, places: S.offsite.places.slice(0, 20), gapSources: S.offsite.gapSources, notes: S.notes, usage: S.usage, durationSec: S.durationSec,
  };
}

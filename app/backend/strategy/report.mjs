// Strategy report (HTML, no JavaScript, so it opens in the app's viewer) and Excel-ready CSV files.
import { WIN_LABEL } from './score.mjs';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const A = (s) => `<span dir="auto">${esc(s)}</span>`;
const VERDICT = { GO: 'go', MAYBE: 'maybe', NO: 'no' };
const TYPE = { service: 'Service', location: 'Location', price: 'Price', comparison: 'Comparison', 'case-study': 'Case study', faq: 'FAQ', article: 'Article' };
const ul = (items) => (items && items.length ? `<ul>${items.map((x) => `<li>${A(x)}</li>`).join('')}</ul>` : '<p class="muted">None.</p>');
const link = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? `<a href="${esc(u)}">${esc(x.hostname + x.pathname)}</a>` : esc(u); } catch { return esc(u); } };

export const WEBSITE_STANDARDS = [
  'Fonts do not rank pages; speed and readability do. Self-host WOFF2 files, subset to Arabic and Latin, use font-display: swap, preload the main text font, and keep to 2 families and 3 weights.',
  'Arabic text fonts that read well on phones: Readex Pro, IBM Plex Sans Arabic, Noto Kufi Arabic or Noto Naskh Arabic, Tajawal, Almarai, Cairo. Display: Reem Kufi, El Messiri, Alexandria. Body 16 px or more, line height 1.7 to 1.9 for Arabic.',
  'Mobile budget: LCP under 2.5 s, INP under 200 ms, CLS under 0.1 (Core Web Vitals).',
  'Every page: one H1, an answer-first block of 40 to 60 words, a visible "last updated" date, the author with credentials, schema (Organization or LocalBusiness, Person, Service, FAQPage, BreadcrumbList) that matches the visible text.',
  'Real photos and real numbers. No stock people, no AI-looking filler text, no hidden text.',
];

export function renderStrategyReport(S) {
  const c = S.client; const name = c.nameEn || c.nameAr;
  const v = (x) => S.keywords.filter((k) => k.verdict === x).length;
  const clusterName = new Map(S.clusters.map((x) => [x.id, x.name_ar || x.name_en]));
  const pillars = S.map.pillars.map((p) => {
    const cl = S.clusters.filter((x) => x.pillarId === p.id);
    return `<section class="pillar"><h3>${A(p.name_ar)} <span class="muted">${esc(p.name_en)}</span> ${p.core ? '<span class="tag core">Core (money)</span>' : '<span class="tag">Supporting</span>'}</h3>
<table><thead><tr><th>Page</th><th>Type</th><th>Primary keyword</th><th class="n">GO</th><th class="n">MAYBE</th><th>Action</th><th>Competitors with it</th></tr></thead><tbody>
${cl.map((x) => `<tr><td>${A(x.page_title_ar || x.name_ar)}<div class="muted small">${esc(x.page_title_en || x.name_en)}</div></td><td>${esc(TYPE[x.page_type] || x.page_type)}</td><td>${A(x.primary)}</td><td class="n">${x.go}</td><td class="n">${x.maybe}</td><td>${x.action === 'improve' ? 'Improve ' + link(x.clientPage) : 'Create'}</td><td>${x.coveredBy.length ? esc(x.coveredBy.join(', ')) : '<span class="tag open">Nobody yet</span>'}</td></tr>`).join('')}
</tbody></table></section>`;
  }).join('');
  const kwRows = S.keywords.filter((k) => k.verdict !== 'NO').slice(0, 200).map((k) => `<tr><td>${A(k.keyword)}</td><td class="n"><b>${k.score}</b></td><td><span class="v ${VERDICT[k.verdict]}">${k.verdict}</span></td><td>${esc(k.intent)}</td><td class="n">${k.demand}${k.demandBasis === 'search-console' ? ' <span class="tag">GSC</span>' : ''}</td><td class="n">${k.win}<div class="muted small">${esc(WIN_LABEL[k.winBasis] || 'estimate')}</div>${k.room ? `<div class="small">${k.room.open} of ${k.room.of} places open</div>` : ''}${(k.ranking || []).length ? `<div class="small" dir="ltr">${esc(k.ranking.join(', '))}</div>` : ''}</td><td class="n">${k.relevance}</td><td>${A(clusterName.get(k.cluster) || '')}</td></tr>`).join('');
  const cal = S.calendar.map((r) => `<tr><td class="n">${r.week}</td><td>${A(r.title_ar)}<div class="muted small">${esc(r.title_en)}</div></td><td>${esc(TYPE[r.page_type] || r.page_type)}</td><td>${A(r.primary)}</td><td>${r.action === 'improve' ? 'Improve' : 'Create'}</td></tr>`).join('');
  const gapC = S.clusters.filter((x) => x.gap === 'competitors-only'); const openC = S.clusters.filter((x) => x.gap === 'open');
  const briefs = S.briefs.map((b) => `<section class="brief"><h3>${A(b.h1)}</h3>${b.meta_title ? `<p class="small"><b>Title tag:</b> ${A(b.meta_title)}<br><b>Description:</b> ${A(b.meta_description || '')}</p>` : ''}
<p class="answer">${A(b.answer_first)}</p>${(b.sections || []).map((s) => `<h4>${A(s.h2)}</h4>${ul(s.points)}`).join('')}
<div class="cols"><div><h4>Questions answered</h4>${ul(b.questions)}</div><div><h4>Quotes to get from the expert</h4>${ul(b.quotes_needed)}</div><div><h4>Numbers to find (with source)</h4>${ul(b.stats_to_find)}</div><div><h4>Sources to cite</h4>${ul(b.sources_to_cite)}</div></div>
<p class="small"><b>Schema:</b> ${esc((b.schema || []).join(', '))}. <b>Call to action:</b> ${A(b.cta || '')}</p></section>`).join('');
  const places = (S.offsite.places || []).sort((a, b) => (a.priority || 3) - (b.priority || 3)).map((p) => `<tr><td class="n">${p.priority || ''}</td><td>${esc(p.name)}${p.verify ? ' <span class="tag">verify</span>' : ''}</td><td>${p.url ? link(p.url) : ''}</td><td>${esc(p.kind || '')}</td><td>${A(p.action)}</td></tr>`).join('');
  const trends = S.trends.map((t) => `<tr><td>${A(t.title)}</td><td>${esc(t.geo)}</td><td>${esc(t.traffic)}</td><td>${A(t.matches.join(', '))}</td><td>${t.news[0] ? link(t.news[0].url) : ''}</td></tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(name)}: SEO and GEO strategy</title>
<style>
body{font-family:'Readex Pro','Segoe UI',Tahoma,Arial,sans-serif;color:#0B1220;margin:0;background:#fff;font-size:14px;line-height:1.6}
main{max-width:1100px;margin:0 auto;padding:32px 24px 64px}h1{font-size:26px;margin:0 0 4px}h2{font-size:19px;margin:40px 0 12px;padding-top:16px;border-top:2px solid #0057FF}h3{font-size:16px;margin:20px 0 8px}h4{font-size:14px;margin:12px 0 4px}
.muted{color:#5B6472}.small{font-size:12px}table{width:100%;border-collapse:collapse;margin:8px 0 16px;font-size:13px}th{text-align:left;color:#5B6472;font-weight:500;border-bottom:1px solid #DDE1E7;padding:6px}td{border-bottom:1px solid #EEF0F3;padding:6px;vertical-align:top}
.n{text-align:right;font-variant-numeric:tabular-nums}.tag{display:inline-block;font-size:11px;padding:1px 7px;border-radius:9px;background:#EEF0F3;color:#5B6472;font-weight:500}.tag.core{background:#EEF3FF;color:#0057FF}.tag.open{background:#E8F5EE;color:#0B8043}
.v{font-size:11px;font-weight:700;padding:1px 7px;border-radius:4px}.v.go{background:#E8F5EE;color:#0B8043}.v.maybe{background:#FFF8E6;color:#8A5A00}.v.no{background:#FDEDEC;color:#D93025}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:16px 0}.stat{border:1px solid #DDE1E7;border-radius:10px;padding:10px 14px}.stat b{display:block;font-size:24px}
.box{border:1px solid #DDE1E7;border-radius:10px;padding:12px 16px;background:#F7F8FA}.answer{border-left:4px solid #0057FF;background:#EEF3FF;padding:10px 14px;border-radius:6px}
.brief{border:1px solid #DDE1E7;border-radius:10px;padding:4px 18px 10px;margin:12px 0}.cols{display:grid;grid-template-columns:1fr 1fr;gap:4px 24px}ul{margin:4px 0 8px;padding-inline-start:20px}a{color:#0057FF}
[dir=auto]{unicode-bidi:plaintext}
</style></head><body><main>
<p class="muted small">SEO MENA Engine · client strategy · ${esc(S.at.slice(0, 10))}</p>
<h1>${A(name)}: SEO and GEO strategy</h1>
<p class="muted">${A(c.oneLiner)}</p>
<div class="stats"><div class="stat"><b>${S.keywords.length}</b>keywords found</div><div class="stat"><b>${v('GO')}</b>GO keywords (${v('MAYBE')} MAYBE)</div><div class="stat"><b>${S.clusters.length}</b>pages planned in ${S.map.pillars.length} pillars</div><div class="stat"><b>${gapC.length + openC.length}</b>content gaps</div></div>
<div class="box small"><b>About the data.</b> Keywords come from Google, YouTube and Bing autocomplete (real queries, no volumes). Demand is an estimate from free signals${S.data.gscRows ? ', with Search Console impressions where the client already appears' : ''}. ${S.data.top10 ? `Winnability is measured for ${S.data.top10.read} main keywords from the real Google top 10 (${esc(S.data.top10.country)}, ${S.data.top10.from && S.data.top10.from !== S.data.top10.at.slice(0, 10) ? `read between ${esc(S.data.top10.from)} and ` : ''}${esc(S.data.top10.at.slice(0, 10))})${S.data.top10.strength ? ', with the strength of the ranking sites from Open PageRank' : '; the strength of the ranking sites is assumed from the kind of site, because no Open PageRank key is saved'}, and an estimate for the others. Measured winnability = 5 × the share of the first page that directories, portals, hospitals and other strong websites do not hold (a place higher up counts more).` : 'Winnability is an estimate for every keyword: the Google top 10 was not read.'} Competitor coverage comes from reading their pages, not from their rankings. Score = (0.30 value + 0.25 demand + 0.25 winnability + 0.10 click safety + 0.10 relevance) / 5 × 100; GO from 70, MAYBE 50 to 69. ${S.data.lookups} lookups, ${S.data.fromCache} from cache. AI model ${esc(S.usage.model)}, ${S.usage.calls} calls, about $${S.usage.usd}.${S.data.blockedSources.length ? ' Sources that stopped answering: ' + esc(S.data.blockedSources.join(', ')) + '.' : ''}</div>

<h2>Central entity and source context</h2>
<p><b>The site is about:</b> ${A(S.map.central_entity)}</p><p><b>How the business earns:</b> ${A(S.map.source_context)}</p>
<h3>How the client becomes the expert</h3>${ul(S.map.expert_plan)}
${S.map.differentiator_angles.length ? `<h3>Angles only this client can own</h3>${ul(S.map.differentiator_angles)}` : ''}

<h2>Topical map: pillars and clusters</h2>
<p class="muted">One page per search intent. Core pillars are built first; each supporting page links up to its pillar and to two siblings, and the pillar links down to all of them (${S.links.length} planned links).</p>
${pillars}
${S.gaps.cannibal.length ? `<p class="small"><b>Check:</b> these pages would compete for the same keyword: ${S.gaps.cannibal.map((x) => esc(x[0] + ' and ' + x[1] + ' (' + x[2] + ')')).join('; ')}.</p>` : ''}

<h2>Content plan</h2>
<p class="muted">${esc(c.pagesPerWeek)} pages a week, money pages first. The CSV file has the same plan for Excel.</p>
<table><thead><tr><th class="n">Week</th><th>Page</th><th>Type</th><th>Primary keyword</th><th>Action</th></tr></thead><tbody>${cal}</tbody></table>

<h2>Content gap</h2>
<h3>Competitors have a page, the client does not (${gapC.length})</h3>${ul(gapC.map((x) => `${x.name_ar || x.name_en} (${x.coveredBy.join(', ')})`))}
<h3>Nobody covers it yet: first-mover pages (${openC.length})</h3>${ul(openC.map((x) => x.name_ar || x.name_en))}
${S.gaps.uncoveredCompetitorTopics.length ? `<h3>Competitor pages outside the map (review)</h3><table><thead><tr><th>Site</th><th>Page</th></tr></thead><tbody>${S.gaps.uncoveredCompetitorTopics.map((x) => `<tr><td>${esc(x.site)}</td><td>${A(x.title)}<div class="small">${link(x.url)}</div></td></tr>`).join('')}</tbody></table>` : ''}

<h2>Keywords (top ${Math.min(200, v('GO') + v('MAYBE'))} of ${S.keywords.length})</h2>
<p class="muted small">Demand and winnability 0 to 5; under each winnability stands whether it is measured or an estimate, how many places of the first page a small business website could take, and who ranks first. Relevance 0 to 5 from the AI check. All keywords, including NO, are in the CSV file.</p>
<table><thead><tr><th>Keyword</th><th class="n">Score</th><th>Verdict</th><th>Intent</th><th class="n">Demand</th><th class="n">Win</th><th class="n">Rel.</th><th>Page</th></tr></thead><tbody>${kwRows}</tbody></table>

<h2>Zero-day: publish first</h2>
${trends ? `<table><thead><tr><th>Trending search</th><th>Country</th><th>Traffic</th><th>Shared words</th><th>News</th></tr></thead><tbody>${trends}</tbody></table>` : '<p class="muted">No trending search today matched the client\'s topics. Run again before planning each week.</p>'}
<h3>Angles to be first on</h3>${ul(S.map.zero_day_angles)}
${c.seasons.length ? `<h3>Seasons</h3>${ul(c.seasons)}` : ''}

<h2>Third-party presence and trust</h2>
<p class="muted">The same name, address and phone everywhere. Places marked "verify" were suggested by the AI and must be checked before use.</p>
<table><thead><tr><th class="n">Priority</th><th>Place</th><th>Link</th><th>Kind</th><th>Action</th></tr></thead><tbody>${places}</tbody></table>
${S.offsite.gapSources.length ? `<h3>Sites AI engines cited when the client was not named</h3><p class="muted small">From the AI visibility run of ${esc(S.data.visibilityRun ? S.data.visibilityRun.slice(0, 10) : '')}.</p>${ul(S.offsite.gapSources.map((g) => `${g.host} (${g.answers} answers)`))}` : '<p class="small muted">Run AI visibility for this brand to see which sites the engines cite; the next strategy run adds them here.</p>'}
<h3>Expert signals</h3>${ul([...S.offsite.expert_actions, ...S.offsite.expert_signals])}
${S.offsite.press_angles.length ? `<h3>Press and association angles</h3>${ul(S.offsite.press_angles)}` : ''}

<h2>Page briefs (${S.briefs.length})</h2>${briefs || '<p class="muted">No briefs.</p>'}

<h2>Website standards</h2>${ul(WEBSITE_STANDARDS)}

${S.notes.length ? `<h2>Run notes</h2>${ul(S.notes)}` : ''}
<p class="muted small">Seeds: ${A(S.seeds.map((s) => s.text).join(', '))}. Sites read: ${esc(S.data.sites.map((s) => `${s.name} (${s.pages} pages)`).join(', ') || 'none')}. Run time ${Math.round(S.durationSec / 60)} min.</p>
</main></body></html>`;
}

const csvCell = (v) => { const s = String(v ?? ''); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const csv = (rows) => '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
export function keywordsCsv(S) {
  const cn = new Map(S.clusters.map((c) => [c.id, c.name_ar || c.name_en]));
  return csv([['keyword', 'score', 'verdict', 'intent', 'value', 'demand', 'demand_basis', 'winnability', 'winnability_basis', 'difficulty', 'open_places', 'ranks_first', 'click_safety', 'relevance', 'page', 'sources', 'hits', 'best_position', 'gsc_impressions', 'gsc_position', 'note'],
    ...S.keywords.map((k) => [k.keyword, k.score, k.verdict, k.intent, k.value, k.demand, k.demandBasis, k.win, WIN_LABEL[k.winBasis] || 'estimate', k.difficulty ?? '', k.room ? `${k.room.open} of ${k.room.of}` : '', (k.ranking || []).join(' '), k.click, k.relevance, cn.get(k.cluster) || '', (k.sources || []).join(' '), k.hits, k.bestPos + 1, k.gscImpressions ?? '', k.gscPosition ?? '', k.note])]);
}
export function planCsv(S) {
  return csv([['week', 'page_ar', 'page_en', 'type', 'pillar', 'primary_keyword', 'action', 'existing_url', 'go_keywords', 'maybe_keywords'],
    ...S.calendar.map((r) => [r.week, r.title_ar, r.title_en, r.page_type, r.pillar, r.primary, r.action, r.url, r.go, r.maybe])]);
}

// Toolbox: Keyword data tab (Wikipedia interest, most read in Jordan, Open PageRank). Uses app.js and toolbox.js helpers.
'use strict';

// Bar heights are set through the style object (the CSP blocks inline style attributes).
const spark = (monthly) => { const max = Math.max(1, ...monthly.map((m) => m.views)); return el('span', { class: 'spark', title: monthly.map((m) => `${m.month}: ${m.views}`).join('\n') }, ...monthly.map((m) => { const i = el('i'); i.style.height = `${Math.max(2, Math.round((m.views / max) * 24))}px`; return i; })); };
const n0 = (x) => (x == null ? '—' : Number(x).toLocaleString('en-US'));

$('t-wiki-form').addEventListener('submit', (e) => {
  e.preventDefault();
  runTool('wiki', () => call(api.tools.wikiDemand, { keywords: $('t-wiki-kws').value }), (rows, out) => put(out,
    table(['Keyword', 'Wikipedia article', 'Median monthly readers', 'Last 3 months vs 3 before', 'Peak month', '12 months'], rows.map((r) => [
      el('span', { dir: 'auto', text: r.keyword }), r.article ? el('span', { dir: 'auto', text: `${r.article} (${r.lang})` }) : el('span', { class: 'hint', text: r.note || 'no match' }),
      n0(r.median), r.trend == null ? '—' : `${r.trend > 0 ? '+' : ''}${r.trend}%`, r.peak ? `${r.peak.slice(0, 4)}-${r.peak.slice(4)}` : '—', r.monthly.length ? spark(r.monthly) : '']), [2, 3]),
    el('p', { class: 'hint top-gap-s', text: 'Readers of the language edition worldwide, not searches in Jordan. Compare topics with each other and over time.' })), $('t-wiki-run'));
});
$('t-wiki-top').addEventListener('click', () => {
  runTool('wiki', () => call(api.tools.wikiTop, { country: 'JO' }), (r, out) => put(out,
    el('p', { text: `Most-read Wikipedia articles from Jordan, ${r.month}` }),
    table(['#', 'Article', 'Edition', 'Readers'], r.articles.map((a) => [String(a.rank), el('span', { dir: 'auto', text: a.article }), a.project.replace('.wikipedia', ''), n0(a.views)]), [0, 3]),
    el('p', { class: 'hint top-gap-s', text: r.note + ' Use it to spot topics people in Jordan are reading about now.' })), $('t-wiki-top'));
});
$('t-opr-form').addEventListener('submit', (e) => {
  e.preventDefault();
  runTool('opr', () => call(api.tools.domainStrength, { domains: $('t-opr-domains').value }), (rows, out) => put(out,
    table(['Domain', 'Open PageRank (0-10)', 'Global rank', 'Referring domains'], rows.map((r) => [el('span', { dir: 'ltr', text: r.domain }), r.found ? String(r.pageRank ?? '—') : 'not found', n0(r.rank), n0(r.referringDomains)]), [1, 2, 3]),
    el('p', { class: 'hint top-gap-s', text: 'From the Common Crawl link graph. Use it to judge how strong the sites ranking for a keyword are (winnability), not as a Google metric.' })), $('t-opr-run'));
});

// ---- Top 10 check: difficulty estimate, intent, SERP features, weak spots and clusters (Serper + Open PageRank) ----
const SERP_INTENT = { local: 'Local', commercial: 'Commercial', informational: 'Informational', navigational: 'Brand', unclear: 'Unclear' };
const kdClass = (kd) => (kd == null ? '' : kd < 30 ? 'yes' : kd < 50 ? 'partial' : 'no');
const kdCell = (D) => (D.kd == null ? el('span', { class: 'hint', text: '—', title: D.note || '' }) : el('span', { class: 'st ' + kdClass(D.kd), text: `${D.kd} · ${D.label}`, title: `Top 10 strength ${D.strength}/10, strong sites ${Math.round(D.strongShare * 100)}%, titles with the keyword ${Math.round(D.titleShare * 100)}%, weak results ${D.weak}` }));
const kw = { last: null };
const KIND_ONE = { video: 'video', social: 'social post', listing: 'listing', reference: 'reference site', big: 'marketplace, chain or brand', list: '"best" list', article: 'article', homepage: 'homepage', page: 'service page' };
const KIND_MANY = { video: 'videos', social: 'social posts', listing: 'listings', reference: 'reference sites', big: 'marketplaces, chains or brands', list: '"best" lists', article: 'articles', homepage: 'homepages', page: 'service pages' };
const intentText = (I) => { const [a, b] = I.all; return a ? SERP_INTENT[a.intent] + (b && b.signals.length >= 2 ? ' + ' + SERP_INTENT[b.intent].toLowerCase() : '') : 'Unclear'; };

function syncSerpMeta(meta) {
  if (!meta) return;
  if (!$('t-top10-geo').options.length) $('t-top10-geo').replaceChildren(...Object.entries(meta.countries).map(([id, name]) => el('option', { value: id, text: name, selected: id === 'JO' })));
  $('t-top10-run').disabled = !meta.keys.serper;
  $('t-top10-note').textContent = !meta.keys.serper ? 'Needs the Serper key in Settings (free, 2,500 searches). One search per keyword, cached for 7 days.'
    : meta.keys.opr ? 'One Serper search per keyword (cached 7 days). Domain strength from Open PageRank.' : 'One Serper search per keyword (cached 7 days). Add the free Open PageRank key in Settings for the difficulty estimate.';
}
const loadToolboxBase = loaders.toolbox;
loaders.toolbox = async () => { await loadToolboxBase(); syncSerpMeta(tb.meta); };

$('t-top10-form').addEventListener('submit', (e) => {
  e.preventDefault();
  runTool('top10', () => call(api.tools.serpCheck, { keywords: $('t-top10-kws').value, geo: $('t-top10-geo').value, you: $('t-top10-you').value.trim(), minShared: Number($('t-top10-min').value) }), renderTop10, $('t-top10-run'));
});

function renderTop10(R, out) {
  kw.last = R;
  const you = R.rows.some((r) => r.top.some((t) => t.you)) || $('t-top10-you').value.trim();
  const fmt = (r) => r.formats.slice(0, 2).map((f) => `${f.n} ${(f.n === 1 ? KIND_ONE : KIND_MANY)[f.kind] || f.kind}`).join(', ');
  const U = R.usage;
  put(out,
    table(['Keyword', 'Difficulty (0-100)', 'Intent', 'SERP features', 'What ranks', 'Weak spots', ...(you ? ['You'] : [])], R.rows.map((r) => [
      el('span', { dir: 'auto', text: r.keyword }), kdCell(r.difficulty),
      el('span', { text: intentText(r.intent), title: r.intent.all.map((x) => `${SERP_INTENT[x.intent]}: ${x.signals.join(', ')}`).join('\n') }),
      r.features.join(', ') || (r.featuresSent ? '—' : el('span', { class: 'muted', title: 'Serper sent only the list of websites. Look at the results page yourself for the map box, questions and videos.', text: 'not sent' })), fmt(r), r.weakSpots.length ? `${r.weakSpots.length} (` + r.weakSpots.slice(0, 2).map((w) => `#${w.rank} ${w.domain}`).join(', ') + (r.weakSpots.length > 2 ? ', …)' : ')') : 'none',
      ...(you ? [r.youRank ? `#${r.youRank}` : 'not in top 10'] : [])])),
    el('h3', { class: 'top-gap', text: `Clusters: one page for each (top 10s sharing ${R.minShared}+ URLs)` }),
    el('ol', { class: 'plain-list clusters' }, ...R.clusters.map((c) => el('li', {}, el('b', {}, el('bdi', { text: c.seed })),
      ...(c.keywords.length > 1 ? c.keywords.slice(1).flatMap((k) => [' + ', el('bdi', { text: k.keyword }), ` (${k.shared} shared)`]) : [el('span', { class: 'hint', text: ' (its own page)' })])))),
    el('h3', { class: 'top-gap', text: 'Top 10 per keyword' }),
    ...R.rows.map((r) => el('details', { class: 'serp-kw' },
      el('summary', {}, el('bdi', { text: r.keyword }), ` · difficulty ${r.difficulty.kd ?? '—'} · ${intentText(r.intent)}`),
      table(['#', 'Page', 'Kind', 'Open PageRank', 'Keyword in title'], r.top.map((t) => [String(t.rank), el('div', { title: t.url }, el('div', { dir: 'auto', text: t.title || t.domain }), el('div', { class: 'ex', dir: 'ltr', text: t.domain + (t.you ? ' (you)' : '') })), KIND_ONE[t.kind] || t.kind, t.opr == null ? '—' : String(t.opr), t.titleMatch]), [0, 3]),
      r.titleGap ? el('p', { class: 'note ok top-gap-s', text: r.titleGap }) : null,
      r.intent.all.length ? el('p', { class: 'hint top-gap-s', text: 'Intent signals: ' + r.intent.all.map((x) => `${SERP_INTENT[x.intent]} (${x.signals.join(', ')})`).join('; ') }) : null,
      r.questions.length ? el('p', { class: 'hint', dir: 'auto', text: 'People also ask: ' + r.questions.join(' · ') }) : null,
      r.related.length ? el('p', { class: 'hint', dir: 'auto', text: 'Related searches: ' + r.related.join(' · ') }) : null,
      el('div', { class: 'btns top-gap-s' }, el('button', { type: 'button', class: 'btn small', text: 'Open in Content Editor', onclick: () => window.openInContentEditor({ keyword: r.keyword, urls: r.top.map((t) => t.url), questions: r.questions, geo: $('t-top10-geo').value }) })))),
    el('p', { class: 'hint top-gap', text: 'Difficulty is an estimate, not Google or Semrush data: 8 × the position-weighted Open PageRank of the top 10 (social posts count as weak pages) + 15 × the share of strong sites (5+) + 10 × the share of titles with the full keyword − 2 per weak result. Compare keywords with each other and check it against your own rankings.' }),
    el('p', { class: 'hint', text: `${U.serperCalls} Serper searches, ${U.cached} from cache${R.hasOpr ? `, ${U.oprLookups} Open PageRank lookups` : ''}.${R.oprNote ? ' Open PageRank: ' + R.oprNote : ''}` }));
}

// ---- Keyword research screen: three tabs (the panels used to live in the Toolbox) ----
const kwScreen = { tab: 'kwdata' };
window.showKwTab = (tab) => {
  kwScreen.tab = tab;
  for (const b of document.querySelectorAll('#kw-nav button')) b.classList.toggle('active', b.dataset.kw === tab);
  for (const id of ['kwdata', 'ideas', 'trending']) $('tool-' + id).hidden = id !== tab;
};
$('kw-nav').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) window.showKwTab(b.dataset.kw); });
loaders.keywords = async () => { await loaders.toolbox(); window.showKwTab(kwScreen.tab); };

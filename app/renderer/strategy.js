// Client strategy screen. Uses helpers from app.js ($, el, call, toast, showError, scoreClass, loaders) and toolbox.js (table, put).
'use strict';

const st = { meta: null, job: null, last: null, id: null, estTimer: null };
const ST_TEXT = ['nameAr', 'nameEn', 'website', 'oneLiner', 'goal', 'services', 'locations', 'customers', 'problems', 'questions', 'customerWords', 'objections', 'experts', 'differentiators', 'proof', 'competitors', 'listings', 'seasons', 'rules'];
const PAGE_TYPE = { service: 'Service', location: 'Location', price: 'Price', comparison: 'Comparison', 'case-study': 'Case study', faq: 'FAQ', article: 'Article' };

function stForm() {
  const v = Object.fromEntries(ST_TEXT.map((k) => [k, $('st-' + k).value]));
  return { ...v, industry: $('st-industry').value,
    countries: [...document.querySelectorAll('#st-countries input:checked')].map((c) => c.value),
    languages: [['ar', 'st-lang-ar'], ['en', 'st-lang-en']].filter(([, id]) => $(id).checked).map(([l]) => l),
    depth: $('st-depth').value, maxCompetitorPages: Number($('st-pages').value), pagesPerWeek: Number($('st-perweek').value) };
}
function stFill(i) {
  const lines = (a, fn = (x) => x) => (Array.isArray(a) ? a.map(fn).join('\n') : a || '');
  for (const k of ['nameAr', 'nameEn', 'website', 'oneLiner', 'goal', 'customers']) $('st-' + k).value = i[k] || '';
  for (const k of ['locations', 'problems', 'questions', 'customerWords', 'objections', 'differentiators', 'proof', 'listings', 'seasons', 'rules']) $('st-' + k).value = lines(i[k]);
  $('st-services').value = lines(i.services, (s) => [s.name, s.price].filter(Boolean).join(' | '));
  $('st-competitors').value = lines(i.competitors, (c) => [c.name, c.website].filter(Boolean).join(' | '));
  $('st-experts').value = lines(i.experts, (e) => [e.name, e.title, e.credentials].filter(Boolean).join(' | '));
  $('st-industry').value = i.industry || 'other';
  for (const c of document.querySelectorAll('#st-countries input')) c.checked = (i.countries || ['JO']).includes(c.value);
  $('st-lang-ar').checked = (i.languages || ['ar']).includes('ar'); $('st-lang-en').checked = (i.languages || []).includes('en');
  $('st-depth').value = i.depth || 'standard'; $('st-pages').value = i.maxCompetitorPages || 25; $('st-perweek').value = i.pagesPerWeek || 2;
  stEstimate();
}
function stClear() { stFill({ countries: ['JO'], languages: ['ar'] }); st.id = null; $('st-gsc-note').textContent = 'No Search Console data for this client.'; }

function renderClients(list, select) {
  $('st-saved').replaceChildren(...(list.length ? list.map((c) => el('option', { value: c.id, text: c.name + (c.website ? '  ·  ' + c.website : '') })) : [el('option', { value: '', text: 'No saved clients yet' })]));
  if (select) $('st-saved').value = select;
  $('st-load').disabled = $('st-delete').disabled = !list.length;
}

async function loadStrategy() {
  try {
    const first = !st.meta;
    st.meta = await call(api.strategy.meta);
    if (first) {
      $('st-industry').replaceChildren(...Object.entries(st.meta.industries).map(([id, name]) => el('option', { value: id, text: name })));
      const MAIN = ['JO', 'SA', 'AE', 'IQ', 'KW', 'QA', 'EG', 'PS'];
      $('st-countries').replaceChildren(...MAIN.map((id) => el('label', { class: 'check' }, el('input', { type: 'checkbox', value: id, checked: id === 'JO' ? true : null }), st.meta.countries[id])));
      $('st-industry').value = 'other';
    }
    $('st-nokey').hidden = st.meta.hasKey;
    if (first || $('st-top10').disabled) $('st-top10').checked = st.meta.serper; // on when the key is there, off until then
    $('st-top10').disabled = !st.meta.serper; if (!st.meta.serper) $('st-top10').checked = false;
    $('st-top10-note').textContent = !st.meta.serper ? '(needs the Serper key in Settings; without it winnability is an estimate)' : `(up to 20 Serper searches; ${st.meta.opr ? 'site strength from Open PageRank' : 'without the free Open PageRank key the strength of the sites is assumed'})`;
    renderClients(st.meta.clients, st.id || $('st-saved').value);
    // Follow the client chosen at the top, unless another client is open and being edited here.
    const active = window.clientCtx && window.clientCtx.id;
    if (active && st.id !== active && (!st.id || st.followsActive)) {
      try { const r = await call(api.strategy.loadClient, active); stFill(r.intake); st.id = active; st.followsActive = true; $('st-saved').value = active; $('st-gsc-note').textContent = r.gscRows ? `${r.gscRows} Search Console queries imported.` : 'No Search Console data for this client.'; } catch { /* the client may have been removed */ }
    }
    stEstimate();
  } catch (e) { toast(e.message); }
}
loaders.strategy = loadStrategy;

async function stEstimate() {
  clearTimeout(st.estTimer);
  st.estTimer = setTimeout(async () => {
    try {
      const e = await call(api.strategy.estimate, stForm(), $('st-top10').checked);
      $('st-estimate').textContent = `About ${e.lookups} autocomplete lookups from ${e.seeds} seed phrases, ${e.sites} ${e.sites === 1 ? 'site' : 'sites'} read (up to ${e.pagesPerSite} pages each), about ${e.minutes} minutes. AI (${e.model}): about $${e.usdLow} to $${e.usdHigh}.${e.serperSearches ? ` Up to ${e.serperSearches} Serper searches.` : ''} Cached answers make reruns faster.`;
    } catch (err) { $('st-estimate').textContent = 'Fill the required fields to see the estimate: ' + err.message; }
  }, 250);
}
$('st-form').addEventListener('input', stEstimate);
$('st-form').addEventListener('change', stEstimate);

$('st-new').addEventListener('click', () => { stClear(); showError('st-error', null); $('st-nameAr').focus(); });
$('st-save').addEventListener('click', async () => {
  showError('st-error', null);
  try { const r = await call(api.strategy.saveClient, stForm()); st.id = r.id; renderClients(r.clients, r.id); toast('Client saved'); } catch (e) { showError('st-error', e); }
});
$('st-load').addEventListener('click', async () => {
  const id = $('st-saved').value; if (!id) return;
  showError('st-error', null);
  try { const r = await call(api.strategy.loadClient, id); stFill(r.intake); st.id = id; st.followsActive = false; $('st-gsc-note').textContent = r.gscRows ? `${r.gscRows} Search Console queries imported.` : 'No Search Console data for this client.'; toast('Client loaded'); } catch (e) { showError('st-error', e); }
});
$('st-delete').addEventListener('click', async () => {
  const id = $('st-saved').value; if (!id) return;
  try { const list = await call(api.strategy.deleteClient, id); if (list) { renderClients(list); if (st.id === id) st.id = null; toast('Moved to the Recycle Bin'); } } catch (e) { showError('st-error', e); }
});
$('st-gsc').addEventListener('click', async () => {
  showError('st-error', null);
  try {
    if (!st.id) { const r = await call(api.strategy.saveClient, stForm()); st.id = r.id; renderClients(r.clients, r.id); }
    const r = await call(api.strategy.importGsc, st.id);
    if (r) { $('st-gsc-note').textContent = `${r.rows} Search Console queries imported.`; toast('Search Console data imported'); }
  } catch (e) { showError('st-error', e); }
});

function stRunning(on) {
  $('st-run').disabled = on; $('st-save').disabled = on; $('st-cancel').hidden = !on; $('st-cancel').disabled = false;
  for (const x of document.querySelectorAll('#st-form input, #st-form textarea, #st-form select')) x.disabled = on;
}
function stLog(line) { const l = $('st-log'); l.textContent += line + '\n'; l.scrollTop = l.scrollHeight; }
function stPct(p) { const v = Math.round(Math.max(0, Math.min(1, p)) * 100); $('st-bar').style.width = v + '%'; $('st-pct').textContent = v + '%'; }

$('st-form').addEventListener('submit', async (e) => {
  e.preventDefault(); showError('st-error', null);
  try {
    const intake = stForm();
    const saved = await call(api.strategy.saveClient, intake); st.id = saved.id; renderClients(saved.clients, saved.id);
    const r = await call(api.strategy.start, { intake, id: st.id, top10: $('st-top10').checked });
    st.job = r.jobId; $('st-log').textContent = ''; stPct(0);
    $('st-status').textContent = 'Running'; $('st-progress-card').hidden = false; $('st-result').hidden = true;
    stRunning(true);
    $('st-progress-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) { showError('st-error', err); }
});
$('st-cancel').addEventListener('click', async () => { if (st.job) { $('st-cancel').disabled = true; $('st-status').textContent = 'Cancelling'; await api.strategy.cancel(st.job); } });
api.on.progress((p) => { if (p.jobId !== st.job) return; if (p.line) stLog(p.line); if (p.pct != null) stPct(p.pct); });
api.on.done((d) => {
  if (d.jobId !== st.job) return;
  st.job = null; stRunning(false);
  if (d.error) { $('st-status').textContent = d.cancelled ? 'Cancelled' : 'Failed'; stLog(d.error); if (!d.cancelled) showError('st-error', new Error(d.error)); return; }
  stPct(1); $('st-status').textContent = 'Finished';
  st.last = d.result; renderStrategy(d.result);
});

function renderStrategy(r) {
  const c = r.card; const n = c.counts;
  $('st-r-client').textContent = c.client;
  $('st-r-meta').textContent = `${new Date(c.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}. ${Math.max(1, Math.round(c.durationSec / 60))} min, ${c.usage.calls} AI calls (${c.usage.model}), about $${c.usage.usd}.`;
  const tile = (label, value, sub) => el('div', { class: 'tile' }, el('div', { class: 'k', text: label }), el('div', { class: 'v', text: String(value) }), sub ? el('div', { class: 'sub', text: sub }) : null);
  put($('st-tiles'),
    tile('Keywords found', n.keywords, `${n.go} GO, ${n.maybe} MAYBE, ${n.no} NO`),
    tile('Pages planned', n.clusters, `${n.pillars} pillars: ${n.create} new, ${n.improve} to improve`),
    tile('Content gaps', n.competitorsOnly + n.open, `${n.competitorsOnly} competitors have, ${n.open} nobody has`),
    tile('Zero-day topics', n.trends, `${n.briefs} page briefs written`));
  put($('st-entity'), el('dt', { text: 'The site is about' }), el('dd', { dir: 'auto', text: c.entity }), el('dt', { text: 'How the business earns' }), el('dd', { dir: 'auto', text: c.sourceContext }));
  $('st-notes').hidden = !c.notes.length; $('st-notes').textContent = c.notes.join(' ');
  put($('st-pillars'), ...c.pillars.map((p) => el('div', { class: 'pillar-block' },
    el('h3', {}, el('span', { dir: 'auto', text: p.name_ar }), ' ', el('span', { class: 'muted', text: p.name_en }), ' ', el('span', { class: 'pill ' + (p.core ? 'pill-core' : ''), text: p.core ? 'Core (money)' : 'Supporting' })),
    table(['Page', 'Type', 'Primary keyword', 'GO', 'Action', 'Competitors with it', ''], p.clusters.map((x) => [
      el('div', {}, el('div', { dir: 'auto', text: x.name_ar }), el('div', { class: 'hint', text: x.name_en })), PAGE_TYPE[x.page_type] || x.page_type, x.primary, x.go,
      x.action === 'improve' ? el('span', { class: 'small break', text: 'Improve ' + x.clientPage }) : 'Create',
      x.coveredBy.length ? x.coveredBy.join(', ') : el('span', { class: 'pill pill-ok', text: 'Nobody yet' }),
      el('div', { class: 'row-btns' },
        el('button', { type: 'button', class: 'btn small', text: 'Write', title: 'Open the Content editor for this page', onclick: () => window.openInContentEditor({ keyword: x.primary, title: x.name_ar || x.name_en, geo: (window.clientCtx && window.clientCtx.intake.countries || [])[0] }) }),
        el('button', { type: 'button', class: 'btn small', text: 'Top 10', title: 'Check the Google top 10 for this page\'s keywords', onclick: () => window.openKeywordTop10([x.primary]) }))]), [3]))));
  put($('st-calendar'), table(['Week', 'Page', 'Type', 'Primary keyword', 'Action'], c.calendar.map((x) => [x.week, x.title_ar || x.title_en, PAGE_TYPE[x.page_type] || x.page_type, x.primary, x.action === 'improve' ? 'Improve' : 'Create']), [0]));
  const V = { GO: 'pill-ok', MAYBE: 'pill-mid', NO: 'pill-bad' };
  const T = c.top10; $('st-kw-note').textContent = `Demand and winnability are 0 to 5. Demand is an estimate${c.topKeywords.some((k) => k.demandBasis === 'search-console') ? ', except where it says GSC (real impressions)' : ''}. ${T ? `Winnability is measured for ${T.read} main keywords from the real Google top 10 (${T.country}, ${T.at.slice(0, 10)}; ${T.searches} searches, ${T.cached} from cache); the others are estimates.${T.strength ? '' : ` ${c.noStrength || 'The strength of the ranking sites is assumed from the kind of site.'}`}` : 'Winnability is an estimate: the Google top 10 was not read.'} ${c.winRules || ''} All keywords are in the CSV file.`;
  const winCell = (k) => el('div', {}, String(k.win), ' ', el('span', { class: 'pill ' + (/^top 10/.test(k.winBasis || '') ? 'pill-ok' : ''), title: k.difficulty != null ? `Difficulty of the top 10: ${k.difficulty} of 100` : '', text: { 'top 10': 'measured', 'top 10, site strength assumed': 'measured, site strength assumed' }[k.winBasis] || 'estimate' }), k.places ? el('div', { class: 'hint', text: k.places }) : null, k.ranking && k.ranking.length ? el('div', { class: 'hint', dir: 'ltr', text: k.ranking.join(', ') }) : null);
  put($('st-keywords'), table(['Keyword', 'Score', 'Verdict', 'Intent', 'Demand', 'Winnability, and who ranks first'], c.topKeywords.map((k) => [k.keyword, k.score, k.held ? el('div', {}, el('span', { class: 'pill ' + V[k.verdict], text: k.verdict }), el('div', { class: 'hint', text: 'big websites hold the first page' })) : el('span', { class: 'pill ' + V[k.verdict], text: k.verdict }), k.intent, k.demand + (k.demandBasis === 'search-console' ? ' (GSC)' : ''), winCell(k)]), [1, 4]));
  put($('st-trends'), c.trends.length ? table(['Trending search', 'Country', 'Traffic'], c.trends.map((t) => [t.title, t.geo, t.traffic]), [2]) : el('p', { class: 'muted', text: 'No trending search matched the client today.' }),
    c.zeroDayAngles && c.zeroDayAngles.length ? el('ul', { class: 'plain-list' }, ...c.zeroDayAngles.map((a) => el('li', { dir: 'auto', text: a }))) : null);
  put($('st-places'), table(['Priority', 'Place', 'Action'], c.places.map((p) => [p.priority || '', p.name + (p.verify ? ' (verify)' : ''), p.action]), [0]),
    c.gapSources.length ? el('p', { class: 'hint', text: 'Cited by AI when the client was not named: ' + c.gapSources.map((g) => g.host).join(', ') }) : null);
  $('st-result').hidden = false;
  $('st-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('st-open').addEventListener('click', () => st.last && call(api.reports.view, st.last.files.html).catch((e) => toast(e.message)));
$('st-folder').addEventListener('click', () => st.last && call(api.reports.showInFolder, st.last.files.html).catch((e) => toast(e.message)));

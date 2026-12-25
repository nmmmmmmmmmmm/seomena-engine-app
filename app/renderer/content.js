// Content editor screen (Surfer-style guidelines + live Content Score + query fan-out).
// Uses helpers from app.js ($, el, call, toast, showError, copy, scoreClass, loaders) and toolbox.js (table, put).
'use strict';

const cs = { meta: null, job: null, project: null, timer: null, last: null, fanout: null, tab: 'terms', countries: null };
const TIER_LABEL = { core: 'Core', strong: 'Strong', extra: 'Extra' };

function contentDraft() { return { title: $('c-title').value, description: $('c-desc').value, url: $('c-url').value.trim(), text: $('c-text').value }; }
// The GEO Lab reads the current draft from here.
window.getContentDraft = () => (cs.project ? contentDraft() : null);
// Keyword data → "Open in Content Editor": fills the setup form with the keyword, its top 10 and People also ask.
window.openInContentEditor = ({ keyword, urls = [], questions = [], geo = '', title = '' }) => {
  go('content');
  if (cs.project && cs.project.keyword !== keyword) { $('c-text').value = ''; $('c-title').value = ''; $('c-desc').value = ''; $('c-url').value = ''; $('c-workspace').hidden = true; cs.project = null; }
  cs.pendingTitle = title || ''; cs.handoff = true; // another screen sent a new keyword: do not reopen the last project
  $('c-keyword').value = keyword; $('c-urls').value = urls.join('\n'); $('c-questions').value = questions.join('\n');
  if (geo && [...$('c-geo').options].some((o) => o.value === geo)) $('c-geo').value = geo;
  $('c-keyword').focus();
};

async function loadContent() {
  try {
    cs.meta = await call(api.content.meta);
    if (!cs.countries) {
      const tm = await call(api.tools.meta); cs.countries = tm.countries;
      $('c-geo').replaceChildren(...Object.entries(cs.countries).map(([id, name]) => el('option', { value: id, text: name, selected: id === 'JO' })));
    }
    fillSaved(cs.meta.projects);
    $('c-serp').disabled = !cs.meta.serper;
    $('c-serp-note').textContent = cs.meta.serper ? 'Serper key is set: "Get Google top 10" fills the URLs, and the People Also Ask questions when Serper sends them (in December 2026 it did not: copy them from Google yourself).' : 'Search the keyword on Google yourself and paste the top results here, or add a Serper key in Settings (2,500 free searches) to fill them in one click.';
    if (cs.meta.open && !cs.project && !cs.handoff) openProject(cs.meta.open);
  } catch (e) { showError('c-error', e); }
}
loaders.content = loadContent;

function fillSaved(list) {
  $('c-saved').replaceChildren(el('option', { value: '', text: list.length ? 'Choose a project' : 'No saved projects yet' }), ...list.map((p) => el('option', { value: p.id, text: `${p.keyword} · ${p.pages} pages · ${String(p.savedAt).slice(0, 10)}` })));
}

$('c-serp').addEventListener('click', async () => {
  showError('c-error', null);
  const b = $('c-serp'); b.disabled = true; b.textContent = 'Searching...';
  try {
    const r = await call(api.content.serp, { keyword: $('c-keyword').value, geo: $('c-geo').value });
    $('c-urls').value = r.results.map((x) => x.url).join('\n');
    if (r.questions.length) $('c-questions').value = [...new Set([...$('c-questions').value.split('\n').filter(Boolean), ...r.questions])].join('\n');
    toast(`${r.results.length} results, ${r.questions.length} questions`);
  } catch (e) { showError('c-error', e); } finally { b.disabled = !(cs.meta && cs.meta.serper); b.textContent = 'Get Google top 10'; }
});

$('c-form').addEventListener('submit', async (e) => {
  e.preventDefault(); showError('c-error', null);
  try {
    const r = await call(api.content.build, { keyword: $('c-keyword').value, urls: $('c-urls').value.split(/\s+/).filter(Boolean), questions: $('c-questions').value.split('\n').map((x) => x.trim()).filter(Boolean) });
    cs.job = r.jobId; $('c-log').textContent = ''; $('c-bar').style.width = '0%'; $('c-progress').hidden = false;
    $('c-build').disabled = true; $('c-cancel').hidden = false;
  } catch (err) { showError('c-error', err); }
});
$('c-cancel').addEventListener('click', () => { if (cs.job) api.content.cancel(cs.job); });
api.on.progress((p) => {
  if (p.jobId !== cs.job) return;
  if (p.line) { const L = $('c-log'); L.textContent += p.line + '\n'; L.scrollTop = L.scrollHeight; }
  if (p.pct != null) $('c-bar').style.width = p.pct + '%';
});
api.on.done((d) => {
  if (d.jobId !== cs.job) return;
  cs.job = null; $('c-build').disabled = false; $('c-cancel').hidden = true;
  if (d.error) { if (!d.cancelled) showError('c-error', new Error(d.error)); return; }
  $('c-bar').style.width = '100%';
  openProject(d.result, { fresh: true });
});

function openProject(P, { fresh = false } = {}) {
  cs.project = P; cs.fanout = null; cs.handoff = false;
  $('c-keyword').value = P.keyword; $('c-urls').value = (P.urls || []).join('\n'); $('c-questions').value = (P.extraQuestions || []).join('\n');
  if (P.draft) { $('c-title').value = P.draft.title || ''; $('c-desc').value = P.draft.description || ''; $('c-url').value = P.draft.url || ''; $('c-text').value = P.draft.text || ''; }
  else if (fresh && !$('c-text').value.trim()) { $('c-title').value = cs.pendingTitle || P.keyword; $('c-text').value = `# ${P.keyword}\n\n`; }
  cs.pendingTitle = '';
  $('c-workspace').hidden = false;
  if (P.failed && P.failed.length) toast(`${P.failed.length} page(s) skipped: see Competitors`);
  renderCompetitors(); renderQuestions(); scoreNow();
}

for (const id of ['c-text', 'c-title', 'c-desc', 'c-url']) $(id).addEventListener('input', () => { clearTimeout(cs.timer); cs.timer = setTimeout(scoreNow, 350); updateCounts(); });
function updateCounts() {
  const t = $('c-text').value; const words = (t.match(/[\p{L}\p{N}]+/gu) || []).length;
  $('c-counts').textContent = `${words} words · about ${Math.max(1, Math.round(words / 200))} min to read · title ${$('c-title').value.length} characters · description ${$('c-desc').value.length}`;
}

async function scoreNow() {
  if (!cs.project) return;
  showError('c-side-error', null);
  try { cs.last = await call(api.content.score, { draft: contentDraft() }); renderScore(cs.last); } catch (e) { showError('c-side-error', e); }
  updateCounts();
}

function renderScore(r) {
  const big = $('c-score'); big.className = 'score-big ' + scoreClass(r.score); big.querySelector('.n').textContent = r.score;
  $('c-seo').textContent = r.seo; $('c-ai').textContent = r.ai;
  $('c-seo-bar').style.width = r.seo + '%'; $('c-ai-bar').style.width = r.ai + '%';
  const C = cs.project.competitorScores;
  $('c-bench').textContent = C && C.n ? `Competitors: average ${C.avg}, top 3 ${C.top3}${C.rho != null ? ` · score vs rank in this SERP: ρ = ${C.rho} (n = ${C.n})` : ''}` : '';
  renderTerms(r); renderStructure(r); renderFacts(r); if (cs.fanout) renderFanout(cs.fanout);
  $('c-sugg').replaceChildren(...(r.suggestions.length ? r.suggestions.map((s) => el('li', { dir: 'auto' }, s.en, el('span', { class: 'pts', text: `+${s.points}` }))) : [el('li', { text: 'Nothing big left. Read it out loud, check every fact, add real photos.' })]));
}

function renderTerms(r) {
  const groups = ['core', 'strong', 'extra'].map((tier) => {
    const items = r.terms.filter((t) => t.tier === tier);
    if (!items.length) return null;
    return [el('h3', { text: `${TIER_LABEL[tier]} terms (${items.filter((t) => t.status === 'ok').length}/${items.length})` }),
      el('ul', { class: 'terms' }, ...items.map((t) => el('li', { class: `${t.status}${t.primary ? ' primary' : ''}`, dir: 'auto', title: `Used ${t.count} times; recommended ${t.min}-${t.max}` }, el('span', { text: t.term }), el('span', { class: 'c', text: `${t.count}/${t.min}-${t.max}` }))))];
  });
  const S = r.seoParts;
  put($('c-tab-terms'),
    el('div', { class: 'legend' }, el('span', { text: `Terms ${S.terms}/${S.terms_max}` }), el('span', { text: `Headings ${S.headings}/${S.headings_max}` }), el('span', { text: `Placement ${S.placement}/${S.placement_max}` }), el('span', { text: 'Green: in range · Yellow: too few · Red: too many' })),
    groups.flat(),
    r.headings.missing.length ? el('p', { class: 'hint', dir: 'auto', text: 'Competitors use these in their headings: ' + r.headings.missing.join('، ') }) : null);
}

function renderStructure(r) {
  const v = r.structure.values; const T = r.structure.targets;
  const row = (label, val, [a, b]) => [label, String(val), `${a}–${b}`, el('span', { class: 'st ' + (val >= a && val <= b ? 'yes' : 'no'), text: val < a ? 'more' : val > b ? 'less' : 'good' })];
  const R = r.readability;
  put($('c-tab-structure'),
    table(['', 'Now', 'Recommended', ''], [row('Words', v.words, T.words), row('Headings (H2-H6)', v.headings, T.headings), row('Paragraphs (8 words or more)', v.paragraphs, T.paragraphs), row('Images', v.images, T.images)], [1, 2]),
    el('p', { class: 'hint top-gap-s', text: `Structure ${r.seoParts.structure}/${r.seoParts.structure_max}. Ranges are the 40th to 80th percentile of the competitor pages.` }),
    el('h3', { class: 'top-gap', text: 'Placement and readability' }),
    table(['Check', 'Now'], [
      ['Keyword in the title', pctTxt(r.placement.titleKeyword)], ['Title length (30-65)', String(r.placement.titleLength)], ['Keyword in the first 100 words', pctTxt(r.placement.keywordInFirst100)],
      ['Meta description length (70-160)', String(r.placement.descriptionLength)], ['Keyword in the H1', pctTxt(r.headings.h1Keyword)],
      ['Average sentence length', `${R.avgSentence} words`], ['Sentences over 25 words', `${R.longSentencePct}%`], ...(R.flesch != null ? [['Flesch reading ease', String(R.flesch)]] : []),
    ]));
}
const pctTxt = (x) => (x >= 1 ? 'Yes' : x > 0 ? `${Math.round(x * 100)}% of its words` : 'No');

function renderFacts(r) {
  const up = r.upfront; const ev = r.evidence;
  put($('c-tab-facts'),
    el('div', { class: 'legend' }, ...r.aiParts.map((p) => el('span', { text: `${({ upfront: 'Upfront answer', facts: 'Facts', evidence: 'Evidence', fanout: 'Fan-out' })[p.id]} ${p.got}/${p.max}` }))),
    el('h3', { text: 'Upfront answer' }),
    table(['Check', 'Now'], [['First paragraph answers with a fact (number, price, time, definition)', up.answerSignal ? 'Yes' : 'No'], ['First paragraph length (25-90 words)', String(up.firstParagraphWords)], ['Keyword in the first 120 words', pctTxt(up.introKeyword)], ['Key facts in the first 120 words', `${Math.round(up.introFacts * 100)}%`]]),
    el('h3', { class: 'top-gap', text: `Facts to state (${r.facts.filter((f) => f.covered).length}/${r.facts.length} covered)` }),
    r.facts.length ? el('ul', { class: 'plain' }, ...r.facts.map((f) => el('li', { dir: 'auto' }, el('span', { class: 'st ' + (f.covered ? 'yes' : 'no'), text: f.covered ? 'covered' : 'missing' }), ' ', el('b', { text: f.fact }), f.numeric ? el('span', { class: 'hint', text: ' (number)' }) : null, f.src === 'ai' ? el('span', { class: 'hint', text: ' · AI answer' }) : null,
      f.examples && f.examples.length && !f.covered ? el('p', { class: 'ex', text: 'Competitors say: ' + f.examples.slice(0, 2).join(' · ') }) : null))) : el('p', { class: 'hint', text: 'No repeated facts found on the competitor pages.' }),
    el('div', { class: 'btns top-gap' }, el('button', { type: 'button', class: 'btn small', text: (cs.project.aiFacts || []).length ? 'Refresh AI answer facts' : 'Add AI answer facts (Claude)', onclick: getAiFacts })),
    el('p', { class: 'hint top-gap-s', text: 'AI answer facts are the facts an AI search answer would state for this keyword (labels only). Fill them with your real numbers; never copy a competitor\'s numbers.' }),
    el('h3', { class: 'top-gap', text: 'Evidence' }),
    table(['Check', 'Now'], [['Numbers per 150 words (aim 1+)', String(ev.numbersPer150)], ['Sources (links or "according to")', String(ev.sources)], ['Expert quote', ev.quotes ? 'Yes' : 'No'], ['Visible date ("Last updated")', ev.date ? 'Yes' : 'No'], ['Price stated', ev.price ? 'Yes' : 'No']]));
}
async function getAiFacts(e) {
  const b = e.target; b.disabled = true; b.textContent = 'Asking Claude...';
  try { const r = await call(api.content.aiFacts); cs.project.aiFacts = r.facts; toast(`${r.facts.length} facts added ($${r.usage.usd})`); await scoreNow(); }
  catch (err) { showError('c-side-error', err); b.disabled = false; b.textContent = 'Add AI answer facts (Claude)'; }
}

const FO_LABEL = { covered: 'answered', partial: 'partly', missing: 'not answered' };
const FO_SRC = { ai: 'AI sub-query', search: 'question you added', competitors: 'competitor question', rules: null };
function renderFanout(F) {
  put($('c-tab-fanout'),
    el('p', { text: `Coverage ${F.coverage}% · ${F.covered} answered, ${F.partial} partly, ${F.missing} not answered · ${F.passages} passages in your draft` }),
    F.gaps.length ? el('div', { class: 'note warn', dir: 'auto' }, 'Competitors answer these and you do not: ' + F.gaps.slice(0, 6).join('، ')) : null,
    el('ul', { class: 'fo' }, ...F.items.map((i) => el('li', {},
      el('div', { class: 'fo-head' }, el('span', { class: 'st ' + i.status, text: FO_LABEL[i.status] || i.status }), el('b', { dir: 'auto', text: i.q })),
      el('div', { class: 'ex' }, [FO_SRC[i.src], `${i.competitors} of ${i.of} competitors answer it`].filter(Boolean).join(' · ')),
      i.status !== 'missing' && i.passage ? el('div', { class: 'ex', dir: 'auto', text: `${i.heading ? i.heading + ': ' : ''}${i.passage.slice(0, 110)}${i.passage.length > 110 ? '…' : ''}` }) : null))),
    fanoutButtons());
}
function fanoutButtons() {
  return el('div', { class: 'btns top-gap' },
    el('button', { type: 'button', class: 'btn small primary', text: cs.fanout ? 'Check again' : 'Check fan-out coverage', onclick: runFanout }),
    el('button', { type: 'button', class: 'btn small', text: (cs.project.fanoutQueries || []).length ? 'Refresh AI sub-queries' : 'Add AI sub-queries (Claude)', onclick: getAiFanout }));
}
async function runFanout() {
  try { cs.fanout = await call(api.content.fanout, { draft: contentDraft() }); renderFanout(cs.fanout); await scoreNow(); } catch (e) { showError('c-side-error', e); }
}
async function getAiFanout(e) {
  const b = e.target; b.disabled = true; b.textContent = 'Asking Claude...';
  try { const r = await call(api.content.aiFanout); cs.project.fanoutQueries = r.queries; toast(`${r.queries.length} sub-queries added ($${r.usage.usd})`); await runFanout(); }
  catch (err) { showError('c-side-error', err); b.disabled = false; }
}

function renderQuestions() {
  const Q = cs.project.model.questions || [];
  put($('c-tab-questions'),
    el('p', { class: 'hint', text: 'Questions from competitor headings and from search. Answer the important ones under their own H2, starting with a one-sentence answer.' }),
    Q.length ? table(['Question', 'Asked by', ''], Q.map((q) => [el('span', { dir: 'auto', text: q.q }), `${q.pages} page(s)${q.search ? ' + search' : ''}`, el('button', { type: 'button', class: 'btn small', text: 'Add as H2', onclick: () => { const t = $('c-text'); t.value = t.value.replace(/\s*$/, '') + `\n\n## ${q.q}\n\n`; t.focus(); scoreNow(); } })])) : el('p', { class: 'hint', text: 'No questions found.' }));
}

function renderCompetitors() {
  const P = cs.project; const C = P.competitorScores || { rows: [] };
  put($('c-tab-competitors'),
    el('p', { class: 'hint', text: 'Each page is scored by a model built from the other pages (leave-one-out), so no page is graded against itself.' }),
    table(['#', 'Page', 'Words', 'Score', 'SEO', 'AI'], C.rows.map((r) => [String(r.rank), el('span', { dir: 'auto', title: r.url, text: r.title || r.url }), String(r.words), el('b', { class: scoreClass(r.score), text: String(r.score) }), String(r.seo), String(r.ai)]), [2, 3, 4, 5]),
    P.failed && P.failed.length ? el('div', { class: 'note warn top-gap' }, el('b', { text: 'Skipped: ' }), ...P.failed.map((f) => el('div', { dir: 'ltr', text: `${f.url} — ${f.reason}` }))) : null,
    el('p', { class: 'hint top-gap-s', text: `Model: ${P.model.pages} pages, median ${P.model.medianWords} words, ${P.model.terms.length} terms. Built ${String(P.builtAt || '').slice(0, 16).replace('T', ' ')}.` }));
}

$('c-tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  cs.tab = b.dataset.tab;
  for (const x of $('c-tabs').querySelectorAll('button')) x.classList.toggle('active', x === b);
  for (const p of document.querySelectorAll('#c-workspace .tabpanel')) p.hidden = p.id !== 'c-tab-' + cs.tab;
  if (cs.tab === 'fanout' && !cs.fanout) put($('c-tab-fanout'), el('p', { class: 'hint', text: 'AI search splits a question into sub-queries and looks for a passage that answers each. Check which ones your draft answers.' }), fanoutButtons());
});

$('c-import').addEventListener('click', () => { $('c-import-row').hidden = !$('c-import-row').hidden; if (!$('c-import-row').hidden) $('c-import-url').focus(); });
$('c-import-go').addEventListener('click', async () => {
  const b = $('c-import-go'); b.disabled = true;
  try {
    const r = await call(api.content.import, { url: $('c-import-url').value.trim() });
    $('c-title').value = r.title; $('c-desc').value = r.description; $('c-url').value = r.url; $('c-text').value = r.text;
    $('c-import-row').hidden = true; toast(`Imported ${r.words} words`); scoreNow();
  } catch (e) { showError('c-side-error', e); } finally { b.disabled = false; }
});
$('c-export').addEventListener('click', async () => { try { const r = await call(api.content.exportHtml, { draft: contentDraft() }); if (r) toast('Saved ' + r.name); } catch (e) { showError('c-side-error', e); } });
$('c-copy').addEventListener('click', () => copy($('c-text').value, 'Draft copied'));
$('c-save').addEventListener('click', async () => {
  try { const r = await call(api.content.save, { draft: contentDraft() }); cs.project.id = r.id; toast('Project saved'); fillSaved(await call(api.content.list)); } catch (e) { showError('c-side-error', e); }
});
$('c-load').addEventListener('click', async () => {
  const id = $('c-saved').value; if (!id) return;
  try { const P = await call(api.content.load, id); $('c-title').value = ''; $('c-desc').value = ''; $('c-url').value = ''; $('c-text').value = ''; openProject(P); toast('Opened ' + P.keyword); } catch (e) { showError('c-error', e); }
});

// Content editor -> GEO Lab: the draft becomes version B against the live page (or the only version if there is no URL).
$('c-to-lab').addEventListener('click', () => {
  if (!cs.project) return;
  const url = $('c-url').value.trim();
  window.openInGeoLab({ query: cs.project.keyword, url, useDraft: true });
});

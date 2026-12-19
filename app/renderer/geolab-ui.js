// GEO Lab screen: simulated answer engine runs with counterbalanced source order and a paired A/B comparison.
// Uses helpers from app.js ($, el, call, toast, showError) and toolbox.js (table, put); reads the Content Editor draft.
// Element ids use the "gl-" prefix (the GEO check screen already uses "g-").
'use strict';

const gl = { meta: null, job: null, estTimer: null, last: null };
const pc = (x) => `${Math.round(x * 100)}%`;
const pc1 = (x) => `${(x * 100).toFixed(1)}`;

async function loadGeoLab() {
  try {
    gl.meta = await call(api.geolab.meta);
    $('gl-key-note').hidden = gl.meta.anthropic;
    const P = gl.meta.project;
    $('gl-useproject').disabled = !P; $('gl-useproject').checked = !!P && $('gl-useproject').checked;
    $('gl-project-note').textContent = P ? `(${P.pages} pages for «${P.keyword}»)` : '(build guidelines in the Content Editor first)';
    if (P && !$('gl-query').value) $('gl-query').value = P.keyword;
    const d = window.getContentDraft ? window.getContentDraft() : null;
    const hasDraft = !!(d && d.text.trim());
    $('gl-edited').disabled = !hasDraft; if (!hasDraft) $('gl-edited').checked = false;
    syncGeoForm(); estimateGeo();
  } catch (e) { showError('gl-error', e); }
}
loaders.geolab = loadGeoLab;

function syncGeoForm() {
  $('gl-url-wrap').hidden = $('gl-mode').value !== 'url';
  $('gl-comps-wrap').hidden = $('gl-useproject').checked;
  if ($('gl-mode').value === 'draft') $('gl-edited').checked = false;
}
for (const id of ['gl-mode', 'gl-useproject', 'gl-edited', 'gl-trials', 'gl-comps', 'gl-query']) {
  for (const ev of ['input', 'change']) $(id).addEventListener(ev, () => { syncGeoForm(); clearTimeout(gl.estTimer); gl.estTimer = setTimeout(estimateGeo, 300); });
}

async function estimateGeo() {
  const comps = $('gl-useproject').checked && gl.meta && gl.meta.project ? gl.meta.project.pages : $('gl-comps').value.split(/\s+/).filter(Boolean).length || 5;
  try {
    const e = await call(api.geolab.estimate, { competitors: comps, variants: $('gl-edited').checked ? 2 : 1, trials: Number($('gl-trials').value) || 8, query: $('gl-query').value });
    $('gl-estimate').textContent = `${e.calls} calls to ${e.model}, about ${Math.round(e.inputTokens / 1000)}k input and ${Math.round(e.outputTokens / 1000)}k output tokens, roughly $${e.usd}. 8 runs is the minimum the research recommends; 12-16 gives tighter intervals.`;
  } catch { $('gl-estimate').textContent = ''; }
}

$('gl-form').addEventListener('submit', async (e) => {
  e.preventDefault(); showError('gl-error', null);
  const draft = window.getContentDraft ? window.getContentDraft() : null;
  const mode = $('gl-mode').value;
  try {
    const r = await call(api.geolab.start, {
      query: $('gl-query').value, mode, url: $('gl-url').value.trim(), draft: mode === 'draft' ? draft : null,
      edited: $('gl-edited').checked ? draft : null, useProject: $('gl-useproject').checked, competitors: $('gl-comps').value, trials: Number($('gl-trials').value) || 8,
    });
    gl.job = r.jobId; $('gl-log').textContent = ''; $('gl-bar').style.width = '0%'; $('gl-progress').hidden = false;
    $('gl-run').disabled = true; $('gl-cancel').hidden = false; $('gl-result').hidden = true;
  } catch (err) { showError('gl-error', err); }
});
$('gl-cancel').addEventListener('click', () => { if (gl.job) api.geolab.cancel(gl.job); });
api.on.progress((p) => {
  if (p.jobId !== gl.job) return;
  if (p.line) { const L = $('gl-log'); L.textContent += p.line + '\n'; L.scrollTop = L.scrollHeight; }
  if (p.pct != null) $('gl-bar').style.width = p.pct + '%';
});
api.on.done((d) => {
  if (d.jobId !== gl.job) return;
  gl.job = null; $('gl-run').disabled = false; $('gl-cancel').hidden = true;
  if (d.error) { if (!d.cancelled) showError('gl-error', new Error(d.error)); return; }
  gl.last = d.result; renderLab(d.result);
});

function renderLab(R) {
  const V = R.variants; const last = V[V.length - 1];
  const kpi = (k, v, sub) => el('div', { class: 'kpi' }, el('div', { class: 'k', text: k }), el('div', { class: 'big-num', text: v }), sub ? el('div', { class: 'ci', text: sub }) : null);
  const diff = R.diff ? el('div', { class: 'note ' + (R.diff.verdict === 'B is better' ? 'ok' : R.diff.verdict === 'A is better' ? 'error' : 'warn') },
    el('b', { text: `${R.diff.verdict}. ` }),
    `Edited draft vs current: ${R.diff.mean >= 0 ? '+' : ''}${pc1(R.diff.mean)} points of answer share (95% interval ${pc1(R.diff.lo)} to ${pc1(R.diff.hi)}), better in ${R.diff.wins} of ${R.diff.wins + R.diff.losses + R.diff.ties} paired runs, sign test p = ${R.diff.p.toFixed(3)}.`) : null;
  put($('gl-result'),
    el('h2', {}, 'Result: ', el('bdi', { text: R.query })),
    el('p', { class: 'hint', text: V.length > 1 ? `Figures for ${last.label} (version B). The current page is in the Versions table.` : `Figures for ${last.label}.` }),
    el('div', { class: 'kpis' },
      kpi('Cited in', pc(last.cited.rate), `95% CI ${pc(last.cited.lo)}–${pc(last.cited.hi)} of ${last.runs} answers`),
      kpi('Share of the answer', pc(last.pawc.mean), `position-adjusted · 95% CI ${pc(last.pawc.lo)}–${pc(last.pawc.hi)}`),
      kpi('Fair share', pc(last.fairShare), `${R.sources} sources cited equally`),
      kpi('Cited first', pc(last.first.rate), `${last.noCitations} answer(s) without citations`)),
    diff,
    el('h3', { class: 'top-gap', text: 'Versions' }),
    table(['Version', 'Runs', 'Cited (95% CI)', 'Answer share (95% CI)', 'Cited first', 'Words sent'], V.map((v) => [v.label, String(v.runs), `${pc(v.cited.rate)} (${pc(v.cited.lo)}–${pc(v.cited.hi)})`, `${pc(v.pawc.mean)} (${pc(v.pawc.lo)}–${pc(v.pawc.hi)})`, pc(v.first.rate), String(v.yourWords)]), [1]),
    el('h3', { class: 'top-gap', text: 'By position of your page' }),
    table(['Version', ...last.byPosition.map((p) => `#${p.position}`)], V.map((v) => [v.label, ...v.byPosition.map((p) => `${pc(p.pawc)} (${p.runs})`)])),
    el('p', { class: 'hint', text: 'Position in the source list changes citations a lot (SIGIR 2026). Your page visits every position in turn, so the averages above are fair across positions.' }),
    el('h3', { class: 'top-gap', text: "Competitors' answer share" }),
    table(['Page', 'Average share'], R.competitors.map((c) => [el('span', { dir: 'ltr', text: c.url }), pc(c.pawc)]), [1]),
    ...Object.entries(R.examples || {}).map(([id, ex]) => el('details', { class: 'top-gap' }, el('summary', { text: `Example answer (${id === 'A' ? V[0].label : (V[1] || V[0]).label}, your page at #${ex.position})` }), el('div', { class: 'ans', dir: 'auto', text: ex.answer }), el('ol', {}, ...ex.sources.map((s) => el('li', { dir: 'auto', text: `${s.title || ''} — ${s.url}` }))))),
    el('p', { class: 'hint top-gap', text: `${R.estimand} One model (${R.model}) is not Google or ChatGPT: use it to compare versions of your page, not to predict rankings.${R.usage ? ` Cost of this run: ${R.usage.calls} calls, about $${R.usage.usd}.` : ''}` }),
    R.files ? el('div', { class: 'btns' }, el('button', { type: 'button', class: 'btn', text: 'Open report', onclick: () => api.reports.view(R.files.html) }), el('button', { type: 'button', class: 'btn', text: 'Show in folder', onclick: () => api.reports.showInFolder(R.files.html) })) : null);
  $('gl-result').hidden = false;
}

// Other screens open the GEO Lab ready to run: a query, a live page, and the Content editor draft as version B when asked.
window.openInGeoLab = async ({ query = '', url = '', useDraft = false } = {}) => {
  go('geolab');
  await loadGeoLab();
  if (query) $('gl-query').value = query;
  if (url) { $('gl-mode').value = 'url'; $('gl-url').value = url; } else if (useDraft) $('gl-mode').value = 'draft';
  if (useDraft && url && !$('gl-edited').disabled) $('gl-edited').checked = true;
  if (!$('gl-useproject').disabled) $('gl-useproject').checked = true;
  syncGeoForm(); estimateGeo();
};

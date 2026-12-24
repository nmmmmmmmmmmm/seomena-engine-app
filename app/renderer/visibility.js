// AI visibility screen. Uses helpers from app.js ($, el, call, toast, showError) and toolbox.js (table, put).
'use strict';

const vis = { meta: null, job: null, last: null };
const pctText = (n) => n + '%';
const linesOf = (id) => $(id).value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);

function visForm() {
  const competitors = linesOf('v-comps').map((l) => { const [name, ...aliases] = l.split('|').map((x) => x.trim()).filter(Boolean); return { name: name || '', aliases }; });
  return {
    brand: { name: $('v-brand').value, domain: $('v-domain').value, aliases: linesOf('v-aliases') },
    competitors, prompts: linesOf('v-questions'),
    engines: [...document.querySelectorAll('#v-engines input:checked')].map((c) => c.value),
    runs: Number($('v-runs').value || 3),
    models: Object.fromEntries(vis.meta.engines.map((e) => [e.id, $('vm-' + e.id).value])),
  };
}
function fillVisForm(c) {
  $('v-brand').value = c.brand.name; $('v-domain').value = c.brand.domain || ''; $('v-aliases').value = (c.brand.aliases || []).join('\n');
  $('v-comps').value = (c.competitors || []).map((x) => [x.name, ...(x.aliases || [])].join(' | ')).join('\n');
  $('v-questions').value = (c.prompts || []).join('\n');
  for (const box of document.querySelectorAll('#v-engines input')) box.checked = !box.disabled && (c.engines || []).includes(box.value);
  $('v-runs').value = c.runs || vis.meta.runs;
  for (const e of vis.meta.engines) $('vm-' + e.id).value = (c.models || {})[e.id] || e.model;
  updateEstimate();
}
function updateEstimate() {
  const q = linesOf('v-questions').length; const e = document.querySelectorAll('#v-engines input:checked').length; const r = Number($('v-runs').value) || 0;
  const n = q * e * r;
  $('v-estimate').textContent = n
    ? `${n} ${n === 1 ? 'call' : 'calls'}: ${q} ${q === 1 ? 'question' : 'questions'} × ${e} ${e === 1 ? 'engine' : 'engines'} × ${r} ${r === 1 ? 'run' : 'runs'}. Each call is one AI answer with web search, billed by that provider. Start small, then add runs.`
    : 'Add questions and choose at least one engine.';
}
function renderSaved(list, select) {
  $('v-saved').replaceChildren(...(list.length ? list.map((c) => el('option', { value: c.id, text: c.name })) : [el('option', { value: '', text: 'No saved clients yet' })]));
  if (select) $('v-saved').value = select;
  $('v-load').disabled = $('v-delete').disabled = !list.length;
}

async function loadVisibility() {
  try {
    const first = !vis.meta;
    const before = new Map(first ? [] : vis.meta.engines.map((e) => [e.id, e.hasKey]));
    vis.meta = await call(api.visibility.meta);
    // An engine is ticked on first load and when its key was just added; otherwise the user's choice stays.
    const tick = (e) => e.hasKey && (first || !before.get(e.id) || !!$('v-engines').querySelector(`input[value="${e.id}"]:checked`));
    $('v-engines').replaceChildren(...vis.meta.engines.map((e) => el('label', { class: 'engine' + (e.hasKey ? '' : ' off') },
      el('input', { type: 'checkbox', value: e.id, disabled: !e.hasKey, checked: tick(e) ? true : null }),
      el('span', {}, el('span', { class: 'name', text: e.label }), el('span', { class: 'hint', text: e.hasKey ? 'Uses the ' + e.keyLabel + ' key' : 'Add the ' + e.keyLabel + ' key in Settings' })))));
    if (first) {
      $('v-models').replaceChildren(...vis.meta.engines.map((e) => el('div', { class: 'field' }, el('label', { for: 'vm-' + e.id, text: e.short }), el('input', { type: 'text', id: 'vm-' + e.id, value: e.model, spellcheck: 'false' }))));
      $('v-runs').value = vis.meta.runs;
    }
    renderSaved(vis.meta.configs, $('v-saved').value);
    updateEstimate();
  } catch (e) { toast(e.message); }
}
loaders.visibility = loadVisibility;
for (const id of ['v-questions', 'v-runs']) $(id).addEventListener('input', updateEstimate);
$('v-engines').addEventListener('change', updateEstimate);

$('v-save').addEventListener('click', async () => {
  showError('v-error', null);
  try { const r = await call(api.visibility.saveConfig, visForm()); renderSaved(r.configs, r.id); toast('Client saved'); } catch (e) { showError('v-error', e); }
});
$('v-load').addEventListener('click', async () => {
  if (!$('v-saved').value) return;
  showError('v-error', null);
  try { fillVisForm(await call(api.visibility.loadConfig, $('v-saved').value)); toast('Client loaded'); } catch (e) { showError('v-error', e); }
});
$('v-delete').addEventListener('click', async () => {
  if (!$('v-saved').value) return;
  try { const list = await call(api.visibility.deleteConfig, $('v-saved').value); if (list) { renderSaved(list); toast('Moved to the Recycle Bin'); } } catch (e) { showError('v-error', e); }
});

function visRunning(on) {
  $('v-run').disabled = on; $('v-save').disabled = on; $('v-cancel').hidden = !on; $('v-cancel').disabled = false;
  for (const x of document.querySelectorAll('#vis-form input, #vis-form textarea')) x.disabled = on || (x.closest('#v-engines') && x.closest('.engine.off'));
}
function visLog(line) { const l = $('v-log'); l.textContent += line + '\n'; l.scrollTop = l.scrollHeight; }
function visPct(p) { const v = Math.round(Math.max(0, Math.min(1, p)) * 100); $('v-bar').style.width = v + '%'; $('v-pct').textContent = v + '%'; }

$('vis-form').addEventListener('submit', async (e) => {
  e.preventDefault(); showError('v-error', null);
  try {
    const r = await call(api.visibility.start, visForm());
    vis.job = r.jobId; $('v-log').textContent = ''; visPct(0);
    $('v-status').textContent = 'Running'; $('v-progress-card').hidden = false; $('v-result').hidden = true;
    visRunning(true);
    $('v-progress-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) { showError('v-error', err); }
});
$('v-cancel').addEventListener('click', async () => { if (vis.job) { $('v-cancel').disabled = true; $('v-status').textContent = 'Cancelling'; await api.visibility.cancel(vis.job); } });
api.on.progress((p) => { if (p.jobId !== vis.job) return; visLog(p.line); if (p.pct != null) visPct(p.pct); });
api.on.done((d) => {
  if (d.jobId !== vis.job) return;
  vis.job = null; visRunning(false);
  if (d.error) { $('v-status').textContent = d.cancelled ? 'Cancelled' : 'Failed'; visLog(d.error); if (!d.cancelled) showError('v-error', new Error(d.error)); return; }
  visPct(1); $('v-status').textContent = 'Finished';
  vis.last = d.result; renderVisResult(d.result);
});

function renderVisResult(r) {
  const c = r.card; const o = c.overall;
  $('v-r-brand').textContent = c.brand;
  $('v-r-meta').textContent = `${o.answers} ${o.answers === 1 ? 'answer' : 'answers'}, ${c.runs} ${c.runs === 1 ? 'run' : 'runs'} per question, ${new Date(c.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}.`;
  const tile = (label, value, sub, cls = '') => el('div', { class: 'tile ' + cls }, el('div', { class: 'k', text: label }), el('div', { class: 'v', text: value }), sub ? el('div', { class: 'sub', text: sub }) : null);
  put($('v-tiles'),
    tile('Named in', pctText(o.mentionRate), `${o.mentioned} of ${o.answers} answers. 95%: ${o.ci95[0]} to ${o.ci95[1]}%`, 'main ' + scoreClass(o.mentionRate >= 50 ? 85 : o.mentionRate >= 20 ? 60 : 0)),
    tile('Share of AI voice', pctText(o.shareOfVoice), 'Of all brand and competitor mentions'),
    tile('Average rank', o.avgRank == null ? 'n/a' : String(o.avgRank), 'When named; 1 is named first'),
    tile('Site cited', c.domain ? pctText(o.citedRate) : 'n/a', c.domain ? 'Answers that link ' + c.domain : 'No domain given'));
  const notes = [];
  if (c.skipped.length) notes.push('Skipped (no key): ' + c.skipped.join(', ') + '.');
  if (c.errors) notes.push(`${c.errors} ${c.errors === 1 ? 'call' : 'calls'} failed: ` + c.errorSamples.join('; ') + (c.errors > c.errorSamples.length ? '; ...' : '') + '. Details in the JSON file.');
  $('v-r-note').hidden = !notes.length; $('v-r-note').textContent = notes.join(' ');
  const ci = (x) => `${x.ci95[0]} to ${x.ci95[1]}%`;
  put($('v-r-engines'), table(['Engine', 'Model', 'Answers', 'Named', '95% interval', 'Share of voice', 'Avg rank', 'Site cited'],
    c.byEngine.map((x) => [x.engine, x.model || 'not saved', x.answers, pctText(x.mentionRate), ci(x), pctText(x.shareOfVoice), x.avgRank ?? 'n/a', c.domain ? pctText(x.citedRate) : 'n/a']), [2, 3, 5, 6, 7]));
  put($('v-r-prompts'), table(['Question', 'Answers', 'Named', '95% interval', 'Avg rank', 'Site cited'],
    c.byPrompt.map((x) => [x.prompt, x.answers, pctText(x.mentionRate), ci(x), x.avgRank ?? 'n/a', c.domain ? pctText(x.citedRate) : 'n/a']), [1, 2, 4, 5]));
  put($('v-r-cited'), table(['Site', 'Answers'], c.topCited.map((x) => [x.host, x.answers]), [1]));
  put($('v-r-gaps'), table(['Site', 'Answers'], c.gapSources.map((x) => [x.host, x.answers]), [1]));
  $('v-result').hidden = false;
  $('v-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('v-open').addEventListener('click', () => vis.last && call(api.reports.view, vis.last.files.html).catch((e) => toast(e.message)));
$('v-folder').addEventListener('click', () => vis.last && call(api.reports.showInFolder, vis.last.files.html).catch((e) => toast(e.message)));

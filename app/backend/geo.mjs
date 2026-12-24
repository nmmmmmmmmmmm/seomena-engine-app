// GEO check: one page's AI-citation readiness. Calls the engine's tools.geoCheck the same way engine/cli.mjs does.
import { DOMParser } from 'linkedom';
import { wholePage } from '../../engine/src/decode.js';
import { readFileSync, statSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { geoCheck } from '../../engine/src/tools.js';
import { InputError } from './validate.mjs';

const parse = (h) => new DOMParser().parseFromString(wholePage(h), 'text/html');
export const MAX_HTML_BYTES = 5 * 1024 * 1024;

// AutoGEO rules (Wu et al. 2025), in the engine's order.
export const RULE_LABELS = {
  conclusionFirst: 'Conclusion first', sourceCitation: 'Cites sources', specificEvidence: 'Specific evidence',
  logicalStructure: 'Logical structure', singleIdea: 'One idea per paragraph', inDepth: 'Explains how and why',
  actionable: 'Actionable steps', neutralTone: 'Neutral tone', balancedView: 'Balanced view', upToDate: 'Up to date',
  topicFocus: 'Topic focus', clearLanguage: 'Clear language', concise: 'Concise', accessible: 'Accessible',
};

export async function geoCheckUrl(url) {
  const r = await geoCheck(url, { parse });
  if (r.error) throw new InputError('Could not read that page: ' + r.error);
  return geoView(r);
}

export async function geoCheckHtml(html, name = 'page.html') {
  const r = await geoCheck('https://local.file/' + encodeURIComponent(name), { parse, html: String(html) });
  if (r.error) throw new InputError('Could not read that file: ' + r.error);
  return geoView(r, { file: name });
}

// Only .html / .htm files up to 5 MB, chosen in the main process's open dialog.
export function readHtmlFile(path) {
  const ext = extname(String(path)).toLowerCase();
  if (ext !== '.html' && ext !== '.htm') throw new InputError('Choose an .html or .htm file.');
  const st = statSync(path);
  if (!st.isFile()) throw new InputError('That is not a file.');
  if (st.size > MAX_HTML_BYTES) throw new InputError('The file is larger than 5 MB.');
  return { name: basename(path), html: readFileSync(path, 'utf8') };
}

const SEV_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };
// Invisible characters (zero-width, bidi controls, Unicode tags; the engine shows tags as ¤) are the point of some risks; show them as a marker instead of boxes.
export const showHidden = (s) => String(s || '').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]+|(?:[\u{E0000}-\u{E007F}]|\u00A4)+/gu, ' [hidden characters] ').replace(/\s+/g, ' ').trim();

// What the screen needs: labelled, serialisable, no raw engine internals.
export function geoView(r, { file = null } = {}) {
  const [hits] = String(r.pillarsHit || '0/16').split('/').map(Number);
  const m = r.metrics || {};
  const metrics = [
    ['Words', m.words],
    ['Quotations', m.quotes],
    ['Statistics', m.stats],
    ['Cited sources', m.cites],
    ['Average sentence', m.avgSent != null ? m.avgSent + ' words' : null],
    ['Long paragraphs', m.longParas],
    ['Question headings', m.qHeads],
    ['Answer first', m.answerFirst == null ? null : m.answerFirst ? 'Yes' : 'No'],
    ['Author shown', m.author == null ? null : m.author ? 'Yes' : 'No'],
    ['Date', m.machineDate || (m.visibleDate ? 'Visible' : null)],
    ['Keyword stuffing', m.stuffing ? `Yes («${m.topTerm}» ${m.topDensity}%)` : 'No'],
  ].filter(([, v]) => v != null && v !== '').map(([label, value]) => ({ label, value: String(value) }));
  return {
    url: file ? null : r.url, file, status: r.status,
    score: r.score, hits, pass: !!r.pass, verdict: r.verdict,
    pillars: (r.pillars || []).map((p) => ({ name: p.pillar.replace(/ \*$/, ''), derived: / \*$/.test(p.pillar), band: p.band, score: p.score })),
    rules: Object.entries(r.autoGeoRules || {}).map(([id, v]) => ({ id, label: RULE_LABELS[id] || id, value: v })),
    metrics,
    risks: (r.risks || []).map((x) => ({ sev: x.sev, risk: x.risk, sample: showHidden(x.sample).slice(0, 240) }))
      .sort((a, b) => (SEV_ORDER[a.sev] ?? 9) - (SEV_ORDER[b.sev] ?? 9)),
    fixes: (r.fixes || []).map((f) => ({ pillar: f.pillar, fix: f.fix })),
    raw: r,
  };
}

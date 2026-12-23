// Are the audit's findings true? A fixed random sample of findings is checked by hand; this file draws the sample and
// counts the verdicts. One finding = one rule on one website. For a rule about pages, one of the pages the engine names is drawn.
import { seeded, shuffle } from '../lib/sites.mjs';
import { SEED, wilson } from '../lib/stats.mjs';

/** Every finding of every audited site. results: [{ host, result, notMeasured }] with the engine's own result file. Findings the
 *  collector itself made impossible to judge (an address robots.txt closed to us) are left out. */
export function allFindings(results) {
  return results.flatMap(({ host, result, notMeasured = [] }) => result.issues.filter((i) => !notMeasured.includes(i.id)).map((i) => ({ host, rule: i.id, cat: i.cat, sev: i.sev, scope: i.scope, pages: i.scope === 'page' ? i.count : null, share: i.share, says: i.en, fix: i.fixEn, vars: i.vars || {}, examples: i.examples || [] })))
    .sort((a, b) => a.rule.localeCompare(b.rule) || a.host.localeCompare(b.host));
}

/** Draw `total` findings: first up to `perRule` of every rule that fired, the rest at random. The same seed gives the same sample. */
export function drawFindings(findings, { total = 150, perRule = 2, seed = SEED } = {}) {
  const rnd = seeded(seed); const by = new Map();
  for (const f of findings) { if (!by.has(f.rule)) by.set(f.rule, []); by.get(f.rule).push(f); }
  const first = []; const rest = [];
  for (const rule of [...by.keys()].sort()) { const list = shuffle(by.get(rule), rnd); first.push(...list.slice(0, perRule)); rest.push(...list.slice(perRule)); }
  const drawn = [...first, ...shuffle(rest, rnd).slice(0, Math.max(0, total - first.length))].slice(0, Math.max(total, first.length));
  return drawn.sort((a, b) => a.host.localeCompare(b.host) || a.rule.localeCompare(b.rule))
    .map((f, i) => ({ id: i + 1, ...f, page: f.scope === 'page' && f.examples.length ? f.examples[Math.floor(rnd() * f.examples.length)] : null }));
}

/**
 * Count the verdicts. checked: the sample with `verdict` = 'true' (the problem is there), 'false' (false alarm) or 'unclear'.
 * The rate is false alarms among the clear verdicts. `weighted` corrects for the drawing: rare rules are drawn more often than they fire.
 */
export function falseAlarms(checked, findings = null) {
  const bad = checked.filter((f) => !['true', 'false', 'unclear'].includes(f.verdict)); if (bad.length) throw new Error(`${bad.length} findings have no verdict (first: number ${bad[0].id})`);
  const count = (list) => { const clear = list.filter((f) => f.verdict !== 'unclear'); return { checked: list.length, unclear: list.length - clear.length, ...wilson(clear.filter((f) => f.verdict === 'false').length, clear.length) }; };
  const rules = [...new Set(checked.map((f) => f.rule))].sort().map((rule) => ({ rule, cat: checked.find((f) => f.rule === rule).cat, fired: findings ? findings.filter((f) => f.rule === rule).length : null, ...count(checked.filter((f) => f.rule === rule)) }));
  let weighted = null;
  if (findings) { const usable = rules.filter((r) => r.rate != null); const all = usable.reduce((s, r) => s + r.fired, 0); weighted = all ? usable.reduce((s, r) => s + r.fired * r.rate, 0) / all : null; }
  return { all: { ...count(checked), weighted }, rules: rules.sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1) || b.n - a.n || a.rule.localeCompare(b.rule)) };
}

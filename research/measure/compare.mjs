// The engine before and after a change, on exactly the same saved websites. `before` holds the results of the audits as they ran on the
// real websites, `after` the same recordings played to the engine as it is now (measure.mjs replay). Nothing here says which of the two
// is right: that is what the hand-checked findings are for (findings.mjs).
const SEV = ['critical', 'high', 'medium', 'low', 'info']; const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const findingsOf = (r) => r.result.issues.filter((i) => !(r.notMeasured || []).includes(i.id));
const short = (r) => ({ score: r.result.scores.overall, grade: r.result.grade, critical: !!r.result.critical, scores: r.result.scores, sev: Object.fromEntries(SEV.map((s) => [s, findingsOf(r).filter((i) => i.sev === s).length])) });

export function compare(before, after) {
  const B = new Map(before.map((r) => [r.host, r])); const both = after.filter((r) => B.has(r.host)); const ids = new Set(); const at = (list) => { const m = new Map(); for (const r of list) for (const i of findingsOf(r)) { ids.add(i.id); if (!m.has(i.id)) m.set(i.id, new Map()); m.get(i.id).set(r.host, i.sev); } return m; };
  const b = at(both.map((r) => B.get(r.host))); const a = at(both); const levels = (m) => [...new Set((m ? [...m.values()] : []))].sort((x, y) => SEV.indexOf(x) - SEV.indexOf(y));
  const rules = [...ids].sort().map((id) => { const x = b.get(id) || new Map(); const y = a.get(id) || new Map(); return { rule: id, before: x.size, after: y.size, gone: [...x.keys()].filter((h) => !y.has(h)), added: [...y.keys()].filter((h) => !x.has(h)), levelsBefore: levels(x), levelsAfter: levels(y) }; });
  const sites = both.map((r) => ({ host: r.host, before: short(B.get(r.host)), after: short(r), missing: r.missing || 0 }));
  const sum = (side) => { const scores = sites.map((s) => s[side].score).filter((x) => x != null); return { median: median(scores), low: scores.length ? Math.min(...scores) : null, high: scores.length ? Math.max(...scores) : null, unread: sites.length - scores.length, sev: Object.fromEntries(SEV.map((k) => [k, sites.reduce((n, s) => n + s[side].sev[k], 0)])) }; };
  return { sites, rules, before: sum('before'), after: sum('after') };
}

const mark = (x) => (x.score == null ? 'no score' : `${x.score} ${x.grade}`); const f1 = (x) => (x == null ? 'not measured' : Number.isInteger(x) ? String(x) : x.toFixed(1));
/** names = false leaves the websites out, for a table that may be shown to others. */
export function compareReport(C, { label, enginesBefore, engineAfter, date, names = true }) {
  const row = (t, x, y) => `| ${t} | ${x} | ${y} |`;
  return [`# The same websites, engine ${enginesBefore} and engine ${engineAfter}: ${label}`, '', `${C.sites.length} websites, recorded on ${date}. The second engine read the saved answers of the first run, so the pages are the same.`, '',
    '| | Before | After |', '| --- | --- | --- |', row('Middle score', f1(C.before.median), f1(C.after.median)), row('Lowest and highest score', `${f1(C.before.low)} to ${f1(C.before.high)}`, `${f1(C.after.low)} to ${f1(C.after.high)}`), row('Websites without a score, because most of their pages could not be read', C.before.unread, C.after.unread), ...SEV.map((s) => row(`Findings, ${s}`, C.before.sev[s], C.after.sev[s])), '',
    '## Rules', '', 'Number of websites where a rule fired.', '', '| Rule | Before | After | Level before | Level after |', '| --- | --- | --- | --- | --- |', ...C.rules.map((r) => `| \`${r.rule}\` | ${r.before} | ${r.after} | ${r.levelsBefore.join(', ') || '-'} | ${r.levelsAfter.join(', ') || '-'} |`), '',
    ...(names ? ['## Websites', '', '| Website | Before | After | Addresses not in the recording |', '| --- | --- | --- | --- |', ...C.sites.map((s) => `| ${s.host} | ${mark(s.before)} | ${mark(s.after)}${s.after.critical ? ' (critical)' : ''} | ${s.missing} |`), ''] : [])].join('\n');
}

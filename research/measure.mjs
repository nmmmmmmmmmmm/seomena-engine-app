// Measures the engine against the saved real data. No network, no keys: it only reads research/data (or --data=...).
//   node research/measure.mjs scores --label=baseline     scores against positions, audits, keywords, location check
//   node research/measure.mjs weights --label=baseline    looks for better weights of the Content Score on 28 searches, judges them on 12
//   node research/measure.mjs draw                         draws the 150 findings to check by hand (research/checks/findings.json)
//   node research/measure.mjs false-alarms --label=baseline   counts the verdicts written into that file
//   node research/measure.mjs replay --data=<folder> --to=<new folder>   plays the saved websites to the engine as it is now
//   node research/measure.mjs compare --data=<folder> --with=<new folder>   both engines side by side, on the same websites
// draw takes --reuse=<findings.json>: a verdict given before is kept when website, rule, text and the named pages are the same. Several files: with commas.
// draw takes --seed=<number>: another random sample of the same findings, so that a repaired engine is not judged on the statements it was repaired with.
// Results go to research/results/<label>.<part>.json and a readable .md next to it.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore, fileName } from './lib/store.mjs';
import { topOf } from './lib/serps.mjs';
import { siteOf, siteOfUrl } from './lib/host.mjs';
import { round } from './lib/stats.mjs';
import { VERSION as ENGINE } from '../engine/src/engine.js';
import { allFindings, drawFindings, falseAlarms } from './measure/findings.mjs';
import { positions, SCORES } from './measure/positions.mjs';
import { keywords } from './measure/keywords.mjs';
import { audits, PARTS } from './measure/audits.mjs';
import { compare, compareReport } from './measure/compare.mjs';
import { calibrate, calibrationReport } from './measure/calibrate.mjs';
import { replayAudit } from './lib/replay.mjs';
import { notMeasured, recordingOf } from './lib/audits.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));

/** Everything the collector saved, plus the corrections made by hand (research/checks/sites.json). A list of our own has no table: every website on it is a clinic. */
export function loadData(dir, checks) {
  const store = createStore(dir); const all = store.has('serps.json') ? store.readJson('serps.json') : []; const sites = store.has('sites.json') ? store.readJson('sites.json') : { table: [], audit: [], holdout: [] };
  const byHand = existsSync(join(checks, 'sites.json')) ? readJson(join(checks, 'sites.json')) : { kinds: {}, keep: null };
  const kinds = new Map((sites.table || []).map((w) => [w.site, w.kind])); for (const [h, k] of Object.entries(byHand.kinds || {})) kinds.set(siteOf(h), k);
  const index = store.has('audits/index.json') ? store.readJson('audits/index.json') : [];
  const kept = byHand.keep ? index.filter((r) => byHand.keep.includes(r.host)) : index.filter((r) => (sites.table ? kinds.get(siteOf(r.host)) === 'clinic' : true));
  const opr = {}; if (store.has('strength.json')) for (const r of store.readJson('strength.json').rows) if (r.found && r.pageRank != null) opr[r.domain] = r.pageRank;
  return { serps: all.filter((s) => !s.repeat), repeats: all.filter((s) => s.repeat), pages: new Map((store.has('pages.jsonl.gz') ? store.readJsonl('pages.jsonl.gz') : []).map((p) => [p.url, p])), sites, kinds, opr, rows: kept,
    results: kept.filter((r) => r.ok).map((r) => ({ host: r.host, notMeasured: r.notMeasured || [], result: store.readGz(`audits/${fileName(r.host)}.result.json.gz`) })) };
}

/** How much the top 10 changes when the location is set to Amman: shared websites, and how far they move. */
export function locationCheck(serps, repeats) {
  return repeats.map((b) => {
    const a = serps.find((s) => s.n === b.n); const A = topOf(a); const B = topOf(b); const place = new Map(B.map((o) => [siteOfUrl(o.url), o.rank]).reverse());
    const hosts = [...new Set(A.map((o) => siteOfUrl(o.url)))]; const both = hosts.filter((h) => place.has(h)); const all = new Set([...hosts, ...B.map((o) => siteOfUrl(o.url))]);
    const moves = both.map((h) => Math.abs(A.find((o) => siteOfUrl(o.url) === h).rank - place.get(h)));
    return { n: a.n, q: a.q, location: b.params.location, shared: both.length, of: all.size, sameTop3: A.slice(0, 3).filter((o) => B.slice(0, 3).some((x) => siteOfUrl(x.url) === siteOfUrl(o.url))).length, meanMove: moves.length ? round(moves.reduce((s, x) => s + x, 0) / moves.length, 1) : null };
  });
}

const ci = (b, d = 2) => (b.value == null ? 'not measured' : `${round(b.value, d)}${b.low == null ? '' : ` (${round(b.low, d)} to ${round(b.high, d)})`}`);
const pct = (x) => (x == null ? 'not measured' : `${Math.round(x * 100)}%`);

export function scoresReport({ label, data, P, K, A, L }) {
  const dates = data.serps.map((s) => s.at.slice(0, 10)).sort();
  return [`# Scores against real data: ${label}`, '', `Engine ${ENGINE}. Google results from Serper, Jordan, ${dates[0]} to ${dates[dates.length - 1]}: ${P.searches.length} searches. Intervals are 95% (bootstrap, 10,000 draws, fixed seed).`,
    'rho is the rank correlation between a score and the place on Google: 1 = a higher score always stands higher, 0 = no relation. It does not show a cause, and this sample is too small to prove that a score predicts rankings.', '',
    '## Page scores against the place in the top 10', '', '| Score | Mean rho, all searches | The 28 for tuning | The 12 for testing |', '| --- | --- | --- | --- |',
    ...SCORES.map((k) => `| ${{ content: 'Content Score', seo: 'its SEO half', ai: 'its AI search half', geo16: 'GEO-16', words: 'Word count (for comparison)' }[k]} | ${ci(P.mean[k])}, ${P.mean[k].n} searches | ${ci(P.tune[k])} | ${ci(P.test[k])} |`), '',
    `Pages read: ${P.searches.reduce((s, x) => s + x.read, 0)} of ${P.searches.reduce((s, x) => s + x.results, 0)} results.`, '',
    '## Audit score against the best place of the website', '', `${A.sites} clinic websites (${A.high} with a best place of 1 to 3, ${A.low} of 7 to 10). Speed measured on ${A.speedMeasured}.`, '', '| Score | rho | High group | Low group | Difference |', '| --- | --- | --- | --- | --- |',
    ...PARTS.map((k) => `| ${k} | ${ci(A.rho[k])} | ${round(A.gap[k].high, 0) ?? '-'} | ${round(A.gap[k].low, 0) ?? '-'} | ${A.gap[k].gap == null ? '-' : `${round(A.gap[k].gap, 0)} (${round(A.gap[k].from, 0)} to ${round(A.gap[k].to, 0)})`} |`), '',
    '## Keyword verdicts against who really ranks', '', `Scenario: a new clinic website of that specialty, no page yet. **Measured** (with a Serper key, from the first page): ${Object.entries(K.verdicts.real).map(([k, v]) => `${k} ${v}`).join(', ')}; winnability ${K.realRange.join(' to ')}. **Estimate** (without a key, until 0.6.0 the only answer), with an open topic: ${Object.entries(K.verdicts.open).map(([k, v]) => `${k} ${v}`).join(', ')}. With three competitors on the topic: ${Object.entries(K.verdicts.crowded).map(([k, v]) => `${k} ${v}`).join(', ')}.`,
    `Values the winnability estimate takes over these searches: ${K.winValues.join(', ')} (of 0 to 5).`, `Agreement with the measured difficulty of the top 10: rho ${ci(K.agreement.difficulty)}, ${K.agreement.difficulty.n} searches. With the number of clinic websites in the top 10 (sorted by hand): estimate rho ${ci(K.agreement.clinicsInTop10)}, measured rho ${ci(K.agreement.clinicsReal)}. The measured one looks at the same page, so it has to agree; the point is that the estimate does not.`, '',
    '| # | Search | Estimate | Winnability | Measured | Winnability | Places open | Difficulty | Clinics | Big sites | Social |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...K.rows.map((r) => `| ${r.n} | ${r.q} | ${r.open.verdict} ${r.open.score} | ${r.open.win} | ${r.real.verdict} ${r.real.score} | ${r.real.win} | ${r.real.room ? `${r.real.room.open} of ${r.real.room.of}` : '-'} | ${r.top.kd == null ? 'not measured' : `${r.top.kd} ${r.top.kdLabel}`} | ${r.top.clinics} | ${r.top.big} | ${r.top.social} |`), '',
    '## The same search with the location set to Amman', '', ...(L.length ? ['| # | Search | Shared websites | Same in the top 3 | Mean move |', '| --- | --- | --- | --- | --- |', ...L.map((x) => `| ${x.n} | ${x.q} | ${x.shared} of ${x.of} | ${x.sameTop3} of 3 | ${x.meanMove ?? '-'} |`)] : ['Not measured.']), ''].join('\n');
}

export function falseAlarmReport({ label, F, date, engine = ENGINE }) {
  return [`# False alarms: ${label}`, '', `Engine ${engine}, checked ${date}. ${F.all.n} findings with a clear answer, ${F.all.unclear} unclear. A false alarm = the problem the engine reports is not there.`, '',
    `**False alarms: ${F.all.k} of ${F.all.n} = ${pct(F.all.rate)}** (95% interval ${pct(F.all.low)} to ${pct(F.all.high)}). Corrected for how often each rule fires: ${pct(F.all.weighted)}.`, '',
    '| Rule | Fired on | Checked | False alarms | 95% interval |', '| --- | --- | --- | --- | --- |', ...F.rules.map((r) => `| \`${r.rule}\` | ${r.fired} sites | ${r.n}${r.unclear ? ` (+${r.unclear} unclear)` : ''} | ${r.k} (${pct(r.rate)}) | ${pct(r.low)} to ${pct(r.high)} |`), ''].join('\n');
}

/** An address this engine wants to read and the old one only asked for with HEAD has no page in the recording. That is a gap of the recording, not "the website refused our checker". */
export const notRecorded = (result, missing) => { const gone = new Set(missing.map((m) => m.replace(/^\w+ /, ''))); const asked = result.issues.find((i) => i.id === 'pages_unchecked'); return asked && asked.examples.some((u) => gone.has(u)) ? ['pages_unchecked'] : []; };

/** Every saved website of one folder, played to this engine. The new folder has the same shape, so every measurement works on it. */
export async function replayAll({ from, to, areas = ['audits'], onLine = () => {} }) {
  const S = createStore(from); const T = createStore(to); let n = 0;
  if (S.has('sites.json')) T.json('sites.json', S.readJson('sites.json')); for (const f of ['serps.json', 'strength.json']) if (S.has(f)) T.json(f, S.readJson(f));
  for (const area of areas) {
    const rows = S.has(`${area}/index.json`) ? S.readJson(`${area}/index.json`) : []; const out = [];
    for (const row of rows) {
      if (!row.ok) { out.push(row); continue; } const file = (f) => `${area}/${fileName(row.host)}.${f}`; const { result, missing } = await replayAudit(recordingOf(S, file, row));
      const answers = S.readJsonl(file('answers.jsonl.gz')); const kept = (row.notMeasured || []).filter((id) => ['pages_error', 'broken_links'].includes(id)); // an address that failed then and worked a moment later
      T.gz(file('result.json.gz'), result); out.push({ ...row, engine: result.version, pages: result.crawl.fetched, scores: result.scores, grade: result.grade, issues: result.issues.length, notMeasured: [...new Set([...notMeasured(answers, result), ...kept, ...notRecorded(result, missing)])], missing: missing.length, missingFirst: missing.slice(0, 5) }); onLine(`${++n}: ${row.host}`);
    }
    T.json(`${area}/index.json`, out);
  }
  return n;
}

export async function main(argv = process.argv.slice(2)) {
  const opt = (n, d) => { const a = argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
  const cmd = argv.find((a) => !a.startsWith('--')); const label = opt('label', 'baseline'); const checks = opt('checks', join(here, 'checks')); const out = opt('out', join(here, 'results')); const dir = opt('data', join(here, 'data'));
  if (!['scores', 'weights', 'draw', 'false-alarms', 'replay', 'compare'].includes(cmd)) { console.log('Use: node research/measure.mjs scores | weights | draw | false-alarms | replay | compare'); return 2; }
  if (cmd === 'replay') { const to = opt('to', ''); if (!to || !existsSync(join(dir, 'audits', 'index.json'))) { console.log('Say which folder with saved audits to read (--data) and where to write (--to).'); return 2; } const n = await replayAll({ from: dir, to, areas: opt('areas', 'audits').split(','), onLine: (s) => console.log(s) }); console.log(`${n} websites played to engine ${ENGINE}: ${to}`); return 0; }
  if (!existsSync(join(dir, ['scores', 'weights'].includes(cmd) ? 'serps.json' : join('audits', 'index.json')))) { console.log(`No collected data in ${dir}. Run research/collect.cmd first.`); return 1; }
  const data = loadData(dir, checks); mkdirSync(out, { recursive: true }); mkdirSync(checks, { recursive: true });
  const save = (name, value, md) => { writeFileSync(join(out, `${label}.${name}.json`), JSON.stringify(value, null, 1)); writeFileSync(join(out, `${label}.${name}.md`), md); console.log(md); };
  if (cmd === 'draw') {
    const file = join(checks, 'findings.json'); if (existsSync(file)) { console.log(`${file} is there already. It holds verdicts, so it is not drawn again.`); return 1; }
    const old = opt('reuse', '').split(',').filter(Boolean).flatMap(readJson); const seed = Number(opt('seed', '')) || undefined; const same = (f) => old.find((o) => o.verdict && o.host === f.host && o.rule === f.rule && o.says === f.says && JSON.stringify(o.examples) === JSON.stringify(f.examples));
    const list = drawFindings(allFindings(data.results), seed ? { seed } : {}); writeFileSync(file, JSON.stringify(list.map((f) => { const o = same(f); return { ...f, verdict: o ? o.verdict : null, why: o ? o.why : '', ...(o ? { page: o.page, reused: true } : {}) }; }), null, 1)); console.log(`${list.length} findings of ${new Set(list.map((f) => f.rule)).size} rules on ${new Set(list.map((f) => f.host)).size} websites: ${file}`); return 0;
  }
  if (cmd === 'false-alarms') { const checked = readJson(join(checks, 'findings.json')); const F = falseAlarms(checked, allFindings(data.results)); save('false-alarms', F, falseAlarmReport({ label, F, date: opt('date', new Date().toISOString().slice(0, 10)), engine: [...new Set(data.rows.map((r) => r.engine).filter(Boolean))].join(', ') || ENGINE })); return 0; }
  if (cmd === 'compare') {
    const other = loadData(opt('with', ''), checks); const extra = new Map(other.rows.map((r) => [r.host, r.missing || 0])); const C = compare(data.results, other.results.map((r) => ({ ...r, missing: extra.get(r.host) })));
    save('compare', C, compareReport(C, { label, enginesBefore: [...new Set(data.rows.map((r) => r.engine).filter(Boolean))].join(', '), engineAfter: [...new Set(other.rows.map((r) => r.engine).filter(Boolean))].join(', '), date: [...new Set(data.rows.map((r) => (r.startedAt || '').slice(0, 10)).filter(Boolean))].sort().join(', ') })); return 0;
  }
  const P = positions(data.serps, data.pages);
  if (cmd === 'weights') { const C = calibrate(P.searches.map((s) => ({ n: s.n, set: s.set, rows: s.rows.filter((r) => r.shares).map((r) => ({ rank: r.rank, shares: r.shares })) }))); save('weights', C, calibrationReport(C, { label, engine: ENGINE, date: [...new Set(data.serps.map((s) => s.at.slice(0, 10)))].sort().join(', ') })); return 0; }
  const K = keywords(data.serps, { autocomplete: readJson(join(here, 'autocomplete-jo-2026-12-23.json')), opr: data.opr, kinds: data.kinds }); const A = audits(data.rows); const L = locationCheck(data.serps, data.repeats);
  save('scores', { label, engine: ENGINE, positions: P, keywords: K, audits: A, location: L }, scoresReport({ label, data, P, K, A, L })); return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = await main();

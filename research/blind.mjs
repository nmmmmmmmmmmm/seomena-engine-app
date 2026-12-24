// Two samples of findings, one of the engine before a change and one after it, are checked by people or agents who must not know which
// engine said what. This file mixes them into task files grouped by website, and puts the verdicts back into the two samples.
//   node research/blind.mjs mix --a=<findings.json> --b=<findings.json> --to=<folder> --key=<file> [--parts=5]
//   node research/blind.mjs merge --a=<findings.json> --b=<findings.json> --from=<folder> --key=<file>
// A task says only what the tool said and where. The key (which engine, which rule, which level) stays in a file of its own.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seeded, shuffle } from './lib/sites.mjs';
import { SEED } from './lib/stats.mjs';

const text = (x) => String(x || ''); const sameTask = (f) => [f.host, f.says, f.page || '', f.page ? '' : JSON.stringify(f.examples || [])].join('\n');

/** samples: { a: [...], b: [...] }. Returns the task files (lists of findings by website, shuffled inside each) and the key. */
export function mix(samples, { parts = 5, seed = SEED } = {}) {
  const rnd = seeded(seed); const tasks = new Map();
  for (const [side, list] of Object.entries(samples)) for (const f of list) {
    if (f.verdict) continue; const id = sameTask(f); // a verdict that was kept from an earlier check is not asked again
    if (!tasks.has(id)) tasks.set(id, { website: f.host, statement: f.says, page: f.page || null, pages: f.pages ?? null, examples: f.page ? [] : (f.examples || []).slice(0, 5).map(text), from: [] });
    tasks.get(id).from.push({ side, id: f.id });
  }
  const by = new Map(); for (const t of shuffle([...tasks.values()], rnd)) { if (!by.has(t.website)) by.set(t.website, []); by.get(t.website).push(t); }
  // The websites with the most findings first, each to the part that has the least work.
  const files = Array.from({ length: parts }, () => []); for (const list of [...by.values()].sort((x, y) => y.length - x.length || x[0].website.localeCompare(y[0].website))) files.sort((x, y) => x.length - y.length)[0].push(...list);
  let n = 0; const key = []; const out = files.filter((f) => f.length).map((f) => f.map((t) => { const { from, ...task } = t; n++; key.push({ n, from }); return { n, ...task }; }));
  return { files: out, key };
}

/** verdicts: [{ n, verdict, why, how }]. Writes them into the samples; returns the numbers that have no verdict. */
export function merge(samples, key, verdicts) {
  const by = new Map(verdicts.map((v) => [Number(v.n), v])); const missing = [];
  for (const { n, from } of key) {
    const v = by.get(n); if (!v || !['true', 'false', 'unclear'].includes(v.verdict)) { missing.push(n); continue; }
    for (const { side, id } of from) Object.assign(samples[side].find((f) => f.id === id), { verdict: v.verdict, why: text(v.why), how: text(v.how) });
  }
  return missing;
}

export function main(argv = process.argv.slice(2)) {
  const opt = (n, d = '') => { const a = argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; }; const cmd = argv.find((x) => !x.startsWith('--')); const read = (f) => JSON.parse(readFileSync(f, 'utf8')); const write = (f, x) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, JSON.stringify(x, null, 1)); };
  if (!['mix', 'merge'].includes(cmd) || !opt('a') || !opt('b') || !opt('key')) { console.log('Use: node research/blind.mjs mix|merge --a= --b= --key= --to=|--from='); return 2; }
  const samples = { a: read(opt('a')), b: read(opt('b')) };
  if (cmd === 'mix') { if (existsSync(opt('key'))) { console.log(`${opt('key')} is there already.`); return 1; } const M = mix(samples, { parts: Number(opt('parts', '5')) }); M.files.forEach((f, i) => write(join(opt('to'), `tasks-${i + 1}.json`), f)); write(opt('key'), M.key); console.log(`${M.key.length} statements in ${M.files.length} files: ${M.files.map((f) => f.length).join(', ')}`); return 0; }
  const verdicts = readdirSync(opt('from')).filter((f) => /^verdicts-.*\.json$/.test(f)).flatMap((f) => read(join(opt('from'), f))); const missing = merge(samples, read(opt('key')), verdicts);
  write(opt('a'), samples.a); write(opt('b'), samples.b); console.log(missing.length ? `${missing.length} statements have no verdict: ${missing.slice(0, 20).join(', ')}` : `${verdicts.length} verdicts written into both samples`); return missing.length ? 1 : 0;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main();
